'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  computeSyncBackoffMs,
  OfflineMutationKind,
  SyncBootstrapDto,
} from '@minecolabs/shared';
import { ApiError, apiFetch, isNetworkOrOfflineError } from './api';
import { useAuth } from './auth-context';
import { useFeedback } from './feedback-context';
import { useI18n } from './i18n-context';
import {
  generateClientMutationId,
  idbClearCacheForOtherUsers,
  idbDeleteOutbox,
  idbGetCache,
  idbGetMeta,
  idbListOutbox,
  idbPutCache,
  idbPutOutbox,
  idbSetMeta,
  OfflineOutboxRecord,
} from './offline-db';

export const SYNC_COMPLETED_EVENT = 'mc:sync-completed';
const MAX_AUTO_RETRIES = 5;

export interface EnqueueMutationInput {
  kind: OfflineMutationKind;
  label: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  path: string;
  payload: Record<string, unknown>;
  fileBlob?: Blob;
  fileName?: string;
  fileType?: string;
  entityType?: string;
  entityId?: string;
  expectedVersion?: number;
  expectedUpdatedAt?: string;
}

interface OfflineSyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  isBootstrapping: boolean;
  lastBootstrapAt: string | null;
  outbox: OfflineOutboxRecord[];
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  enqueueMutation: (input: EnqueueMutationInput) => Promise<OfflineOutboxRecord>;
  syncNow: (options?: { forceAll?: boolean }) => Promise<{ synced: number; failed: number }>;
  retryItem: (id: string, opts?: { forceOverwrite?: boolean }) => Promise<void>;
  discardItem: (id: string) => Promise<void>;
  refreshBootstrapCache: (silent?: boolean) => Promise<boolean>;
  readCache: <T>(key: string) => Promise<T | null>;
  writeCache: <T>(key: string, data: T) => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue>({
  isOnline: true,
  isSyncing: false,
  isBootstrapping: false,
  lastBootstrapAt: null,
  outbox: [],
  pendingCount: 0,
  conflictCount: 0,
  failedCount: 0,
  enqueueMutation: async () => {
    throw new Error('OfflineSyncProvider not mounted');
  },
  syncNow: async () => ({ synced: 0, failed: 0 }),
  retryItem: async () => {},
  discardItem: async () => {},
  refreshBootstrapCache: async () => false,
  readCache: async () => null,
  writeCache: async () => {},
});

export function OfflineSyncProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { isOnline, toast } = useFeedback();
  const { t } = useI18n();

  const [outbox, setOutbox] = useState<OfflineOutboxRecord[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [lastBootstrapAt, setLastBootstrapAt] = useState<string | null>(null);

  const syncingRef = useRef(false);
  const userIdRef = useRef<string | null>(null);
  userIdRef.current = user?.id ?? null;

  const reloadOutbox = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid) {
      setOutbox([]);
      return [];
    }
    const items = await idbListOutbox(uid);
    setOutbox(items);
    return items;
  }, []);

  const readCache = useCallback(async <T,>(key: string): Promise<T | null> => {
    const uid = userIdRef.current;
    if (!uid) return null;
    const rec = await idbGetCache<T>(uid, key);
    return rec ? rec.data : null;
  }, []);

  const writeCache = useCallback(async <T,>(key: string, data: T): Promise<void> => {
    const uid = userIdRef.current;
    if (!uid) return;
    await idbPutCache(uid, key, data);
  }, []);

  const refreshBootstrapCache = useCallback(
    async (silent = false): Promise<boolean> => {
      const uid = userIdRef.current;
      if (!uid || !isOnline) return false;
      setIsBootstrapping(true);
      try {
        const snap = await apiFetch<SyncBootstrapDto>('/sync/bootstrap');
        await Promise.all([
          idbPutCache(uid, 'org:sites', snap.sites),
          idbPutCache(uid, 'org:departments', snap.departments),
          idbPutCache(uid, 'masters:equipment', snap.equipment),
          idbPutCache(uid, 'masters:categories', snap.categories),
          idbPutCache(uid, 'masters:materials', snap.materials),
          idbPutCache(uid, 'tickets:list', snap.tickets),
          snap.myRoster
            ? idbPutCache(uid, 'workforce:roster:self', snap.myRoster)
            : Promise.resolve(),
          idbPutCache(uid, 'workforce:attendance', snap.myAttendance),
          idbSetMeta(`lastBootstrapAt:${uid}`, snap.syncedAt),
        ]);
        setLastBootstrapAt(snap.syncedAt);
        if (!silent) {
          toast({
            tone: 'success',
            title: t('Cache Offline Diperbarui', 'Offline Cache Refreshed'),
            description: t(
              `${snap.tickets.length} Work Order & ${snap.equipment.length} aset siap diakses tanpa sinyal.`,
              `${snap.tickets.length} Work Orders & ${snap.equipment.length} assets cached for blank-spot access.`,
            ),
          });
        }
        return true;
      } catch {
        return false;
      } finally {
        setIsBootstrapping(false);
      }
    },
    [isOnline, toast, t],
  );

  const executeOutboxItem = useCallback(async (item: OfflineOutboxRecord) => {
    const headers: Record<string, string> = {
      'X-Client-Mutation-Id': item.id,
    };

    if (item.kind === 'MEDIA_UPLOAD' && item.fileBlob) {
      const fd = new FormData();
      fd.append('file', item.fileBlob, item.fileName || 'field-media.bin');
      for (const [k, v] of Object.entries(item.payload)) {
        if (v !== undefined && v !== null && v !== '') {
          fd.append(k, String(v));
        }
      }
      fd.append('clientMutationId', item.id);
      await apiFetch(item.path, {
        method: 'POST',
        headers,
        body: fd,
      });
      return;
    }

    const bodyObj: Record<string, unknown> = { ...item.payload };
    if (item.expectedVersion !== undefined) {
      bodyObj.expectedVersion = item.expectedVersion;
    }
    if (item.expectedUpdatedAt !== undefined) {
      bodyObj.expectedUpdatedAt = item.expectedUpdatedAt;
    }

    await apiFetch(item.path, {
      method: item.method,
      headers,
      body: item.method === 'DELETE' ? undefined : JSON.stringify(bodyObj),
    });
  }, []);

  const syncNow = useCallback(
    async (options?: { forceAll?: boolean }): Promise<{ synced: number; failed: number }> => {
      const uid = userIdRef.current;
      if (!uid || syncingRef.current) return { synced: 0, failed: 0 };
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { synced: 0, failed: 0 };
      }

      syncingRef.current = true;
      setIsSyncing(true);
      let synced = 0;
      let failed = 0;

      try {
        const items = await idbListOutbox(uid);
        const now = Date.now();
        const due = items.filter((item) => {
          if (item.status === 'CONFLICT') return false;
          if (options?.forceAll) return item.status === 'PENDING' || item.status === 'FAILED';
          return item.status === 'PENDING' && item.nextRetryAt <= now;
        });

        for (const item of due) {
          const syncingItem: OfflineOutboxRecord = { ...item, status: 'SYNCING' };
          await idbPutOutbox(syncingItem);
          setOutbox((prev) => prev.map((x) => (x.id === item.id ? syncingItem : x)));

          try {
            await executeOutboxItem(item);
            await idbDeleteOutbox(item.id);
            synced += 1;
          } catch (err) {
            failed += 1;
            if (err instanceof ApiError && err.status === 409 && err.code === 'SYNC_CONFLICT') {
              const conflictRec: OfflineOutboxRecord = {
                ...item,
                status: 'CONFLICT',
                lastError: err.message,
                conflictServerData: (err.data as Record<string, unknown>) ?? null,
              };
              await idbPutOutbox(conflictRec);
            } else if (isNetworkOrOfflineError(err) || (err instanceof ApiError && err.status >= 500)) {
              const nextRetryCount = item.retryCount + 1;
              const backoffMs = computeSyncBackoffMs(item.retryCount);
              const nextStatus =
                nextRetryCount >= MAX_AUTO_RETRIES ? 'FAILED' : 'PENDING';
              await idbPutOutbox({
                ...item,
                status: nextStatus,
                retryCount: nextRetryCount,
                nextRetryAt: Date.now() + backoffMs,
                lastError: err instanceof Error ? err.message : 'Network/server error',
              });
              if (isNetworkOrOfflineError(err)) {
                break; // Stop draining when connection dropped again
              }
            } else if (err instanceof ApiError && err.status === 401) {
              // Keep pending until user signs in again
              await idbPutOutbox({
                ...item,
                status: 'PENDING',
                nextRetryAt: Date.now() + 30_000,
                lastError: 'Sesi login kedaluwarsa — silakan login ulang untuk melanjutkan sync.',
              });
              break;
            } else {
              await idbPutOutbox({
                ...item,
                status: 'FAILED',
                retryCount: item.retryCount + 1,
                lastError: err instanceof Error ? err.message : 'Sync gagal',
              });
            }
          }
        }

        await reloadOutbox();

        if (synced > 0) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(SYNC_COMPLETED_EVENT, { detail: { synced } }));
          }
          toast({
            tone: 'success',
            title: t('Sinkronisasi Offline Selesai', 'Offline Sync Completed'),
            description: t(
              `${synced} perubahan lapangan berhasil disinkronkan ke server.`,
              `${synced} queued field changes synchronized to server.`,
            ),
          });
        }
      } finally {
        syncingRef.current = false;
        setIsSyncing(false);
      }

      return { synced, failed };
    },
    [executeOutboxItem, reloadOutbox, toast, t],
  );

  const enqueueMutation = useCallback(
    async (input: EnqueueMutationInput): Promise<OfflineOutboxRecord> => {
      const uid = userIdRef.current;
      if (!uid) {
        throw new Error('Tidak ada sesi operator aktif untuk menyimpan antrean offline');
      }
      const record: OfflineOutboxRecord = {
        id: generateClientMutationId(),
        userId: uid,
        kind: input.kind,
        label: input.label,
        method: input.method,
        path: input.path,
        payload: input.payload,
        fileBlob: input.fileBlob,
        fileName: input.fileName,
        fileType: input.fileType,
        entityType: input.entityType,
        entityId: input.entityId,
        expectedVersion: input.expectedVersion,
        expectedUpdatedAt: input.expectedUpdatedAt,
        status: 'PENDING',
        retryCount: 0,
        nextRetryAt: Date.now(),
        lastError: null,
        conflictServerData: null,
        createdAt: new Date().toISOString(),
      };
      await idbPutOutbox(record);
      await reloadOutbox();

      toast({
        tone: 'info',
        title: t('Tersimpan di Antrean Offline', 'Saved to Offline Outbox'),
        description: t(
          `"${input.label}" akan otomatis terkirim saat jaringan tersedia.`,
          `"${input.label}" will sync automatically once connectivity returns.`,
        ),
      });

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void syncNow();
      }
      return record;
    },
    [reloadOutbox, syncNow, toast, t],
  );

  const retryItem = useCallback(
    async (id: string, opts?: { forceOverwrite?: boolean }) => {
      const uid = userIdRef.current;
      if (!uid) return;
      const items = await idbListOutbox(uid);
      const target = items.find((i) => i.id === id);
      if (!target) return;

      const updated: OfflineOutboxRecord = {
        ...target,
        status: 'PENDING',
        retryCount: 0,
        nextRetryAt: Date.now(),
        lastError: null,
        conflictServerData: null,
        ...(opts?.forceOverwrite
          ? { expectedVersion: undefined, expectedUpdatedAt: undefined }
          : {}),
      };
      await idbPutOutbox(updated);
      await reloadOutbox();
      await syncNow({ forceAll: true });
    },
    [reloadOutbox, syncNow],
  );

  const discardItem = useCallback(
    async (id: string) => {
      await idbDeleteOutbox(id);
      await reloadOutbox();
    },
    [reloadOutbox],
  );

  // Hydrate outbox & bootstrap snapshot on user change (clear stale cache for other users)
  useEffect(() => {
    const uid = user?.id ?? null;
    void idbClearCacheForOtherUsers(uid);

    if (!uid) {
      setOutbox([]);
      setLastBootstrapAt(null);
      return;
    }

    let cancelled = false;
    (async () => {
      await reloadOutbox();
      const last = await idbGetMeta(`lastBootstrapAt:${uid}`);
      if (!cancelled) setLastBootstrapAt(last);

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        const lastMs = last ? new Date(last).getTime() : 0;
        if (!lastMs || Date.now() - lastMs > 5 * 60_000) {
          await refreshBootstrapCache(true);
        }
        await syncNow();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, reloadOutbox, refreshBootstrapCache, syncNow]);

  // Trigger auto-sync whenever network reconnects or app returns to foreground
  useEffect(() => {
    if (!user?.id) return;
    if (isOnline) {
      void syncNow();
    }
  }, [isOnline, user?.id, syncNow]);

  useEffect(() => {
    if (typeof window === 'undefined' || !user?.id) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const timer = setInterval(() => {
      if (navigator.onLine) {
        void syncNow();
      }
    }, 15_000);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(timer);
    };
  }, [user?.id, syncNow]);

  const counts = useMemo(() => {
    let pending = 0;
    let conflict = 0;
    let failed = 0;
    for (const item of outbox) {
      if (item.status === 'PENDING' || item.status === 'SYNCING') pending += 1;
      else if (item.status === 'CONFLICT') conflict += 1;
      else if (item.status === 'FAILED') failed += 1;
    }
    return { pending, conflict, failed };
  }, [outbox]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({
      isOnline,
      isSyncing,
      isBootstrapping,
      lastBootstrapAt,
      outbox,
      pendingCount: counts.pending,
      conflictCount: counts.conflict,
      failedCount: counts.failed,
      enqueueMutation,
      syncNow,
      retryItem,
      discardItem,
      refreshBootstrapCache,
      readCache,
      writeCache,
    }),
    [
      isOnline,
      isSyncing,
      isBootstrapping,
      lastBootstrapAt,
      outbox,
      counts,
      enqueueMutation,
      syncNow,
      retryItem,
      discardItem,
      refreshBootstrapCache,
      readCache,
      writeCache,
    ],
  );

  return (
    <OfflineSyncContext.Provider value={value}>
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function useOfflineSync() {
  return useContext(OfflineSyncContext);
}
