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
import { setupAndroidBackButton, triggerHaptic } from '@/lib/capacitor-bridge';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isIosSafari: boolean;
  updateAvailable: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => void;
  dismissUpdate: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  canInstall: false,
  isIosSafari: false,
  updateAvailable: false,
  promptInstall: async () => 'unavailable',
  applyUpdate: () => {},
  dismissUpdate: () => {},
});

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useFeedback();
  const { t } = useI18n();

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const reloadingRef = useRef(false);

  // 1) Detect iOS Safari (not yet installed) + listen for Chromium `beforeinstallprompt`
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const ua = navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    const nav = navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      Boolean(nav.standalone) ||
      Boolean(window.matchMedia?.('(display-mode: standalone)').matches);

    setIsIosSafari(isIos && isSafari && !isStandalone);

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      void triggerHaptic('success');
      toast({
        tone: 'success',
        title: t('MineColabs Berhasil Diinstal', 'MineColabs Installed'),
        description: t(
          'Aplikasi sekarang dapat dibuka langsung dari layar utama perangkat.',
          'The app can now be launched directly from your home screen.',
        ),
      });
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [toast, t]);

  // 2) Register Service Worker & track non-disruptive Update Available lifecycle
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let unmounted = false;

    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        if (unmounted) return;

        if (registration.waiting && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = registration.waiting;
          setUpdateAvailable(true);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (
              installing.state === 'installed' &&
              navigator.serviceWorker.controller &&
              !unmounted
            ) {
              waitingWorkerRef.current = installing;
              setUpdateAvailable(true);
            }
          });
        });
      })
      .catch(() => {
        // Service worker registration is optional in non-HTTPS dev environments
      });

    return () => {
      unmounted = true;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    };
  }, []);

  // 3) Android Native APK Hardware Back Button interception
  useEffect(() => {
    return setupAndroidBackButton({
      onExitHint: () => {
        toast({
          tone: 'info',
          title: t('Tekan kembali sekali lagi untuk keluar', 'Press back again to exit'),
          durationMs: 2200,
        });
      },
    });
  }, [toast, t]);

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) return 'unavailable';
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const applyUpdate = useCallback(() => {
    void triggerHaptic('light');
    if (waitingWorkerRef.current) {
      waitingWorkerRef.current.postMessage({ type: 'SKIP_WAITING' });
    } else {
      window.location.reload();
    }
  }, []);

  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  const value = useMemo<PwaContextValue>(
    () => ({
      canInstall: Boolean(deferredPrompt),
      isIosSafari,
      updateAvailable,
      promptInstall,
      applyUpdate,
      dismissUpdate,
    }),
    [deferredPrompt, isIosSafari, updateAvailable, promptInstall, applyUpdate, dismissUpdate],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa() {
  return useContext(PwaContext);
}
