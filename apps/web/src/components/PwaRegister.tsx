'use client';

import { RefreshCw, Sparkles, X } from 'lucide-react';
import { useDevice } from '@/lib/device-context';
import { useI18n } from '@/lib/i18n-context';
import { usePwa } from '@/lib/pwa-context';

export function PwaRegister() {
  const { updateAvailable, applyUpdate, dismissUpdate } = usePwa();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();

  if (!updateAvailable) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`frosted-dialog mc-toast-in fixed z-[88] flex items-center justify-between gap-3 rounded-card border border-mc-border-strong px-3.5 py-2.5 ${
        isMobileLayout
          ? 'mobile-safe-offset inset-x-3 mx-auto max-w-xl'
          : 'bottom-5 right-5 w-[370px]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl border border-status-info-border bg-status-info-bg text-status-info">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-xs font-bold text-mc-text">
            {t('Versi Baru Tersedia', 'New Version Available')}
          </div>
          <div className="truncate text-[11px] text-mc-text-secondary">
            {t('Muat ulang untuk menerapkan pembaruan PWA.', 'Reload to activate the latest build.')}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={applyUpdate}
          className="tactile-btn-primary inline-flex min-h-[34px] items-center gap-1.5 rounded-ctrl px-2.5 text-[11px] font-semibold"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{t('Muat Ulang', 'Reload')}</span>
        </button>
        <button
          type="button"
          onClick={dismissUpdate}
          aria-label={t('Tutup pemberitahuan update', 'Dismiss update notice')}
          className="tactile-btn-secondary inline-flex h-[34px] w-[34px] items-center justify-center rounded-ctrl text-mc-text-secondary"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
