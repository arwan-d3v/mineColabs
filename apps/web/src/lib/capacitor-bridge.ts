interface CapacitorPushPluginLike {
  requestPermissions?: () => Promise<{ receive?: string }>;
  register?: () => Promise<void>;
  addListener?: (
    eventName: string,
    listener: (payload: { value?: string }) => void,
  ) => Promise<{ remove: () => Promise<void> }>;
}

interface CapacitorGeolocationPluginLike {
  getCurrentPosition?: (options?: {
    enableHighAccuracy?: boolean;
    timeout?: number;
  }) => Promise<{ coords: { latitude: number; longitude: number; accuracy: number } }>;
}

interface CapacitorGlobalLike {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    PushNotifications?: CapacitorPushPluginLike;
    Geolocation?: CapacitorGeolocationPluginLike;
  };
}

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
 * Registers Firebase Cloud Messaging (FCM) device token when running inside
 * the MineColabs Capacitor Android APK shell. No-op in standard web browsers.
 */
export async function registerNativeFcmPush(
  onToken: (deviceToken: string) => Promise<void> | void,
): Promise<boolean> {
  const cap = getCapacitor();
  if (!cap?.isNativePlatform?.()) return false;
  const push = cap.Plugins?.PushNotifications;
  if (!push?.requestPermissions || !push?.register || !push?.addListener) {
    return false;
  }

  try {
    const perm = await push.requestPermissions();
    if (perm?.receive !== 'granted') return false;

    await push.addListener('registration', (token) => {
      if (token?.value) {
        void onToken(token.value);
      }
    });
    await push.register();
    return true;
  } catch {
    return false;
  }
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
      return {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy),
      };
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
    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy),
    };
  } catch {
    return null;
  }
}
