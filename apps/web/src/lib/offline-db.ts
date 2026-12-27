import type { OfflineMutationKind, OfflineOutboxStatus } from '@minecolabs/shared';

const DB_NAME = 'minecolabs-offline-v1';
const DB_VERSION = 1;
const STORE_CACHE = 'readCache';
const STORE_OUTBOX = 'outbox';
const STORE_META = 'meta';

export interface OfflineCacheRecord<T = unknown> {
  key: string;
  userId: string;
  data: T;
  updatedAt: string;
}

export interface OfflineOutboxRecord {
  id: string; // UUID clientMutationId
  userId: string;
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
  status: OfflineOutboxStatus;
  retryCount: number;
  nextRetryAt: number;
  lastError?: string | null;
  conflictServerData?: Record<string, unknown> | null;
  createdAt: string;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_CACHE)) {
            db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
          }
          if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
            const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id' });
            store.createIndex('userId', 'userId', { unique: false });
            store.createIndex('createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function runTx<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | null> {
  return openOfflineDb().then((db) => {
    if (!db) return null;
    return new Promise<T | null>((resolve) => {
      try {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  });
}

export async function idbPutCache<T>(
  userId: string,
  key: string,
  data: T,
): Promise<void> {
  const scopedKey = `${userId}:${key}`;
  await runTx(STORE_CACHE, 'readwrite', (store) =>
    store.put({
      key: scopedKey,
      userId,
      data,
      updatedAt: new Date().toISOString(),
    } satisfies OfflineCacheRecord<T>),
  );
}

export async function idbGetCache<T>(
  userId: string,
  key: string,
): Promise<OfflineCacheRecord<T> | null> {
  const scopedKey = `${userId}:${key}`;
  const rec = await runTx<OfflineCacheRecord<T>>(STORE_CACHE, 'readonly', (store) =>
    store.get(scopedKey),
  );
  if (!rec || rec.userId !== userId) return null;
  return rec;
}

export async function idbPutOutbox(record: OfflineOutboxRecord): Promise<void> {
  await runTx(STORE_OUTBOX, 'readwrite', (store) => store.put(record));
}

export async function idbDeleteOutbox(id: string): Promise<void> {
  await runTx(STORE_OUTBOX, 'readwrite', (store) => store.delete(id));
}

export async function idbListOutbox(userId: string): Promise<OfflineOutboxRecord[]> {
  const all = await runTx<OfflineOutboxRecord[]>(STORE_OUTBOX, 'readonly', (store) =>
    store.getAll(),
  );
  if (!Array.isArray(all)) return [];
  return all
    .filter((item) => item.userId === userId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function idbSetMeta(key: string, value: string): Promise<void> {
  await runTx(STORE_META, 'readwrite', (store) => store.put({ key, value }));
}

export async function idbGetMeta(key: string): Promise<string | null> {
  const rec = await runTx<{ key: string; value: string }>(
    STORE_META,
    'readonly',
    (store) => store.get(key),
  );
  return rec?.value ?? null;
}

export async function idbClearCacheForOtherUsers(activeUserId: string | null): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_CACHE], 'readwrite');
      const store = tx.objectStore(STORE_CACHE);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result || []) as OfflineCacheRecord[];
        for (const item of items) {
          if (!activeUserId || item.userId !== activeUserId) {
            store.delete(item.key);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function generateClientMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
