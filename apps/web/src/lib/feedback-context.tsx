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
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useDevice } from '@/lib/device-context';
import { useI18n } from '@/lib/i18n-context';

export type FeedbackTone = 'info' | 'success' | 'warning' | 'danger';

export interface ToastInput {
  tone?: FeedbackTone;
  title: string;
  description?: string;
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, 'tone' | 'title' | 'durationMs'>> {
  id: string;
  description?: string;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  warningText?: string;
  details?: string[];
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: FeedbackTone;
}

interface ProgressState {
  active: boolean;
  percent: number;
  label: string | null;
}

interface FeedbackContextValue {
  toast: (input: ToastInput) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  startProgress: (label?: string) => void;
  updateProgress: (percent: number, label?: string) => void;
  finishProgress: () => void;
  runWithProgress: <T>(
    label: string,
    fn: (setStep: (pct: number, nextLabel?: string) => void) => Promise<T>,
  ) => Promise<T>;
  isOnline: boolean;
}

const FeedbackContext = createContext<FeedbackContextValue>({
  toast: () => {},
  confirm: async () => true,
  startProgress: () => {},
  updateProgress: () => {},
  finishProgress: () => {},
  runWithProgress: async (_label, fn) => fn(() => {}),
  isOnline: true,
});

const TONE_META: Record<
  FeedbackTone,
  {
    icon: typeof Info;
    iconBoxClass: string;
    borderClass: string;
    barClass: string;
    confirmVariant: 'primary' | 'success' | 'danger' | 'secondary';
  }
> = {
  info: {
    icon: Info,
    iconBoxClass: 'border-status-info-border bg-status-info-bg text-status-info',
    borderClass: 'border-status-info-border',
    barClass: 'bg-[var(--mc-accent)]',
    confirmVariant: 'primary',
  },
  success: {
    icon: CheckCircle2,
    iconBoxClass: 'border-status-success-border bg-status-success-bg text-status-success',
    borderClass: 'border-status-success-border',
    barClass: 'bg-[var(--mc-success)]',
    confirmVariant: 'success',
  },
  warning: {
    icon: AlertTriangle,
    iconBoxClass: 'border-status-warning-border bg-status-warning-bg text-status-warning',
    borderClass: 'border-status-warning-border',
    barClass: 'bg-[var(--mc-warning)]',
    confirmVariant: 'primary',
  },
  danger: {
    icon: ShieldAlert,
    iconBoxClass: 'border-status-critical-border bg-status-critical-bg text-status-critical',
    borderClass: 'border-status-critical-border',
    barClass: 'bg-[var(--mc-critical)]',
    confirmVariant: 'danger',
  },
};

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const pathname = usePathname();

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [progress, setProgress] = useState<ProgressState>({
    active: false,
    percent: 0,
    label: null,
  });

  // Frosted Glass Confirm Dialog state + queue (prevents concurrent confirm() calls from hanging!)
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);
  const confirmQueueRef = useRef<
    Array<{ options: ConfirmOptions; resolve: (value: boolean) => void }>
  >([]);

  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const finishTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const clearProgressTimers = useCallback(() => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (finishTimeoutRef.current) {
      clearTimeout(finishTimeoutRef.current);
      finishTimeoutRef.current = null;
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = input.durationMs ?? (input.tone === 'danger' ? 6000 : 4200);
      const item: ToastItem = {
        id,
        tone: input.tone ?? 'info',
        title: input.title,
        description: input.description,
        durationMs,
      };
      setToasts((prev) => [...prev.slice(-3), item]);
      const handle = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((x) => x.id !== id));
      }, durationMs);
      toastTimersRef.current.set(id, handle);
    },
    [],
  );

  const startProgress = useCallback(
    (label?: string) => {
      clearProgressTimers();
      setProgress({ active: true, percent: 18, label: label ?? null });
      progressTimerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (!prev.active) return prev;
          // Smooth asymptotic ramp up to 86% while waiting for network
          const remaining = 86 - prev.percent;
          const step = Math.max(1.5, remaining * 0.16);
          return {
            ...prev,
            percent: Math.min(86, Math.round(prev.percent + step)),
          };
        });
      }, 180);
    },
    [clearProgressTimers],
  );

  const updateProgress = useCallback((percent: number, label?: string) => {
    setProgress((prev) => ({
      active: true,
      percent: Math.max(prev.percent, Math.min(99, Math.round(percent))),
      label: label !== undefined ? label : prev.label,
    }));
  }, []);

  const finishProgress = useCallback(() => {
    clearProgressTimers();
    setProgress((prev) => ({
      active: true,
      percent: 100,
      label: prev.label ? t('Selesai', 'Completed') : null,
    }));
    finishTimeoutRef.current = setTimeout(() => {
      setProgress({ active: false, percent: 0, label: null });
    }, 340);
  }, [clearProgressTimers, t]);

  const runWithProgress = useCallback(
    async <T,>(
      label: string,
      fn: (setStep: (pct: number, nextLabel?: string) => void) => Promise<T>,
    ): Promise<T> => {
      const startedAt = Date.now();
      startProgress(label);
      try {
        const result = await fn((pct, nextLabel) => updateProgress(pct, nextLabel));
        // Ensure silky minimum visual progression (~280ms) so progress bar never flickers
        const elapsed = Date.now() - startedAt;
        if (elapsed < 280) {
          updateProgress(92);
          await new Promise((r) => setTimeout(r, 280 - elapsed));
        }
        finishProgress();
        return result;
      } catch (err) {
        finishProgress();
        throw err;
      }
    },
    [startProgress, updateProgress, finishProgress],
  );

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      const entry = { options, resolve };
      setConfirmState((prev) => {
        if (!prev) return entry;
        confirmQueueRef.current.push(entry);
        return prev;
      });
    });
  }, []);

  const settleConfirm = useCallback((accepted: boolean) => {
    setConfirmState((prev) => {
      if (prev) prev.resolve(accepted);
      return confirmQueueRef.current.shift() ?? null;
    });
  }, []);

  // Coordinate Escape in capture phase + body scroll lock so underlying GlassModal never closes on Escape!
  useEffect(() => {
    if (!confirmState) return;
    document.body.dataset.mcConfirmOpen = 'true';
    const prevLocks = Number(document.body.dataset.mcScrollLocks || '0');
    if (prevLocks === 0) {
      document.body.dataset.mcPrevOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    document.body.dataset.mcScrollLocks = String(prevLocks + 1);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        settleConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      delete document.body.dataset.mcConfirmOpen;
      const nextLocks = Math.max(0, Number(document.body.dataset.mcScrollLocks || '1') - 1);
      if (nextLocks === 0) {
        document.body.style.overflow = document.body.dataset.mcPrevOverflow || '';
        delete document.body.dataset.mcScrollLocks;
        delete document.body.dataset.mcPrevOverflow;
      } else {
        document.body.dataset.mcScrollLocks = String(nextLocks);
      }
    };
  }, [confirmState, settleConfirm]);

  // Smooth route transition progress pulse
  const prevPathRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevPathRef.current !== null && prevPathRef.current !== pathname) {
      startProgress();
      const t = setTimeout(() => finishProgress(), 220);
      prevPathRef.current = pathname;
      return () => clearTimeout(t);
    }
    prevPathRef.current = pathname;
  }, [pathname, startProgress, finishProgress]);

  // Global Network Online / Offline Event Handling
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);

    const handleOffline = () => {
      setIsOnline(false);
      toast({
        tone: 'warning',
        title: t('Koneksi Jaringan Terputus', 'Network Connection Lost'),
        description: t(
          'Mode offline aktif. Perubahan tidak dapat disimpan hingga koneksi kembali.',
          'Offline mode active. Changes cannot be saved until connectivity returns.',
        ),
        durationMs: 6000,
      });
    };

    const handleOnline = () => {
      setIsOnline(true);
      toast({
        tone: 'success',
        title: t('Koneksi Kembali Aktif', 'Connection Restored'),
        description: t(
          'Sistem siap menyinkronkan data operasional secara real-time.',
          'System is ready to synchronize operational data in real time.',
        ),
        durationMs: 3600,
      });
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      clearProgressTimers();
      toastTimersRef.current.forEach((handle) => clearTimeout(handle));
      toastTimersRef.current.clear();
    };
  }, [toast, clearProgressTimers, t]);

  const ctxValue = useMemo<FeedbackContextValue>(
    () => ({
      toast,
      confirm,
      startProgress,
      updateProgress,
      finishProgress,
      runWithProgress,
      isOnline,
    }),
    [toast, confirm, startProgress, updateProgress, finishProgress, runWithProgress, isOnline],
  );

  const confirmTone = confirmState?.options.tone ?? 'warning';
  const confirmMeta = TONE_META[confirmTone];
  const ConfirmIcon = confirmMeta.icon;

  return (
    <FeedbackContext.Provider value={ctxValue}>
      {/* Top Ultra-Smooth Progress Bar */}
      <div
        aria-hidden={!progress.active}
        className={`pointer-events-none fixed inset-x-0 top-0 z-[105] h-[3px] transition-opacity duration-300 ${
          progress.active ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div
          style={{ width: `${progress.percent}%` }}
          className="mc-progress-sheen h-full rounded-r-full bg-[var(--mc-accent)] shadow-[0_0_12px_var(--mc-accent)] transition-[width] duration-300 ease-out"
        />
      </div>

      {/* Global Offline Frosted Warning Strip (Docked above Bottom Nav on Mobile so Top App Bar stays unobstructed) */}
      {!isOnline && (
        <div
          role="alert"
          className={`frosted-dialog mc-toast-in fixed inset-x-3 mx-auto flex max-w-xl items-center gap-2.5 rounded-card border-status-warning-border px-3.5 py-2 text-xs font-semibold text-status-warning ${
            isMobileLayout ? 'mobile-safe-offset z-[45]' : 'top-3 z-[85]'
          }`}
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {t(
              'Offline — Perubahan disimpan ke antrean lokal dan disinkronkan saat koneksi kembali.',
              'Offline — Changes are queued locally and will sync when connectivity returns.',
            )}
          </span>
        </div>
      )}

      {children}

      {/* Floating Frosted Glass Progress Pill (during named async operations) */}
      {progress.active && progress.label && (
        <div
          role="status"
          aria-live="polite"
          className={`frosted-dialog mc-toast-in fixed left-1/2 z-[100] w-[min(92vw,360px)] -translate-x-1/2 rounded-[14px] px-4 py-3 ${
            isMobileLayout ? 'bottom-24' : 'bottom-6'
          }`}
        >
          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-mc-accent"
                aria-hidden="true"
              />
              <span className="truncate font-semibold text-mc-text">{progress.label}</span>
            </div>
            <span className="font-mono text-[11px] font-bold text-mc-accent tabular-nums">
              {progress.percent}%
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mc-secondary">
            <div
              style={{ width: `${progress.percent}%` }}
              className="mc-progress-sheen h-full rounded-full bg-[var(--mc-accent)] transition-[width] duration-300 ease-out"
            />
          </div>
        </div>
      )}

      {/* Floating Frosted Glass Toast Notifications (Strictly top-most layer above modals & confirms) */}
      <div
        aria-live="polite"
        aria-label="Notifications"
        className={`pointer-events-none fixed z-[110] flex flex-col gap-2 ${
          isMobileLayout
            ? 'safe-pt inset-x-3 top-4 mx-auto max-w-md'
            : 'right-5 top-5 w-[380px]'
        }`}
      >
        {toasts.map((item) => {
          const meta = TONE_META[item.tone];
          const Icon = meta.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={`frosted-dialog mc-toast-in pointer-events-auto relative overflow-hidden rounded-[12px] border p-3.5 ${meta.borderClass}`}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-ctrl border ${meta.iconBoxClass}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-mc-text">{item.title}</div>
                  {item.description && (
                    <p className="mt-0.5 text-[11px] leading-snug text-mc-text-secondary">
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Tutup notifikasi"
                  className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-mc-secondary/70">
                <div
                  style={{
                    animation: `mc-countdown-bar ${item.durationMs}ms linear forwards`,
                    transformOrigin: 'left center',
                  }}
                  className={`h-full w-full ${meta.barClass}`}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Frosted Glass Confirmation Pop-Up (Desktop Dialog / Mobile Bottom Sheet — Strictly above GlassModal) */}
      {confirmState && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="mc-confirm-title"
          aria-describedby="mc-confirm-desc"
          className={`mc-backdrop-in fixed inset-0 z-[95] flex bg-[#0D1520]/65 backdrop-blur-[6px] ${
            isMobileLayout ? 'items-end justify-center' : 'items-center justify-center p-4'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) settleConfirm(false);
          }}
        >
          <div
            className={`frosted-dialog w-full ${
              isMobileLayout
                ? 'mc-sheet-up safe-pb max-w-xl rounded-t-[22px] px-5 pb-5 pt-3'
                : 'mc-modal-pop max-w-md rounded-overlay p-6'
            }`}
          >
            {isMobileLayout && (
              <div className="mb-3 flex justify-center">
                <span className="h-1 w-10 rounded-full bg-mc-border-strong" aria-hidden="true" />
              </div>
            )}

            <div className="flex items-start gap-3.5">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-card border ${confirmMeta.iconBoxClass}`}
              >
                <ConfirmIcon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="mc-confirm-title"
                  className="text-base font-bold leading-snug text-mc-text"
                >
                  {confirmState.options.title}
                </h2>
                <p
                  id="mc-confirm-desc"
                  className="mt-1 text-xs leading-relaxed text-mc-text-secondary"
                >
                  {confirmState.options.description}
                </p>
              </div>
            </div>

            {confirmState.options.details && confirmState.options.details.length > 0 && (
              <ul className="mt-3.5 space-y-1 rounded-card border border-mc-border bg-mc-secondary/50 px-3.5 py-2.5 text-xs text-mc-text">
                {confirmState.options.details.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mc-accent" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            )}

            {confirmState.options.warningText && (
              <div
                className={`mt-3.5 flex items-start gap-2 rounded-card border px-3 py-2.5 text-[11px] font-medium ${
                  confirmTone === 'danger'
                    ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                    : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                }`}
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{confirmState.options.warningText}</span>
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-2 border-t border-mc-border pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => settleConfirm(false)}
                className="min-h-[38px]"
              >
                {confirmState.options.cancelLabel ?? t('Batal', 'Cancel')}
              </Button>
              <Button
                type="button"
                variant={confirmMeta.confirmVariant}
                size="sm"
                onClick={() => settleConfirm(true)}
                className="min-h-[38px]"
              >
                {confirmState.options.confirmLabel ?? t('Ya, Lanjutkan', 'Yes, Continue')}
              </Button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  return useContext(FeedbackContext);
}
