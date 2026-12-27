'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GlassModal } from '@/components/ui/Surface';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { useOfflineSync } from '@/lib/offline-sync-context';
import type { OfflineOutboxRecord } from '@/lib/offline-db';

interface SyncStatusPillProps {
  compact?: boolean;
}

function OutboxItemCard({
  item,
  onRetry,
  onForceOverwrite,
  onDiscard,
  t,
}: {
  item: OfflineOutboxRecord;
  onRetry: () => void;
  onForceOverwrite: () => void;
  onDiscard: () => void;
  t: (id: string, en: string) => string;
}) {
  const isConflict = item.status === 'CONFLICT';
  const isFailed = item.status === 'FAILED';
  const isSyncing = item.status === 'SYNCING';

  const statusTone = isConflict
    ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
    : isFailed
      ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
      : isSyncing
        ? 'border-status-info-border bg-status-info-bg text-status-info'
        : 'border-mc-border bg-mc-secondary text-mc-text-secondary';

  return (
    <div className="rounded-card border border-mc-border bg-mc-surface p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-ctrl border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${statusTone}`}
            >
              {isSyncing && <Loader2 className="h-3 w-3 animate-spin" />}
              {item.status}
            </span>
            <span className="font-mono text-[10px] text-mc-text-secondary">
              {item.kind}
            </span>
            {item.fileName && (
              <span className="truncate font-mono text-[10px] text-mc-accent">
                · {item.fileName}
              </span>
            )}
          </div>
          <div className="mt-1 font-semibold text-mc-text">{item.label}</div>
          <div className="mt-0.5 font-mono text-[10px] text-mc-text-secondary tabular-nums">
            {new Date(item.createdAt).toLocaleString()} · retry #{item.retryCount}
          </div>
        </div>
        <button
          type="button"
          onClick={onDiscard}
          title={t('Buang dari antrean', 'Discard from queue')}
          aria-label="Discard queued mutation"
          className="rounded-ctrl p-1.5 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {item.lastError && (
        <div
          className={`mt-2 rounded-ctrl border px-2.5 py-1.5 text-[11px] ${
            isConflict
              ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
              : 'border-status-critical-border bg-status-critical-bg text-status-critical'
          }`}
        >
          {item.lastError}
        </div>
      )}

      <div className="mt-2.5 flex flex-wrap justify-end gap-1.5">
        {isConflict ? (
          <>
            <Button variant="secondary" size="sm" onClick={onDiscard}>
              {t('Gunakan Versi Server', 'Keep Server Version')}
            </Button>
            <Button variant="primary" size="sm" onClick={onForceOverwrite}>
              {t('Timpa dengan Data Saya', 'Force My Change')}
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="sm" onClick={onRetry} disabled={isSyncing}>
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>{t('Kirim Ulang', 'Retry')}</span>
          </Button>
        )}
      </div>
    </div>
  );
}

export function SyncStatusPill({ compact = false }: SyncStatusPillProps) {
  const {
    isOnline,
    isSyncing,
    isBootstrapping,
    lastBootstrapAt,
    outbox,
    pendingCount,
    conflictCount,
    failedCount,
    syncNow,
    retryItem,
    discardItem,
    refreshBootstrapCache,
  } = useOfflineSync();
  const { confirm, toast } = useFeedback();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const totalQueued = outbox.length;
  const hasAttention = conflictCount > 0 || failedCount > 0;

  const pillTone = useMemo(() => {
    if (!isOnline) {
      return 'border-status-warning-border bg-status-warning-bg text-status-warning';
    }
    if (hasAttention) {
      return 'border-status-critical-border bg-status-critical-bg text-status-critical';
    }
    if (pendingCount > 0 || isSyncing) {
      return 'border-status-info-border bg-status-info-bg text-status-info';
    }
    return 'border-mc-border bg-mc-secondary/70 text-mc-text-secondary hover:text-mc-text';
  }, [isOnline, hasAttention, pendingCount, isSyncing]);

  const handleDiscard = async (item: OfflineOutboxRecord) => {
    const ok = await confirm({
      tone: 'warning',
      title: t('Buang Perubahan Offline?', 'Discard Offline Change?'),
      description: t(
        `Item "${item.label}" akan dihapus dari Outbox lokal tanpa dikirim ke server.`,
        `"${item.label}" will be removed from local outbox without syncing to server.`,
      ),
      confirmLabel: t('Ya, Buang Item', 'Yes, Discard'),
    });
    if (!ok) return;
    await discardItem(item.id);
    toast({ tone: 'info', title: t('Item Outbox Dihapus', 'Outbox Item Discarded') });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={t(
          'Status Cache Offline & Antrean Sinkronisasi Lapangan',
          'Offline Cache & Field Outbox Sync Queue',
        )}
        className={`relative inline-flex items-center justify-center gap-1.5 rounded-ctrl border font-semibold transition ${
          compact ? 'h-8 w-8 shrink-0' : 'h-8 px-2.5 text-xs'
        } ${pillTone}`}
      >
        {isSyncing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : !isOnline ? (
          <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
        ) : hasAttention ? (
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        ) : totalQueued > 0 ? (
          <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
        )}

        {!compact && (
          <span className="hidden sm:inline tabular-nums">
            {isSyncing
              ? t('Menyinkronkan…', 'Syncing…')
              : totalQueued > 0
                ? `${totalQueued} ${t('Antrean', 'Queued')}`
                : isOnline
                  ? t('Offline Ready', 'Offline Ready')
                  : 'Offline'}
          </span>
        )}

        {compact && totalQueued > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--mc-accent)] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
            {totalQueued}
          </span>
        )}
      </button>

      <GlassModal
        open={open}
        onClose={() => setOpen(false)}
        title="Offline Cache & Auto-Sync Outbox"
        subtitle={t(
          'Snapshot data baca untuk area blank-spot & antrean pengiriman otomatis saat jaringan kembali.',
          'Local IndexedDB read cache for blank-spot pits & automatic retry outbox.',
        )}
      >
        <div className="space-y-4">
          {/* Status Summary Bar */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-mc-text-secondary">
                {t('Jaringan', 'Network')}
              </div>
              <div
                className={`mt-1 text-xs font-bold ${
                  isOnline ? 'text-status-success' : 'text-status-warning'
                }`}
              >
                {isOnline ? 'ONLINE' : 'OFFLINE'}
              </div>
            </div>
            <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-mc-text-secondary">
                {t('Antrean', 'Pending')}
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-mc-accent tabular-nums">
                {pendingCount}
              </div>
            </div>
            <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-2.5">
              <div className="text-[10px] font-semibold uppercase text-mc-text-secondary">
                {t('Konflik / Gagal', 'Conflict / Err')}
              </div>
              <div
                className={`mt-1 font-mono text-sm font-bold tabular-nums ${
                  hasAttention ? 'text-status-critical' : 'text-mc-text-secondary'
                }`}
              >
                {conflictCount + failedCount}
              </div>
            </div>
          </div>

          {/* Local Read Snapshot Info */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-mc-border bg-mc-secondary/35 p-3 text-xs">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 shrink-0 text-mc-accent" aria-hidden="true" />
              <div>
                <div className="font-semibold text-mc-text">
                  {t('Snapshot IndexedDB Lokal', 'Local IndexedDB Snapshot')}
                </div>
                <div className="font-mono text-[10.5px] text-mc-text-secondary tabular-nums">
                  {lastBootstrapAt
                    ? `${t('Terakhir diperbarui', 'Last updated')}: ${new Date(lastBootstrapAt).toLocaleString()}`
                    : t('Belum pernah disinkronkan', 'Not cached yet')}
                </div>
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={!isOnline || isBootstrapping}
              onClick={() => refreshBootstrapCache(false)}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isBootstrapping ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{t('Refresh Cache', 'Refresh Cache')}</span>
            </Button>
          </div>

          {/* Outbox Queue List */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-mc-text">
                {t('Antrean Mutasi Lapangan', 'Field Mutation Outbox')} ({totalQueued})
              </span>
              {totalQueued > 0 && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!isOnline || isSyncing}
                  onClick={() => syncNow({ forceAll: true })}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{t('Sinkronkan Sekarang', 'Sync Now')}</span>
                </Button>
              )}
            </div>

            {outbox.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-mc-border py-6 text-center text-xs text-mc-text-secondary">
                <CheckCircle2 className="mb-1.5 h-6 w-6 text-status-success" aria-hidden="true" />
                <div className="font-semibold text-mc-text">
                  {t('Semua Data Sudah Tersinkron', 'All Field Data Synchronized')}
                </div>
                <p className="mt-0.5 max-w-xs text-[11px]">
                  {t(
                    'Jika sinyal terputus di area pit, tiket, komentar, foto, dan absensi otomatis masuk antrean ini.',
                    'When connectivity drops in pit blank spots, tickets, notes, photos, and clock actions queue here automatically.',
                  )}
                </p>
              </div>
            ) : (
              <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                {outbox.map((item) => (
                  <OutboxItemCard
                    key={item.id}
                    item={item}
                    t={t}
                    onRetry={() => retryItem(item.id)}
                    onForceOverwrite={() => retryItem(item.id, { forceOverwrite: true })}
                    onDiscard={() => handleDiscard(item)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </GlassModal>
    </>
  );
}
