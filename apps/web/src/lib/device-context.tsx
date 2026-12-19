'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type ViewportMode = 'mobile' | 'tablet' | 'desktop';
export type RuntimeShell = 'web' | 'pwa' | 'apk';
export type ViewOverride = 'auto' | 'mobile' | 'desktop';

interface DeviceContextValue {
  viewport: ViewportMode;
  runtime: RuntimeShell;
  viewOverride: ViewOverride;
  isMobileLayout: boolean;
  isCompact: boolean;
  isNativeShell: boolean;
  isHydrated: boolean;
  setViewOverride: (mode: ViewOverride) => void;
}

const DeviceContext = createContext<DeviceContextValue>({
  viewport: 'desktop',
  runtime: 'web',
  viewOverride: 'auto',
  isMobileLayout: false,
  isCompact: false,
  isNativeShell: false,
  isHydrated: false,
  setViewOverride: () => {},
});

const STORAGE_KEY = 'mc_view_override';

function detectRuntimeShell(): RuntimeShell {
  if (typeof window === 'undefined') return 'web';

  const params = new URLSearchParams(window.location.search);
  const queryShell = params.get('shell')?.toLowerCase();
  if (queryShell === 'apk') return 'apk';
  if (queryShell === 'pwa') return 'pwa';

  const win = window as unknown as {
    Capacitor?: { isNativePlatform?: () => boolean };
    ReactNativeWebView?: unknown;
    AndroidInterface?: unknown;
  };

  if (
    win.Capacitor?.isNativePlatform?.() ||
    Boolean(win.ReactNativeWebView) ||
    Boolean(win.AndroidInterface) ||
    document.referrer.startsWith('android-app://') ||
    /; wv\)/i.test(navigator.userAgent)
  ) {
    return 'apk';
  }

  const nav = navigator as Navigator & { standalone?: boolean };
  if (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: minimal-ui)').matches ||
    Boolean(nav.standalone)
  ) {
    return 'pwa';
  }

  return 'web';
}

function detectIsMobileUa(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPod|Mobile|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

function detectViewport(): ViewportMode {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const [viewport, setViewport] = useState<ViewportMode>('desktop');
  const [runtime, setRuntime] = useState<RuntimeShell>('web');
  const [isMobileUa, setIsMobileUa] = useState(false);
  const [viewOverride, setViewOverrideState] = useState<ViewOverride>('auto');
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const sync = () => {
      setRuntime(detectRuntimeShell());
      setViewport(detectViewport());
      setIsMobileUa(detectIsMobileUa());
    };

    sync();

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'mobile' || saved === 'desktop' || saved === 'auto') {
        setViewOverrideState(saved);
      }
    } catch {
      // ignore storage restrictions
    }

    setIsHydrated(true);

    const mobileMq = window.matchMedia?.('(max-width: 767px)');
    const standaloneMq = window.matchMedia?.('(display-mode: standalone)');

    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    mobileMq?.addEventListener?.('change', sync);
    standaloneMq?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      mobileMq?.removeEventListener?.('change', sync);
      standaloneMq?.removeEventListener?.('change', sync);
    };
  }, []);

  const setViewOverride = useCallback((mode: ViewOverride) => {
    setViewOverrideState(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Automatically render Mobile directly when opened on mobile viewport, mobile UA, PWA, or APK!
  const isMobileLayout = useMemo(() => {
    if (viewport === 'mobile') return true;
    if (viewOverride === 'mobile') return true;
    if (viewOverride === 'desktop') return false;
    if (runtime === 'apk' || runtime === 'pwa') return viewport !== 'desktop';
    if (isMobileUa && viewport !== 'desktop') return true;
    return false;
  }, [viewOverride, viewport, runtime, isMobileUa]);

  const value = useMemo<DeviceContextValue>(
    () => ({
      viewport,
      runtime,
      viewOverride,
      isMobileLayout,
      isCompact: isMobileLayout || viewport === 'tablet',
      isNativeShell: runtime === 'pwa' || runtime === 'apk',
      isHydrated,
      setViewOverride,
    }),
    [viewport, runtime, viewOverride, isMobileLayout, isHydrated, setViewOverride],
  );

  useEffect(() => {
    if (!isHydrated) return;
    document.documentElement.dataset.shell = runtime;
    document.documentElement.dataset.layout = isMobileLayout ? 'mobile' : 'desktop';
  }, [isHydrated, runtime, isMobileLayout]);

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

export function useDevice() {
  return useContext(DeviceContext);
}
