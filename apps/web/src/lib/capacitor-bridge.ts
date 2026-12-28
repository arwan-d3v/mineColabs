export type NativePushPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

interface CapacitorPushNotificationSchema {
  id?: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}

interface CapacitorPushPluginLike {
  checkPermissions?: () => Promise<{ receive?: string }>;
  requestPermissions?: () => Promise<{ receive?: string }>;
  register?: () => Promise<void>;
  createChannel?: (channel: {
    id: string;
    name: string;
    description?: string;
    importance?: number;
    visibility?: number;
    sound?: string;
    vibration?: boolean;
  }) => Promise<void>;
  addListener?: (
    eventName: string,
    listener: (payload: Record<string, unknown>) => void,
  ) => Promise<{ remove: () => Promise<void> }>;
}

interface CapacitorGeolocationPluginLike {
  getCurrentPosition?: (options?: {
    enableHighAccuracy?: boolean;
    timeout?: number;
  }) => Promise<{ coords: { latitude: number; longitude: number; accuracy: number } }>;
}

interface CapacitorStatusBarPluginLike {
  setBackgroundColor?: (options: { color: string }) => Promise<void>;
  setStyle?: (options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
  setOverlaysWebView?: (options: { overlay: boolean }) => Promise<void>;
}

interface CapacitorHapticsPluginLike {
  impact?: (options: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  notification?: (options: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
}

interface CapacitorAppPluginLike {
  addListener?: (
    eventName: 'backButton',
    listener: (event: { canGoBack: boolean }) => void,
  ) => Promise<{ remove: () => Promise<void> }>;
  exitApp?: () => Promise<void>;
}

interface CapacitorGlobalLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    PushNotifications?: CapacitorPushPluginLike;
    Geolocation?: CapacitorGeolocationPluginLike;
    StatusBar?: CapacitorStatusBarPluginLike;
    Haptics?: CapacitorHapticsPluginLike;
    App?: CapacitorAppPluginLike;
  };
}

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

function getCapacitor(): CapacitorGlobalLike | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as { Capacitor?: CapacitorGlobalLike }).Capacitor;
  return cap ?? null;
}

export function isNativeCapacitorApp(): boolean {
  const cap = getCapacitor();
  return Boolean(cap?.isNativePlatform?.());
}

/**
 * Synchronizes browser/PWA `<meta name="theme-color">` and native Capacitor
 * Android StatusBar color + icon contrast whenever theme toggles Light <-> Dark.
 */
export async function syncNativeStatusBar(theme: 'light' | 'dark'): Promise<void> {
  if (typeof document === 'undefined') return;
  const bgColor = theme === 'dark' ? '#111820' : '#F2F5F9';

  try {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = bgColor;

    // Also update media-scoped theme-color tags so Android Chrome / iOS Safari pick active theme immediately
    const scopedMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"][media]');
    scopedMetas.forEach((tag) => {
      tag.content = bgColor;
    });
  } catch {
    // ignore DOM mutation errors in constrained environments
  }

  const cap = getCapacitor();
  const statusBar = cap?.Plugins?.StatusBar;
  if (!cap?.isNativePlatform?.() || !statusBar) return;

  try {
    await statusBar.setBackgroundColor?.({ color: bgColor });
    // Capacitor StatusBar: DARK = light icons on dark bar, LIGHT = dark icons on light bar
    await statusBar.setStyle?.({ style: theme === 'dark' ? 'DARK' : 'LIGHT' });
  } catch {
    // ignore if StatusBar plugin is unavailable on platform
  }
}

/**
 * Triggers tactile haptic feedback for field industrial actions (P2H Critical FAIL,
 * Clock-In/Out, WO state transition). Uses Capacitor Haptics natively, with gentle
 * Vibration API fallback on Android Chrome PWA.
 */
export async function triggerHaptic(kind: HapticStyle = 'light'): Promise<void> {
  if (typeof window === 'undefined') return;
  const cap = getCapacitor();
  const haptics = cap?.Plugins?.Haptics;

  if (cap?.isNativePlatform?.() && haptics) {
    try {
      if (kind === 'success' || kind === 'warning' || kind === 'error') {
        await haptics.notification?.({
          type: kind.toUpperCase() as 'SUCCESS' | 'WARNING' | 'ERROR',
        });
      } else {
        await haptics.impact?.({
          style: kind.toUpperCase() as 'LIGHT' | 'MEDIUM' | 'HEAVY',
        });
      }
      return;
    } catch {
      // fall through to web vibration fallback
    }
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const patternMap: Record<HapticStyle, number | number[]> = {
        light: 10,
        medium: 18,
        heavy: 30,
        success: [12, 35, 18],
        warning: [24, 45, 24],
        error: [35, 45, 35],
      };
      navigator.vibrate(patternMap[kind]);
    }
  } catch {
    // vibration API is optional and unsupported on iOS Safari
  }
}

/**
 * Handles Android hardware/gesture Back Button cleanly inside the Capacitor APK shell:
 * 1) Closes open confirmation dialogs, modals, or mobile bottom sheets first.
 * 2) Navigates back in router history when `canGoBack` is true and not at root.
 * 3) Double-tap back to exit cleanly on root screen (`/` or `/login`).
 */
export function setupAndroidBackButton(options: {
  onExitHint: () => void;
}): () => void {
  const cap = getCapacitor();
  const appPlugin = cap?.Plugins?.App;
  if (!cap?.isNativePlatform?.() || !appPlugin?.addListener) {
    return () => {};
  }

  let lastBackAt = 0;
  let removed = false;
  let removeHandle: (() => Promise<void>) | null = null;

  void appPlugin
    .addListener('backButton', ({ canGoBack }) => {
      if (removed) return;

      // Priority 1: Close active confirm dialog, GlassModal, or mobile bottom sheet
      const hasOpenOverlay =
        document.body.dataset.mcConfirmOpen === 'true' ||
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"]')) ||
        Boolean(document.querySelector('[data-mc-sheet="open"]'));

      if (hasOpenOverlay) {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        return;
      }

      // Priority 2: Standard browser history back when not on root route
      const path = window.location.pathname;
      const isRootRoute = path === '/' || path === '/login' || path === '/public';
      if (canGoBack && !isRootRoute) {
        window.history.back();
        return;
      }

      // Priority 3: Double-tap to exit within 2 seconds
      const now = Date.now();
      if (now - lastBackAt < 2000) {
        void appPlugin.exitApp?.();
      } else {
        lastBackAt = now;
        void triggerHaptic('light');
        options.onExitHint();
      }
    })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        removeHandle = handle.remove;
      }
    })
    .catch(() => {
      // ignore if App plugin is not installed in web preview
    });

  return () => {
    removed = true;
    if (removeHandle) {
      void removeHandle();
    }
  };
}

function mapCapacitorPermission(raw?: string): NativePushPermissionState {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  if (raw === 'prompt' || raw === 'prompt-with-rationale') return 'prompt';
  return 'prompt';
}

/**
 * Checks native Android/iOS Capacitor PushNotifications permission state WITHOUT
 * triggering the OS prompt prematurely, so the UI can show a pre-permission dialog first.
 */
export async function getNativePushPermissionState(): Promise<NativePushPermissionState> {
  const cap = getCapacitor();
  if (!cap?.isNativePlatform?.()) return 'unsupported';
  const push = cap.Plugins?.PushNotifications;
  if (!push) return 'unsupported';

  try {
    if (push.checkPermissions) {
      const res = await push.checkPermissions();
      return mapCapacitorPermission(res?.receive);
    }
    return 'prompt';
  } catch {
    return 'prompt';
  }
}

export interface RegisterNativeFcmOptions {
  onToken: (deviceToken: string) => Promise<void> | void;
  onForegroundNotification?: (payload: {
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }) => void;
  onNotificationAction?: (actionUrl: string | null, data?: Record<string, unknown>) => void;
  /**
   * When false, only registers if Android/iOS OS permission is already `granted`
   * (avoiding unexpected raw OS dialogs before our user-friendly permission pop-up).
   */
  requestIfPrompt?: boolean;
}

let activePushHandles: Array<{ remove: () => Promise<void> }> = [];

async function clearActivePushListeners() {
  const prev = activePushHandles;
  activePushHandles = [];
  await Promise.all(prev.map((h) => h.remove().catch(() => undefined)));
}

/**
 * Registers Firebase Cloud Messaging (FCM) device token + Android Notification Channel +
 * foreground & notification-tap listeners inside the MineColabs Capacitor Android APK shell.
 * No-op in standard web browsers.
 */
export async function registerNativeFcmPush(
  input: ((deviceToken: string) => Promise<void> | void) | RegisterNativeFcmOptions,
): Promise<{ ok: boolean; permission: NativePushPermissionState }> {
  const options: RegisterNativeFcmOptions =
    typeof input === 'function' ? { onToken: input, requestIfPrompt: true } : input;

  const cap = getCapacitor();
  if (!cap?.isNativePlatform?.()) {
    return { ok: false, permission: 'unsupported' };
  }
  const push = cap.Plugins?.PushNotifications;
  if (!push?.requestPermissions || !push?.register || !push?.addListener) {
    return { ok: false, permission: 'unsupported' };
  }

  try {
    let permission = await getNativePushPermissionState();
    if (permission !== 'granted') {
      if (options.requestIfPrompt === false) {
        return { ok: false, permission };
      }
      const req = await push.requestPermissions();
      permission = mapCapacitorPermission(req?.receive);
      if (permission !== 'granted') {
        return { ok: false, permission };
      }
    }

    // Create high-importance Android 8+ notification channels with audible sound & vibration
    // so CRITICAL / WARNING alerts ring reliably in foreground, background, and lock-screen
    if (push.createChannel) {
      await Promise.all([
        push
          .createChannel({
            id: 'minecolabs_alerts',
            name: 'MineColabs Operational Alerts',
            description: 'Work Orders, P2H Safety Interlock, SLA & Expiry Alerts',
            importance: 5,
            visibility: 1,
            sound: 'default',
            vibration: true,
          })
          .catch(() => undefined),
        push
          .createChannel({
            id: 'minecolabs_critical',
            name: 'MineColabs Critical Alarms',
            description: 'High-priority audible alarms for CRITICAL Work Orders & Grounded Units',
            importance: 5,
            visibility: 1,
            sound: 'default',
            vibration: true,
          })
          .catch(() => undefined),
      ]);
    }

    await clearActivePushListeners();

    const regHandle = await push.addListener('registration', (token) => {
      const val = typeof token?.value === 'string' ? token.value : '';
      if (val) {
        void options.onToken(val);
      }
    });
    activePushHandles.push(regHandle);

    if (options.onForegroundNotification) {
      const fgHandle = await push.addListener('pushNotificationReceived', (raw) => {
        const notif = raw as unknown as CapacitorPushNotificationSchema;
        options.onForegroundNotification?.({
          title: notif.title || 'MineColabs Operational Alert',
          body: notif.body || '',
          data: notif.data,
        });
      });
      activePushHandles.push(fgHandle);
    }

    if (options.onNotificationAction) {
      const actionHandle = await push.addListener('pushNotificationActionPerformed', (raw) => {
        const notification = raw?.notification as CapacitorPushNotificationSchema | undefined;
        const data = notification?.data ?? (raw?.data as Record<string, unknown> | undefined);
        const actionUrl =
          typeof data?.actionUrl === 'string'
            ? data.actionUrl
            : typeof data?.url === 'string'
              ? data.url
              : null;
        options.onNotificationAction?.(actionUrl, data);
      });
      activePushHandles.push(actionHandle);
    }

    await push.register();
    return { ok: true, permission: 'granted' };
  } catch {
    return { ok: false, permission: 'denied' };
  }
}

function sanitizeGeoCoords(coords: {
  latitude: number;
  longitude: number;
  accuracy: number;
}): { lat: number; lng: number; accuracy: number } | null {
  const { latitude, longitude, accuracy } = coords;
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  const safeAccuracy =
    Number.isFinite(accuracy) && accuracy >= 0
      ? Math.min(5_000_000, Math.round(accuracy))
      : 0;
  return {
    lat: latitude,
    lng: longitude,
    accuracy: safeAccuracy,
  };
}

/**
 * Unified GPS helper that prefers Capacitor native Geolocation inside APK
 * and falls back cleanly to browser navigator.geolocation.
 */
export async function getCurrentPositionNativeAware(
  timeoutMs = 3500,
): Promise<{ lat: number; lng: number; accuracy: number } | null> {
  const cap = getCapacitor();
  if (cap?.isNativePlatform?.() && cap.Plugins?.Geolocation?.getCurrentPosition) {
    try {
      const pos = await cap.Plugins.Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: timeoutMs,
      });
      return sanitizeGeoCoords(pos.coords);
    } catch {
      return null;
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: timeoutMs,
      }),
    );
    return sanitizeGeoCoords(pos.coords);
  } catch {
    return null;
  }
}
