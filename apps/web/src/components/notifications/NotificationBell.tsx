'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownUp,
  ArrowUpRight,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CalendarDays,
  Check,
  CheckCheck,
  Clock,
  Flame,
  Info,
  Loader2,
  Monitor,
  Radar,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  NotificationFilterTab,
  NotificationInboxDto,
  NotificationSeverity,
  NotificationSortMode,
  NotificationSoundMode,
  PushChannel,
  RoleCode,
  SOCKET_EVENTS,
  sortNotificationsQueue,
  UserNotificationDto,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { GlassModal } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  getNativePushPermissionState,
  isNativeCapacitorApp,
  NativePushPermissionState,
  registerNativeFcmPush,
  triggerHaptic,
} from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { usePwa } from '@/lib/pwa-context';
import { createRealtimeSocket } from '@/lib/socket';
import {
  playOperationalAlertTone,
  readNotificationSoundMode,
  saveNotificationSoundMode,
  unlockNotificationAudio,
} from '@/lib/sound-notifier';

const DEVICE_PUSH_OPTIN_KEY = 'mc_device_push_enabled';
const PUSH_PROMPT_SNOOZE_KEY = 'mc_push_prompt_dismissed_at';
const PUSH_PROMPT_NEVER_KEY = 'mc_push_prompt_never';
const PUSH_PROMPT_SNOOZE_MS = 24 * 60 * 60 * 1000;

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

/**
 * Displays a real OS-level pop-up notification via the active PWA Service Worker
 * (required by Android/iOS PWA & Chrome desktop) or falls back to `new Notification(...)`.
 */
async function showNativeDeviceNotification(params: {
  title: string;
  body: string;
  url?: string | null;
  tag?: string;
  requireInteraction?: boolean;
  onNavigate?: (url: string) => void;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const targetUrl = params.url || '/';

  // Preferred path: ServiceWorkerRegistration.showNotification (Desktop Chrome/Edge/Firefox + installed Android/iOS PWA)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: params.tag || `mc-alert-${Date.now()}`,
          requireInteraction: Boolean(params.requireInteraction),
          data: { url: targetUrl },
        });
        return true;
      }
    } catch {
      // fall through to window.Notification
    }
  }

  // Fallback path: Direct Desktop Browser Notification API
  try {
    const n = new Notification(params.title, {
      body: params.body,
      icon: '/icon-192.png',
      tag: params.tag || `mc-alert-${Date.now()}`,
      requireInteraction: Boolean(params.requireInteraction),
    });
    n.onclick = () => {
      window.focus();
      n.close();
      if (params.onNavigate && targetUrl) {
        params.onNavigate(targetUrl);
      }
    };
    return true;
  } catch {
    return false;
  }
}

function getLocalDayKey(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '0000-00-00';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface NotificationDateMeta {
  dayKey: string;
  dayName: string;
  dayBadge: string;
  dayRecency: 'today' | 'yesterday' | 'older';
  dateLabel: string;
  timeLabel: string;
  relative: string;
  isFresh: boolean;
}

function formatNotificationMeta(iso: string, locale: 'id' | 'en'): NotificationDateMeta {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return {
      dayKey: '0000-00-00',
      dayName: '—',
      dayBadge: '—',
      dayRecency: 'older',
      dateLabel: '—',
      timeLabel: '—',
      relative: '',
      isFresh: false,
    };
  }

  const localeTag = locale === 'id' ? 'id-ID' : 'en-GB';
  const dayName = new Intl.DateTimeFormat(localeTag, { weekday: 'long' }).format(date);
  const dayShort = new Intl.DateTimeFormat(localeTag, { weekday: 'short' }).format(date);
  const dateLabel = new Intl.DateTimeFormat(localeTag, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  const now = new Date();
  const todayKey = getLocalDayKey(now.toISOString());
  const yesterday = new Date(now.getTime() - 86_400_000);
  const yesterdayKey = getLocalDayKey(yesterday.toISOString());
  const dayKey = getLocalDayKey(iso);

  let dayRecency: 'today' | 'yesterday' | 'older' = 'older';
  let dayBadge = dayShort;
  if (dayKey === todayKey) {
    dayRecency = 'today';
    dayBadge = locale === 'id' ? `HARI INI · ${dayShort}` : `TODAY · ${dayShort}`;
  } else if (dayKey === yesterdayKey) {
    dayRecency = 'yesterday';
    dayBadge = locale === 'id' ? `KEMARIN · ${dayShort}` : `YESTERDAY · ${dayShort}`;
  }

  const diffMin = Math.floor((now.getTime() - date.getTime()) / 60_000);
  let relative = '';
  if (diffMin < 1) {
    relative = locale === 'id' ? 'Baru saja' : 'Just now';
  } else if (diffMin < 60) {
    relative = locale === 'id' ? `${diffMin}m lalu` : `${diffMin}m ago`;
  } else if (diffMin < 1440) {
    const hrs = Math.floor(diffMin / 60);
    relative = locale === 'id' ? `${hrs}j lalu` : `${hrs}h ago`;
  } else {
    const days = Math.floor(diffMin / 1440);
    relative = locale === 'id' ? `${days}h lalu` : `${days}d ago`;
  }

  return {
    dayKey,
    dayName,
    dayBadge,
    dayRecency,
    dateLabel,
    timeLabel,
    relative,
    isFresh: diffMin >= 0 && diffMin <= 15,
  };
}

function getDayRecencyPillClass(recency: 'today' | 'yesterday' | 'older') {
  if (recency === 'today') {
    return 'border-status-success-border bg-status-success-bg text-status-success';
  }
  if (recency === 'yesterday') {
    return 'border-status-warning-border bg-status-warning-bg text-status-warning';
  }
  return 'border-mc-border-strong bg-mc-secondary text-mc-text';
}

export function NotificationBell({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { isMobileLayout, runtime, isHydrated } = useDevice();
  const { isIosSafari } = usePwa();
  const { toast, isOnline } = useFeedback();
  const { locale, t } = useI18n();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationFilterTab>('all');
  const [sortByTab, setSortByTab] = useState<
    Record<NotificationFilterTab, NotificationSortMode>
  >({
    all: 'priority',
    unread: 'priority',
    read: 'date',
  });
  const [severityFilter, setSeverityFilter] = useState<NotificationSeverity | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [inbox, setInbox] = useState<NotificationInboxDto | null>(null);
  const [busyPush, setBusyPush] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [testingSound, setTestingSound] = useState(false);
  const [scanning, setScanning] = useState(false);

  const [soundMode, setSoundMode] = useState<NotificationSoundMode>('ALL');
  const [promptIncludeSound, setPromptIncludeSound] = useState(true);

  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const [nativePermission, setNativePermission] =
    useState<NativePushPermissionState>('unsupported');
  const [hasSwPushSubscription, setHasSwPushSubscription] = useState(false);
  const [devicePushEnabled, setDevicePushEnabled] = useState(false);
  const [showPermissionPrompt, setShowPermissionPrompt] = useState(false);

  const activeSort = sortByTab[activeTab];

  const canScanAlerts =
    user?.role === RoleCode.SUPER_ADMIN ||
    user?.role === RoleCode.ADMIN ||
    user?.role === RoleCode.SUPERVISOR ||
    user?.role === RoleCode.FOREMAN;

  useEffect(() => {
    setMounted(true);
    setSoundMode(readNotificationSoundMode());
  }, []);

  // Automatically unlock Web Audio API on first user gesture whenever sound alerts are active
  useEffect(() => {
    if (typeof window === 'undefined' || soundMode === 'MUTE') return;
    const onFirstGesture = () => {
      void unlockNotificationAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, [soundMode]);

  const handleChangeSoundMode = useCallback(
    async (nextMode: NotificationSoundMode) => {
      void triggerHaptic('light');
      setSoundMode(nextMode);
      saveNotificationSoundMode(nextMode);
      if (nextMode !== 'MUTE') {
        await unlockNotificationAudio();
        await playOperationalAlertTone(
          nextMode === 'CRITICAL_WARNING' ? 'WARNING' : 'INFO',
          { mode: nextMode, force: true },
        );
      }
    },
    [],
  );

  const handleCycleMobileSoundMode = useCallback(() => {
    const order: NotificationSoundMode[] = ['ALL', 'CRITICAL_WARNING', 'MUTE'];
    const idx = order.indexOf(soundMode);
    const next = order[(idx + 1) % order.length];
    void handleChangeSoundMode(next);
  }, [soundMode, handleChangeSoundMode]);

  const handleTestSoundTone = useCallback(async () => {
    setTestingSound(true);
    try {
      await unlockNotificationAudio();
      const played = await playOperationalAlertTone('CRITICAL', { force: true });
      toast({
        tone: played ? 'success' : 'warning',
        title: played
          ? t('Suara Alarm Operasional Aktif', 'Operational Alert Sound Active')
          : t('Audio Diblokir Browser', 'Audio Blocked by Browser'),
        description: played
          ? t(
              'Nada alarm CRITICAL berhasil diputar melalui Web Audio (offline-ready).',
              'CRITICAL alarm tone played cleanly via offline-ready Web Audio.',
            )
          : t(
              'Pastikan volume perangkat aktif dan izinkan audio pada browser.',
              'Ensure device volume is unmuted and audio is permitted.',
            ),
      });
    } finally {
      setTestingSound(false);
    }
  }, [toast, t]);

  const syncDevicePushState = useCallback(async () => {
    if (typeof window === 'undefined') return;

    if (isNativeCapacitorApp()) {
      const capPerm = await getNativePushPermissionState();
      setNativePermission(capPerm);
      setDevicePushEnabled(capPerm === 'granted');
      return;
    }

    if (!('Notification' in window)) {
      setBrowserPermission('unsupported');
      setDevicePushEnabled(false);
      return;
    }

    const perm = Notification.permission;
    setBrowserPermission(perm);

    const optIn = localStorage.getItem(DEVICE_PUSH_OPTIN_KEY);
    const enabled = perm === 'granted' && optIn !== '0';
    setDevicePushEnabled(enabled);

    if ('serviceWorker' in navigator && 'PushManager' in window) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const existingSub = await reg.pushManager.getSubscription();
        setHasSwPushSubscription(Boolean(existingSub));
      } catch {
        setHasSwPushSubscription(false);
      }
    }
  }, []);

  const loadInbox = useCallback(async () => {
    if (!user || !isOnline) return;
    try {
      const data = await apiFetch<NotificationInboxDto>('/notifications?limit=120');
      setInbox(data);
    } catch {
      // ignore offline/transient fetch errors
    }
  }, [user, isOnline]);

  const registerApkPushBridge = useCallback(
    async (requestIfPrompt: boolean) => {
      const result = await registerNativeFcmPush({
        requestIfPrompt,
        onToken: async (deviceToken) => {
          await apiFetch('/notifications/subscriptions', {
            method: 'POST',
            body: JSON.stringify({
              channel: PushChannel.FCM_ANDROID,
              deviceToken,
              userAgent:
                typeof navigator !== 'undefined' ? navigator.userAgent : 'Capacitor-Android',
            }),
          }).catch(() => undefined);
        },
        onForegroundNotification: (payload) => {
          const sev = String(payload.data?.severity || '').toUpperCase();
          void playOperationalAlertTone(sev || 'WARNING');
          toast({
            tone:
              sev === 'CRITICAL' ? 'danger' : sev === 'WARNING' ? 'warning' : 'info',
            title: payload.title,
            description: payload.body,
            durationMs: sev === 'CRITICAL' ? 7500 : 5000,
          });
          void loadInbox();
        },
        onNotificationAction: (actionUrl) => {
          if (actionUrl) {
            setOpen(false);
            router.push(actionUrl);
          } else {
            setOpen(true);
          }
        },
      });
      setNativePermission(result.permission);
      if (result.ok) {
        setDevicePushEnabled(true);
      }
      return result;
    },
    [toast, loadInbox, router],
  );

  useEffect(() => {
    void syncDevicePushState();
  }, [syncDevicePushState]);

  // Proactive Pre-Permission Pop-Up for Desktop Web, Mobile/Desktop PWA & Capacitor Android APK
  useEffect(() => {
    if (!user || !isHydrated || typeof window === 'undefined') return;

    const neverAsk = localStorage.getItem(PUSH_PROMPT_NEVER_KEY) === '1';
    if (neverAsk) return;

    const snoozedAt = Number(localStorage.getItem(PUSH_PROMPT_SNOOZE_KEY) || '0');
    if (snoozedAt > 0 && Date.now() - snoozedAt < PUSH_PROMPT_SNOOZE_MS) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        if (cancelled) return;

        // 1) Capacitor Android APK: only prompt if Android OS permission is still `prompt`
        if (isNativeCapacitorApp()) {
          const capPerm = await getNativePushPermissionState();
          if (cancelled) return;
          setNativePermission(capPerm);
          if (capPerm === 'prompt') {
            setShowPermissionPrompt(true);
          }
          return;
        }

        // 2) iOS Safari browser (not yet added to Home Screen): show 2-step PWA install guidance
        if (isIosSafari) {
          setShowPermissionPrompt(true);
          return;
        }

        // 3) Desktop Web & Installed PWA (Android/Desktop/iOS 16.4+ PWA): ask politely if permission is `default`
        if ('Notification' in window && Notification.permission === 'default') {
          setShowPermissionPrompt(true);
        }
      })();
    }, 1500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [user, isHydrated, isIosSafari]);

  useEffect(() => {
    if (!user) {
      setInbox(null);
      setShowPermissionPrompt(false);
      return;
    }
    void loadInbox();

    // If inside Capacitor APK and permission is ALREADY granted, attach FCM & foreground listeners silently
    if (isNativeCapacitorApp()) {
      void registerApkPushBridge(false);
    }

    const socket = createRealtimeSocket();
    if (!socket) return;

    const handleIncoming = (notif: UserNotificationDto) => {
      setInbox((prev) => {
        if (!prev) {
          return {
            unreadCount: 1,
            items: [notif],
            vapidPublicKey: null,
            webPushConfigured: false,
            fcmConfigured: false,
            activeSubscriptionsCount: 0,
          };
        }
        if (prev.items.some((i) => i.id === notif.id)) return prev;
        return {
          ...prev,
          unreadCount: prev.unreadCount + 1,
          items: [notif, ...prev.items].slice(0, 150),
        };
      });

      void triggerHaptic(
        notif.severity === NotificationSeverity.CRITICAL ? 'error' : 'warning',
      );
      void playOperationalAlertTone(notif.severity);

      toast({
        tone:
          notif.severity === NotificationSeverity.CRITICAL
            ? 'danger'
            : notif.severity === NotificationSeverity.WARNING
              ? 'warning'
              : 'info',
        title: `[${notif.severity}] ${notif.title}`,
        description: notif.body,
        durationMs: notif.severity === NotificationSeverity.CRITICAL ? 7500 : 4800,
      });

      // Bridge live operational alerts directly to native Desktop Browser / PWA OS Notification tray
      const optIn =
        typeof window !== 'undefined' ? localStorage.getItem(DEVICE_PUSH_OPTIN_KEY) : null;
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        optIn !== '0'
      ) {
        void showNativeDeviceNotification({
          title: `[${notif.severity}] ${notif.title}`,
          body: notif.body,
          url: notif.actionUrl || '/',
          tag: notif.id,
          requireInteraction: notif.severity === NotificationSeverity.CRITICAL,
          onNavigate: (url) => router.push(url),
        });
      }
    };

    socket.on(SOCKET_EVENTS.NOTIFICATION_CREATED, handleIncoming);
    return () => {
      socket.disconnect();
    };
  }, [user, loadInbox, toast, router, registerApkPushBridge]);

  const dismissPermissionPrompt = (permanent = false) => {
    setShowPermissionPrompt(false);
    try {
      if (permanent) {
        localStorage.setItem(PUSH_PROMPT_NEVER_KEY, '1');
      } else {
        localStorage.setItem(PUSH_PROMPT_SNOOZE_KEY, String(Date.now()));
      }
    } catch {
      // ignore storage errors
    }
  };

  const markItemReadOnly = async (item: UserNotificationDto) => {
    if (item.isRead) return;
    void triggerHaptic('light');
    const nowIso = new Date().toISOString();
    setInbox((prev) =>
      prev
        ? {
            ...prev,
            unreadCount: Math.max(0, prev.unreadCount - 1),
            items: prev.items.map((x) =>
              x.id === item.id ? { ...x, isRead: true, readAt: nowIso } : x,
            ),
          }
        : prev,
    );
    await apiFetch(`/notifications/${item.id}/read`, { method: 'PATCH' }).catch(
      () => undefined,
    );
  };

  const handleOpenNotification = async (item: UserNotificationDto) => {
    await markItemReadOnly(item);
    if (item.actionUrl) {
      setOpen(false);
      router.push(item.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    void triggerHaptic('light');
    const nowIso = new Date().toISOString();
    setInbox((prev) =>
      prev
        ? {
            ...prev,
            unreadCount: 0,
            items: prev.items.map((x) =>
              x.isRead ? x : { ...x, isRead: true, readAt: nowIso },
            ),
          }
        : prev,
    );
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
  };

  const handleEnableDevicePush = async (withSoundOptIn?: boolean) => {
    setBusyPush(true);
    try {
      if (withSoundOptIn === true) {
        setSoundMode('ALL');
        saveNotificationSoundMode('ALL');
        await unlockNotificationAudio();
        void playOperationalAlertTone('INFO', { mode: 'ALL', force: true });
      } else if (withSoundOptIn === false) {
        setSoundMode('MUTE');
        saveNotificationSoundMode('MUTE');
      } else if (soundMode !== 'MUTE') {
        await unlockNotificationAudio();
      }

      // 1) Capacitor Android Native APK -> request OS permission + register FCM + channel
      if (isNativeCapacitorApp()) {
        const res = await registerApkPushBridge(true);
        if (res.ok) {
          setShowPermissionPrompt(false);
          void triggerHaptic('success');
          toast({
            tone: 'success',
            title: t('Push Android APK Aktif', 'Android APK Push Enabled'),
            description: t(
              'Perangkat Android ini telah terhubung ke alert pop-up MineColabs (FCM & Foreground).',
              'This Android device is now linked to MineColabs pop-up alerts (FCM & Foreground).',
            ),
          });
          await loadInbox();
        } else {
          toast({
            tone: 'warning',
            title: t('Izin Push Android Belum Diberikan', 'Android Push Permission Needed'),
            description: t(
              'Izinkan notifikasi untuk MineColabs di Pengaturan Aplikasi Android → Notifikasi.',
              'Allow notifications for MineColabs in Android App Settings → Notifications.',
            ),
            durationMs: 6500,
          });
        }
        return;
      }

      // 2) Desktop Browser & Installed PWA -> native Notification permission + Service Worker bridge
      if (typeof window === 'undefined' || !('Notification' in window)) {
        toast({
          tone: 'warning',
          title: t('Notifikasi Tidak Didukung Browser Ini', 'Notifications Not Supported'),
          description: t(
            'Pada iOS, ketuk Share → Add to Home Screen (PWA) terlebih dahulu untuk mengaktifkan pop-up push.',
            'On iOS, tap Share → Add to Home Screen (PWA) first to enable pop-up push notifications.',
          ),
          durationMs: 6500,
        });
        return;
      }

      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      setBrowserPermission(perm);

      if (perm !== 'granted') {
        setShowPermissionPrompt(false);
        toast({
          tone: 'warning',
          title: t('Izin Notifikasi Ditolak Browser', 'Browser Notification Permission Blocked'),
          description: t(
            'Klik ikon gembok/info di address bar browser lalu ubah Notifications menjadi Allow.',
            'Click the site info icon in the browser address bar and set Notifications to Allow.',
          ),
          durationMs: 6500,
        });
        return;
      }

      setShowPermissionPrompt(false);
      localStorage.setItem(DEVICE_PUSH_OPTIN_KEY, '1');
      setDevicePushEnabled(true);

      // 3) Upgrade automatically to closed-tab Web Push VAPID when server VAPID key is configured
      let vapidLinked = false;
      if (
        inbox?.vapidPublicKey &&
        'serviceWorker' in navigator &&
        'PushManager' in window
      ) {
        try {
          const reg = await navigator.serviceWorker.ready;
          let sub = await reg.pushManager.getSubscription();
          if (!sub) {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: urlBase64ToUint8Array(inbox.vapidPublicKey),
            });
          }
          const json = sub.toJSON();
          if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
            await apiFetch('/notifications/subscriptions', {
              method: 'POST',
              body: JSON.stringify({
                channel: PushChannel.WEB_PUSH,
                endpoint: json.endpoint,
                p256dh: json.keys.p256dh,
                auth: json.keys.auth,
                userAgent: navigator.userAgent,
              }),
            });
            vapidLinked = true;
            setHasSwPushSubscription(true);
          }
        } catch {
          // Keep native browser/PWA notification active even if PushManager rejects (e.g. non-HTTPS LAN)
        }
      }

      // 4) Fire an immediate real OS / Browser / PWA notification to verify native connection
      await showNativeDeviceNotification({
        title: t('MineColabs Push Terhubung', 'MineColabs Push Connected'),
        body: vapidLinked
          ? t(
              'Alert operasional & background Web Push VAPID aktif di perangkat ini.',
              'Operational alerts and background Web Push VAPID are active on this device.',
            )
          : t(
              'Pop-up notifikasi desktop/PWA aktif — alert CRITICAL, P2H, dan SLA akan tampil langsung.',
              'Desktop/PWA pop-up notifications active — CRITICAL, P2H, and SLA alerts will pop up natively.',
            ),
        url: '/fleet',
        tag: 'minecolabs-push-connected',
        onNavigate: (url) => router.push(url),
      });

      void triggerHaptic('success');
      toast({
        tone: 'success',
        title: vapidLinked
          ? t('Push Browser & Background VAPID Aktif', 'Browser & Background VAPID Push Active')
          : t('Pop-Up Notifikasi Desktop / PWA Aktif', 'Desktop / PWA Pop-Up Notifications Active'),
        description: vapidLinked
          ? t(
              'Perangkat ini terhubung penuh (real-time + background push saat tab tertutup).',
              'This device is fully connected (real-time + background push when closed).',
            )
          : t(
              'Terkoneksi ke pop-up notifikasi bawaan perangkat. Untuk push saat tab tertutup total, isi VAPID key di .env server.',
              'Connected to native device pop-up notifications. Configure server VAPID keys for closed-tab background push.',
            ),
        durationMs: 5500,
      });

      await loadInbox();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menghubungkan Push', 'Failed to Connect Push'),
        description: err instanceof Error ? err.message : 'Notification error',
      });
    } finally {
      setBusyPush(false);
    }
  };

  const handleTestNativeNotification = async () => {
    setTestingPush(true);
    try {
      if (isNativeCapacitorApp()) {
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t('Push Android APK Siap', 'Android APK Push Ready'),
          description: t(
            'Izin notifikasi Android aktif dan siap menerima push FCM & alert foreground.',
            'Android notification permission is granted and ready for FCM & foreground alerts.',
          ),
        });
        return;
      }

      const shown = await showNativeDeviceNotification({
        title: t('Test Alert MineColabs FMS', 'MineColabs FMS Test Alert'),
        body: t(
          'Koneksi pop-up notifikasi browser/PWA bawaan perangkat berjalan normal.',
          'Native browser/PWA device pop-up notification connection is working properly.',
        ),
        url: '/',
        tag: `minecolabs-test-${Date.now()}`,
        onNavigate: (url) => router.push(url),
      });
      if (shown) {
        void triggerHaptic('success');
        toast({
          tone: 'success',
          title: t('Notifikasi Uji Dikirim ke Device', 'Test Notification Sent to Device'),
        });
      } else {
        toast({
          tone: 'warning',
          title: t('Aktifkan Izin Notifikasi Terlebih Dahulu', 'Enable Notification Permission First'),
        });
      }
    } finally {
      setTestingPush(false);
    }
  };

  const handleScanAlerts = async () => {
    setScanning(true);
    try {
      const res = await apiFetch<{
        slaAlerts: number;
        trainingAlerts: number;
        fleetComplianceAlerts: number;
      }>('/notifications/scan-alerts', { method: 'POST' });
      const total = res.slaAlerts + res.trainingAlerts + res.fleetComplianceAlerts;
      toast({
        tone: total > 0 ? 'warning' : 'success',
        title: t('Pemindaian Alert Selesai', 'Operational Alert Scan Complete'),
        description: t(
          `SLA: ${res.slaAlerts} · Sertifikat/KIMPER: ${res.trainingAlerts} · Dokumen Sarana: ${res.fleetComplianceAlerts}`,
          `SLA: ${res.slaAlerts} · Training/KIMPER: ${res.trainingAlerts} · Fleet Docs: ${res.fleetComplianceAlerts}`,
        ),
      });
      await loadInbox();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Memindai Alert', 'Alert Scan Failed'),
        description: err instanceof Error ? err.message : 'Scan error',
      });
    } finally {
      setScanning(false);
    }
  };

  const allItems = useMemo(() => inbox?.items ?? [], [inbox]);

  const unreadItemsCount = useMemo(
    () => allItems.filter((item) => !item.isRead).length,
    [allItems],
  );
  const readItemsCount = useMemo(
    () => allItems.filter((item) => item.isRead).length,
    [allItems],
  );

  const unreadSeverityStats = useMemo(() => {
    let critical = 0;
    let warning = 0;
    let info = 0;
    for (const item of allItems) {
      if (item.isRead) continue;
      if (item.severity === NotificationSeverity.CRITICAL) critical += 1;
      else if (item.severity === NotificationSeverity.WARNING) warning += 1;
      else info += 1;
    }
    return { critical, warning, info };
  }, [allItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (severityFilter !== 'ALL' && item.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.entityType ?? '').toLowerCase().includes(q)
      );
    });
  }, [allItems, severityFilter, searchQuery]);

  const visibleItems = useMemo(
    () => sortNotificationsQueue(filteredItems, activeTab, activeSort, getLocalDayKey),
    [filteredItems, activeTab, activeSort],
  );

  const visibleUnreadCount = useMemo(
    () => visibleItems.filter((item) => !item.isRead).length,
    [visibleItems],
  );
  const visibleReadCount = useMemo(
    () => visibleItems.filter((item) => item.isRead).length,
    [visibleItems],
  );

  if (!user) return null;

  const unreadBadgeCount = inbox?.unreadCount ?? unreadItemsCount;
  const isApk = isNativeCapacitorApp() || runtime === 'apk';
  const isPermissionBlocked = isApk
    ? nativePermission === 'denied'
    : browserPermission === 'denied';
  const isDevicePushConnected = isApk
    ? nativePermission === 'granted' || (inbox?.activeSubscriptionsCount ?? 0) > 0
    : (browserPermission === 'granted' && devicePushEnabled) || hasSwPushSubscription;

  const runtimeLabel = isApk
    ? t('Android APK (Capacitor)', 'Android APK (Capacitor)')
    : runtime === 'pwa'
      ? t('PWA (Terinstal)', 'Installed PWA')
      : t('Desktop / Mobile Web', 'Desktop / Mobile Web');

  const sortOptions: Array<{
    key: NotificationSortMode;
    label: string;
    icon: typeof Flame;
  }> = [
    { key: 'priority', label: t('Priority', 'Priority'), icon: Flame },
    { key: 'date', label: t('Date', 'Date'), icon: Calendar },
    { key: 'day', label: t('Day', 'Day'), icon: CalendarDays },
  ];

  const sortOrderCaption = (() => {
    if (activeTab === 'read') {
      if (activeSort === 'date') {
        return t(
          'Baru saja dibaca otomatis masuk paling atas · Riwayat terlama di paling bawah.',
          'Most recently read lands at the top · Oldest read history at the bottom.',
        );
      }
      if (activeSort === 'day') {
        return t(
          'Dikelompokkan per hari dibaca (Hari Ini di atas) → Prioritas → Terbaru dibaca.',
          'Grouped by read day (Today on top) → Priority → Most recently read.',
        );
      }
      return t(
        'Diurutkan berdasarkan Prioritas (CRITICAL → WARNING → INFO), lalu terbaru dibaca di atas.',
        'Ordered by Priority (CRITICAL → WARNING → INFO), then most recently read on top.',
      );
    }

    if (activeSort === 'day') {
      return activeTab === 'all'
        ? t(
            'Unread per Hari (Hari Ini di atas, pertama masuk di bawah) · Item yang dibaca otomatis turun ke bagian Read & masuk teratas di tab Read.',
            'Unread grouped by Day (Today on top, first-in at bottom) · Read items auto-drop to Read section & top of Read tab.',
          )
        : t(
            'Dikelompokkan per Hari (Hari Ini di atas → Prioritas) · Notifikasi pertama masuk di paling bawah.',
            'Grouped by Day (Today on top → Priority) · Earliest / first-in notification at the bottom.',
          );
    }

    if (activeSort === 'date') {
      return activeTab === 'all'
        ? t(
            'Terbaru di atas, pertama masuk di bawah · Item yang dibaca otomatis turun ke bagian Read & masuk paling atas tab Read.',
            'Newest on top, first-in at bottom · Read items auto-drop into Read section & top of Read tab.',
          )
        : t(
            'Urutan tanggal & jam terbaru di atas · Notifikasi yang pertama masuk berada di paling bawah.',
            'Newest date & time on top · First-in notification stays at the bottom.',
          );
    }

    return activeTab === 'all'
      ? t(
          'Unread di atas (CRITICAL → WARNING → INFO, pertama masuk di bawah) · Setelah dibaca auto turun ke bawah & masuk paling atas tab Read.',
          'Unread on top (CRITICAL → WARNING → INFO, first-in at bottom) · After reading, auto-drops below & lands at top of Read tab.',
        )
      : t(
          'Prioritas tertinggi (CRITICAL → WARNING → INFO) & terbaru di atas · Pertama masuk di paling bawah.',
          'Highest priority (CRITICAL → WARNING → INFO) & newest on top · First-in at the bottom.',
        );
  })();

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void syncDevicePushState();
          void loadInbox();
        }}
        title={t('Pusat Notifikasi & Push Alert', 'Notification Center & Push Alerts')}
        aria-label="Open notifications"
        className={`relative inline-flex items-center justify-center rounded-ctrl border transition ${
          compact ? 'h-8 w-8 shrink-0' : 'h-8 w-8'
        } ${
          unreadBadgeCount > 0
            ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
            : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
        }`}
      >
        {unreadBadgeCount > 0 ? (
          <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {unreadBadgeCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--mc-critical)] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
            {unreadBadgeCount > 99 ? '99+' : unreadBadgeCount}
          </span>
        )}
      </button>

      {/* Proactive Native Notification Permission Pop-Up (Desktop Web / PWA / Capacitor Android APK) */}
      {mounted &&
        showPermissionPrompt &&
        !open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="false"
            aria-label={t('Izin Pop-Up Notifikasi', 'Notification Pop-Up Permission')}
            className={`frosted-dialog mc-toast-in fixed z-[85] rounded-card border-2 border-mc-accent/50 p-4 shadow-2xl ${
              isMobileLayout
                ? 'mobile-safe-offset inset-x-3 mx-auto max-w-md'
                : 'bottom-5 right-5 w-[420px]'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-card border border-status-info-border bg-status-info-bg text-status-info">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 rounded-ctrl border border-mc-border-strong bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-mc-text">
                    {isApk || runtime === 'pwa' ? (
                      <Smartphone className="h-3 w-3 text-mc-accent" aria-hidden="true" />
                    ) : (
                      <Monitor className="h-3 w-3 text-mc-accent" aria-hidden="true" />
                    )}
                    <span>{runtimeLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissPermissionPrompt(false)}
                    aria-label={t('Tutup permintaan izin', 'Close permission prompt')}
                    className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h3 className="text-sm font-bold leading-snug text-mc-text">
                  {isIosSafari
                    ? t(
                        'Pasang PWA iOS untuk Pop-Up Notifikasi',
                        'Install iOS PWA for Pop-Up Notifications',
                      )
                    : t(
                        'Izinkan Pop-Up Notifikasi Real-Time?',
                        'Allow Real-Time Pop-Up Notifications?',
                      )}
                </h3>

                <p className="text-xs leading-relaxed text-mc-text-secondary">
                  {isIosSafari
                    ? t(
                        'Safari iOS memerlukan mode PWA: ketuk ikon Share → Add to Home Screen, lalu buka MineColabs dari layar utama untuk mengaktifkan pop-up alert.',
                        'iOS Safari requires PWA mode: tap Share → Add to Home Screen, then launch MineColabs from your Home Screen to enable pop-up alerts.',
                      )
                    : isApk
                      ? t(
                          'Berikan izin notifikasi Android agar Work Order CRITICAL, P2H Safety Interlock, dan alert SLA langsung muncul sebagai pop-up perangkat.',
                          'Grant Android notification permission so CRITICAL Work Orders, P2H Safety Interlock, and SLA alerts pop up immediately on your device.',
                        )
                      : t(
                          'Aktifkan izin pop-up notifikasi browser/PWA agar alert CRITICAL, P2H, dan kedaluwarsa sertifikat langsung terlihat meski Anda di tab lain.',
                          'Enable native browser/PWA notification pop-ups so CRITICAL, P2H, and expiry alerts appear immediately even while working in other tabs.',
                        )}
                </p>

                {!isIosSafari && (
                  <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/60 px-2.5 py-2 text-[11.5px] font-semibold text-mc-text">
                    <input
                      type="checkbox"
                      checked={promptIncludeSound}
                      onChange={(e) => setPromptIncludeSound(e.target.checked)}
                      className="h-4 w-4 accent-[var(--mc-accent)]"
                    />
                    <Volume2 className="h-3.5 w-3.5 shrink-0 text-mc-accent" aria-hidden="true" />
                    <span>
                      {t(
                        'Aktifkan juga Suara Alarm Operasional (CRITICAL / WARNING)',
                        'Also enable Operational Alert Sound (CRITICAL / WARNING)',
                      )}
                    </span>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  {!isIosSafari && (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={busyPush}
                      onClick={() => void handleEnableDevicePush(promptIncludeSound)}
                      className={isMobileLayout ? 'min-h-[40px] flex-1' : ''}
                    >
                      {busyPush ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <BellRing className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {promptIncludeSound
                          ? t('Izinkan Pop-Up & Suara', 'Allow Pop-Ups & Sound')
                          : t('Izinkan Pop-Up', 'Allow Pop-Ups')}
                      </span>
                    </Button>
                  )}

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => dismissPermissionPrompt(false)}
                    className={isMobileLayout ? 'min-h-[40px]' : ''}
                  >
                    <span>{isIosSafari ? t('Mengerti', 'Got It') : t('Nanti Saja', 'Later')}</span>
                  </Button>

                  <button
                    type="button"
                    onClick={() => dismissPermissionPrompt(true)}
                    className="ml-auto text-[11px] font-medium text-mc-text-secondary underline-offset-2 hover:text-mc-text hover:underline"
                  >
                    {t('Jangan tanya lagi', "Don't ask again")}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Wide Desktop Monitoring Console / Tall Spacious Mobile Sheet */}
      <GlassModal
        open={open}
        onClose={() => setOpen(false)}
        maxWidthClass="max-w-6xl"
        dialogClassName={
          isMobileLayout
            ? 'h-[95dvh] max-h-[95dvh]'
            : 'h-[min(88vh,860px)]'
        }
        bodyClassName={
          isMobileLayout
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden px-3 py-2.5'
            : 'flex min-h-0 flex-1 flex-col overflow-hidden px-4 py-3.5 sm:px-6 sm:py-4'
        }
        title="Notification Center"
        subtitle={
          isMobileLayout
            ? undefined
            : t(
                'Monitoring real-time Work Order CRITICAL, P2H Safety Interlock, SLA & kedaluwarsa sertifikat/sarana (H-60/H-30/H-7).',
                'Real-time monitoring for CRITICAL Work Orders, P2H Safety Interlock, SLA, and H-60/H-30/H-7 expiries.',
              )
        }
      >
        <div className={`flex min-h-0 flex-1 flex-col ${isMobileLayout ? 'gap-2' : 'gap-3'}`}>
          {/* MOBILE COMPACT HEADER: Maximizes vertical scroll area (>65% viewport) & removes Test Pop-Up */}
          {isMobileLayout ? (
            <div className="shrink-0 space-y-2 border-b border-mc-border-strong pb-2">
              {/* Slim Row 1: Push Status (no Test button) + Sound Mode Cycle + Scan + Mark All Read */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  {isDevicePushConnected ? (
                    <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-1 font-mono text-[10px] font-bold text-status-success">
                      <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {isApk ? 'FCM Aktif' : 'Push Aktif'}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyPush}
                      onClick={() => void handleEnableDevicePush()}
                      className="tactile-btn-primary inline-flex min-h-[32px] items-center gap-1 rounded-ctrl px-2.5 text-[11px] font-bold"
                    >
                      {busyPush ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <BellRing className="h-3 w-3" />
                      )}
                      <span>{t('Izinkan Push', 'Enable Push')}</span>
                    </button>
                  )}

                  {/* 1-Tap Sound Notifier Toggle (ALL -> CRITICAL/WARN -> MUTE) */}
                  <button
                    type="button"
                    onClick={handleCycleMobileSoundMode}
                    title={t('Ubah mode suara notifikasi', 'Cycle notification sound mode')}
                    aria-label="Toggle notification sound mode"
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-ctrl border px-2 font-mono text-[10px] font-bold transition ${
                      soundMode === 'MUTE'
                        ? 'border-mc-border-strong bg-mc-secondary text-mc-text-secondary'
                        : soundMode === 'CRITICAL_WARNING'
                          ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                          : 'border-status-info-border bg-status-info-bg text-status-info'
                    }`}
                  >
                    {soundMode === 'MUTE' ? (
                      <VolumeX className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : soundMode === 'CRITICAL_WARNING' ? (
                      <Volume1 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {soundMode === 'MUTE'
                        ? t('Senyap', 'Mute')
                        : soundMode === 'CRITICAL_WARNING'
                          ? t('Kritis', 'Crit')
                          : t('Suara', 'Sound')}
                    </span>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {canScanAlerts && (
                    <button
                      type="button"
                      disabled={scanning || !isOnline}
                      onClick={() => void handleScanAlerts()}
                      title={t('Scan SLA & Expiry', 'Scan Alerts')}
                      aria-label="Scan SLA and expiry alerts"
                      className="tactile-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-ctrl text-mc-text"
                    >
                      {scanning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Radar className="h-3.5 w-3.5 text-mc-accent" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMobileSearchOpen((prev) => !prev)}
                    title={t('Cari notifikasi', 'Search notifications')}
                    aria-label="Search notifications"
                    aria-pressed={mobileSearchOpen || Boolean(searchQuery)}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-ctrl border transition ${
                      mobileSearchOpen || searchQuery
                        ? 'border-mc-accent bg-mc-accent-soft text-mc-accent'
                        : 'tactile-btn-secondary text-mc-text-secondary'
                    }`}
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>

                  {unreadItemsCount > 0 && activeTab !== 'read' && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      title={t('Tandai Semua Dibaca', 'Mark All Read')}
                      aria-label="Mark all read"
                      className="tactile-btn-secondary inline-flex h-8 items-center gap-1 rounded-ctrl px-2 text-[10.5px] font-bold text-mc-accent"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      <span>{t('Baca', 'Read')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Slim Row 2: Full-width 3 Tabs (ALL | UNREAD | READ) */}
              <div
                role="tablist"
                aria-label="Notification filter tabs"
                className="grid grid-cols-3 gap-1 rounded-card border border-mc-border-strong bg-mc-secondary/80 p-1"
              >
                {(
                  [
                    {
                      key: 'all' as const,
                      label: 'ALL',
                      count: allItems.length,
                      highlightUnread: false,
                    },
                    {
                      key: 'unread' as const,
                      label: 'UNREAD',
                      count: unreadItemsCount,
                      highlightUnread: unreadItemsCount > 0,
                    },
                    {
                      key: 'read' as const,
                      label: 'READ',
                      count: readItemsCount,
                      highlightUnread: false,
                    },
                  ]
                ).map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        void triggerHaptic('light');
                        setActiveTab(tab.key);
                      }}
                      className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-ctrl px-2 text-[11px] font-bold tracking-wide transition ${
                        active
                          ? 'tactile-btn-primary shadow-sm'
                          : 'text-mc-text hover:bg-mc-surface/80'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : tab.highlightUnread
                              ? 'bg-[var(--mc-critical)] text-white'
                              : 'border border-mc-border-strong bg-mc-surface text-mc-text'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Slim Row 3: Sort Pills + Compact Severity Quick Filters */}
              <div className="flex items-center justify-between gap-1.5">
                <div
                  role="group"
                  aria-label={t('Urutkan notifikasi', 'Sort notifications')}
                  className="inline-flex items-center gap-0.5 rounded-ctrl border border-mc-border-strong bg-mc-surface p-0.5"
                >
                  {sortOptions.map((opt) => {
                    const SortIcon = opt.icon;
                    const selected = activeSort === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          void triggerHaptic('light');
                          setSortByTab((prev) => ({ ...prev, [activeTab]: opt.key }));
                        }}
                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-ctrl px-2 text-[10.5px] font-bold transition ${
                          selected
                            ? 'border border-mc-accent bg-mc-accent-soft text-mc-accent'
                            : 'border border-transparent text-mc-text-secondary'
                        }`}
                      >
                        <SortIcon className="h-3 w-3" aria-hidden="true" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Compact Severity Pills (C / W / I) */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSeverityFilter((prev) =>
                        prev === NotificationSeverity.CRITICAL
                          ? 'ALL'
                          : NotificationSeverity.CRITICAL,
                      )
                    }
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-ctrl border px-1.5 font-mono text-[10px] font-bold ${
                      severityFilter === NotificationSeverity.CRITICAL
                        ? 'border-[var(--mc-critical)] bg-[var(--mc-critical)] text-white'
                        : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                    }`}
                    title="Filter CRITICAL"
                  >
                    <AlertOctagon className="h-3 w-3" />
                    <span className="tabular-nums">{unreadSeverityStats.critical}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSeverityFilter((prev) =>
                        prev === NotificationSeverity.WARNING
                          ? 'ALL'
                          : NotificationSeverity.WARNING,
                      )
                    }
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-ctrl border px-1.5 font-mono text-[10px] font-bold ${
                      severityFilter === NotificationSeverity.WARNING
                        ? 'border-[var(--mc-warning)] bg-[var(--mc-warning)] text-white'
                        : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                    }`}
                    title="Filter WARNING"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    <span className="tabular-nums">{unreadSeverityStats.warning}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSeverityFilter((prev) =>
                        prev === NotificationSeverity.INFO ? 'ALL' : NotificationSeverity.INFO,
                      )
                    }
                    className={`inline-flex min-h-[28px] items-center gap-1 rounded-ctrl border px-1.5 font-mono text-[10px] font-bold ${
                      severityFilter === NotificationSeverity.INFO
                        ? 'border-[var(--mc-info)] bg-[var(--mc-info)] text-white'
                        : 'border-status-info-border bg-status-info-bg text-status-info'
                    }`}
                    title="Filter INFO"
                  >
                    <Info className="h-3 w-3" />
                    <span className="tabular-nums">{unreadSeverityStats.info}</span>
                  </button>
                </div>
              </div>

              {/* Optional Collapsible Mobile Search Input */}
              {(mobileSearchOpen || searchQuery) && (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mc-text-secondary"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('Cari alert / unit / WO...', 'Search alert / unit / WO...')}
                    className="tactile-input w-full rounded-ctrl py-1.5 pl-8 pr-3 text-xs"
                  />
                </div>
              )}
            </div>
          ) : (
            <>
              {/* DESKTOP MONITORING HEADER: Row 1 (Push + Sound Control + Unread Severity Strip) */}
              <div className="grid shrink-0 gap-2.5 lg:grid-cols-[1fr_auto]">
                <div className="flex flex-col justify-between gap-2.5 rounded-card border border-mc-border-strong bg-mc-surface p-3 text-xs shadow-sm sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-mc-text sm:text-sm">
                        {isApk || runtime === 'pwa' ? (
                          <Smartphone className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                        ) : (
                          <Monitor className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                        )}
                        <span>
                          {isApk
                            ? t('Push Android Native (Capacitor FCM)', 'Android Native Push (Capacitor FCM)')
                            : runtime === 'pwa'
                              ? t('Push Pop-Up PWA & Device', 'PWA & Device Pop-Up Push')
                              : t('Push Pop-Up Desktop Web & PWA', 'Desktop Web & PWA Pop-Up Push')}
                        </span>
                      </span>

                      {isDevicePushConnected ? (
                        <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-success">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isApk
                              ? t('AKTIF (ANDROID FCM)', 'ACTIVE (ANDROID FCM)')
                              : hasSwPushSubscription
                                ? t('AKTIF (VAPID + OS POP-UP)', 'ACTIVE (VAPID + OS POP-UP)')
                                : t('AKTIF (OS / PWA POP-UP)', 'ACTIVE (OS / PWA POP-UP)')}
                          </span>
                        </span>
                      ) : isPermissionBlocked ? (
                        <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-critical">
                          <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('IZIN DIBLOKIR', 'PERMISSION BLOCKED')}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-warning">
                          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('PERLU IZIN POP-UP', 'PERMISSION NEEDED')}</span>
                        </span>
                      )}
                    </div>

                    <div className="text-[11.5px] leading-snug text-mc-text-secondary">
                      {isPermissionBlocked
                        ? isApk
                          ? t(
                              'Izin diblokir di Android. Buka Pengaturan Aplikasi → MineColabs → Notifikasi → Izinkan.',
                              'Blocked on Android. Open App Settings → MineColabs → Notifications → Allow.',
                            )
                          : t(
                              'Izin diblokir browser. Klik ikon info/gembok di address bar → ubah Notifications menjadi Allow.',
                              'Blocked by browser. Click the site info icon in the address bar → set Notifications to Allow.',
                            )
                        : isDevicePushConnected
                          ? t(
                              `Pop-up notifikasi perangkat aktif (${inbox?.activeSubscriptionsCount ?? 0} langganan background terdaftar).`,
                              `Native device pop-up notifications active (${inbox?.activeSubscriptionsCount ?? 0} background subscription(s)).`,
                            )
                          : t(
                              'Klik Izinkan Pop-Up untuk meminta izin notifikasi native di Desktop Web, PWA, maupun APK Android.',
                              'Click Allow Pop-Ups to request native notification permission on Desktop Web, PWA, or Android APK.',
                            )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!isDevicePushConnected ||
                    (!isApk && inbox?.vapidPublicKey && !hasSwPushSubscription) ? (
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busyPush}
                        onClick={() => void handleEnableDevicePush()}
                      >
                        {busyPush ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <BellRing className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isDevicePushConnected
                            ? t('Sinkron VAPID', 'Sync VAPID')
                            : t('Izinkan Pop-Up', 'Allow Pop-Ups')}
                        </span>
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={testingPush}
                        onClick={() => void handleTestNativeNotification()}
                      >
                        {testingPush ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5 text-mc-accent" />
                        )}
                        <span>{t('Test Pop-Up', 'Test Pop-Up')}</span>
                      </Button>
                    )}

                    {/* Sound Notifier Selector (ALL / CRITICAL+WARNING / MUTE) + Test Sound */}
                    <div
                      role="group"
                      aria-label={t('Pengaturan suara alarm notifikasi', 'Notification sound settings')}
                      className="inline-flex items-center gap-0.5 rounded-ctrl border border-mc-border-strong bg-mc-secondary/60 p-0.5"
                    >
                      {(
                        [
                          { key: 'ALL' as const, label: t('Semua', 'All'), icon: Volume2 },
                          { key: 'CRITICAL_WARNING' as const, label: t('Kritis', 'Crit'), icon: Volume1 },
                          { key: 'MUTE' as const, label: t('Senyap', 'Mute'), icon: VolumeX },
                        ]
                      ).map((opt) => {
                        const SIcon = opt.icon;
                        const active = soundMode === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={active}
                            onClick={() => void handleChangeSoundMode(opt.key)}
                            className={`inline-flex h-7 items-center gap-1 rounded-ctrl px-2 text-[11px] font-bold transition ${
                              active
                                ? 'bg-mc-accent text-white shadow-sm'
                                : 'text-mc-text-secondary hover:bg-mc-surface hover:text-mc-text'
                            }`}
                          >
                            <SIcon className="h-3 w-3" aria-hidden="true" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={testingSound}
                      onClick={() => void handleTestSoundTone()}
                      title={t('Uji bunyi alarm operasional', 'Test operational alert tone')}
                    >
                      {testingSound ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-mc-accent" />
                      )}
                      <span>{t('Test Suara', 'Test Sound')}</span>
                    </Button>

                    {canScanAlerts && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={scanning || !isOnline}
                        onClick={() => void handleScanAlerts()}
                      >
                        {scanning ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Radar className="h-3.5 w-3.5" />
                        )}
                        <span>{t('Scan SLA & Expiry', 'Scan Alerts')}</span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Unread Priority Monitor Pills (Clickable Quick Filter) */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-card border border-mc-border-strong bg-mc-surface p-2.5 shadow-sm lg:flex-nowrap">
                  <button
                    type="button"
                    onClick={() =>
                      setSeverityFilter((prev) =>
                        prev === NotificationSeverity.CRITICAL ? 'ALL' : NotificationSeverity.CRITICAL,
                      )
                    }
                    title={t('Filter CRITICAL', 'Filter CRITICAL')}
                    className={`flex flex-1 items-center justify-between gap-2 rounded-ctrl border px-2.5 py-1.5 font-mono text-[11px] font-bold transition lg:flex-initial ${
                      severityFilter === NotificationSeverity.CRITICAL
                        ? 'border-[var(--mc-critical)] bg-[var(--mc-critical)] text-white shadow-sm'
                        : 'border-status-critical-border bg-status-critical-bg text-status-critical hover:brightness-95'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>CRITICAL</span>
                    </span>
                    <span className="rounded-full bg-black/10 px-1.5 py-0.2 tabular-nums">
                      {unreadSeverityStats.critical}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSeverityFilter((prev) =>
                        prev === NotificationSeverity.WARNING ? 'ALL' : NotificationSeverity.WARNING,
                      )
                    }
                    title={t('Filter WARNING', 'Filter WARNING')}
                    className={`flex flex-1 items-center justify-between gap-2 rounded-ctrl border px-2.5 py-1.5 font-mono text-[11px] font-bold transition lg:flex-initial ${
                      severityFilter === NotificationSeverity.WARNING
                        ? 'border-[var(--mc-warning)] bg-[var(--mc-warning)] text-white shadow-sm'
                        : 'border-status-warning-border bg-status-warning-bg text-status-warning hover:brightness-95'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WARNING</span>
                    </span>
                    <span className="rounded-full bg-black/10 px-1.5 py-0.2 tabular-nums">
                      {unreadSeverityStats.warning}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setSeverityFilter((prev) =>
                        prev === NotificationSeverity.INFO ? 'ALL' : NotificationSeverity.INFO,
                      )
                    }
                    title={t('Filter INFO', 'Filter INFO')}
                    className={`flex flex-1 items-center justify-between gap-2 rounded-ctrl border px-2.5 py-1.5 font-mono text-[11px] font-bold transition lg:flex-initial ${
                      severityFilter === NotificationSeverity.INFO
                        ? 'border-[var(--mc-info)] bg-[var(--mc-info)] text-white shadow-sm'
                        : 'border-status-info-border bg-status-info-bg text-status-info hover:brightness-95'
                    }`}
                  >
                    <span className="flex items-center gap-1">
                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>INFO</span>
                    </span>
                    <span className="rounded-full bg-black/10 px-1.5 py-0.2 tabular-nums">
                      {unreadSeverityStats.info}
                    </span>
                  </button>
                </div>
              </div>

              {/* Row 2: 3 Tabs (ALL | UNREAD | READ) + Per-Tab Sort (Priority | Date | Day) + Search + Mark All Read */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-mc-border-strong pb-3">
                {/* 3 Tabs */}
                <div
                  role="tablist"
                  aria-label="Notification filter tabs"
                  className="inline-flex flex-wrap items-center gap-1 rounded-card border border-mc-border-strong bg-mc-secondary/80 p-1"
                >
                  {(
                    [
                      {
                        key: 'all' as const,
                        label: 'ALL',
                        count: allItems.length,
                        highlightUnread: false,
                      },
                      {
                        key: 'unread' as const,
                        label: 'UNREAD',
                        count: unreadItemsCount,
                        highlightUnread: unreadItemsCount > 0,
                      },
                      {
                        key: 'read' as const,
                        label: 'READ',
                        count: readItemsCount,
                        highlightUnread: false,
                      },
                    ]
                  ).map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          void triggerHaptic('light');
                          setActiveTab(tab.key);
                        }}
                        className={`inline-flex items-center gap-2 rounded-ctrl px-3.5 py-1.5 text-xs font-bold tracking-wide transition ${
                          active
                            ? 'tactile-btn-primary shadow-sm'
                            : 'text-mc-text hover:bg-mc-surface/80'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                            active
                              ? 'bg-white/20 text-white'
                              : tab.highlightUnread
                                ? 'bg-[var(--mc-critical)] text-white'
                                : 'border border-mc-border-strong bg-mc-surface text-mc-text'
                          }`}
                        >
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Per-Tab Sort Controls: Priority | Date | Day */}
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label={t('Urutkan notifikasi', 'Sort notifications')}
                    className="inline-flex items-center gap-1 rounded-card border border-mc-border-strong bg-mc-surface p-1"
                  >
                    <span className="hidden items-center gap-1 px-2 text-[11px] font-bold text-mc-text-secondary sm:inline-flex">
                      <ArrowDownUp className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                      <span>{t('Sort:', 'Sort:')}</span>
                    </span>
                    {sortOptions.map((opt) => {
                      const SortIcon = opt.icon;
                      const selected = activeSort === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            void triggerHaptic('light');
                            setSortByTab((prev) => ({ ...prev, [activeTab]: opt.key }));
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-ctrl px-2.5 py-1 text-[11.5px] font-bold transition ${
                            selected
                              ? 'border border-mc-accent bg-mc-accent-soft text-mc-accent shadow-sm'
                              : 'border border-transparent text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text'
                          }`}
                        >
                          <SortIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Search for Desktop Monitoring */}
                  <div className="relative min-w-[180px] flex-1 sm:w-52 sm:flex-initial">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mc-text-secondary"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('Cari alert / unit / WO...', 'Search alert / unit / WO...')}
                      className="tactile-input w-full rounded-ctrl py-1.5 pl-8 pr-3 text-xs"
                    />
                  </div>

                  {unreadItemsCount > 0 && activeTab !== 'read' && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="tactile-btn-secondary inline-flex min-h-[34px] items-center gap-1.5 rounded-ctrl px-3 text-xs font-bold text-mc-accent"
                    >
                      <CheckCheck className="h-4 w-4" />
                      <span>{t('Tandai Semua Dibaca', 'Mark All Read')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Row 3: Active Queue Order Legend + Active Filter Chip */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/70 px-3 py-1.5 text-[11px] font-medium text-mc-text">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-ctrl bg-mc-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-mc-accent">
                    {activeTab.toUpperCase()} · {activeSort.toUpperCase()}
                  </span>
                  <span className="text-mc-text-secondary">{sortOrderCaption}</span>
                  {severityFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSeverityFilter('ALL')}
                      className="inline-flex items-center gap-1 rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-0.5 font-mono text-[10px] font-bold text-mc-text hover:border-mc-accent"
                    >
                      <span>Filter: {severityFilter}</span>
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <span className="font-mono text-[10.5px] font-bold text-mc-text tabular-nums">
                  {visibleItems.length} {t('notifikasi', 'notifications')}
                </span>
              </div>
            </>
          )}

          {/* Row 4: Full-Height Spacious Scrollable Notification Queue */}
          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {visibleItems.length === 0 ? (
              <div className="rounded-card border-2 border-dashed border-mc-border-strong bg-mc-surface py-14 text-center text-xs font-medium text-mc-text-secondary">
                {activeTab === 'unread'
                  ? t(
                      'Semua alert sudah ditinjau — tidak ada notifikasi UNREAD.',
                      'All caught up — no UNREAD notifications.',
                    )
                  : activeTab === 'read'
                    ? t(
                        'Belum ada notifikasi di tab READ.',
                        'No notifications in READ history yet.',
                      )
                    : t('Tidak ada notifikasi yang cocok.', 'No matching notifications found.')}
              </div>
            ) : (
              visibleItems.map((item, idx) => {
                const prevItem = idx > 0 ? visibleItems[idx - 1] : null;
                const isCrit = item.severity === NotificationSeverity.CRITICAL;
                const isWarn = item.severity === NotificationSeverity.WARNING;
                const Icon = isCrit ? AlertOctagon : isWarn ? AlertTriangle : Info;

                const dt = formatNotificationMeta(item.createdAt, locale);
                const readDt = item.readAt
                  ? formatNotificationMeta(item.readAt, locale)
                  : null;
                const groupSourceDt =
                  (activeTab === 'read' || item.isRead) && readDt ? readDt : dt;
                const prevGroupSourceIso =
                  prevItem && (activeTab === 'read' || prevItem.isRead)
                    ? (prevItem.readAt ?? prevItem.createdAt)
                    : prevItem?.createdAt;
                const prevDayKey = prevGroupSourceIso
                  ? getLocalDayKey(prevGroupSourceIso)
                  : null;

                // Show visual divider in ALL tab separating Unread (top) from Read (auto-moved to bottom)
                const showUnreadHeaderInAll =
                  activeTab === 'all' && idx === 0 && !item.isRead && visibleReadCount > 0;
                const showReadDividerInAll =
                  activeTab === 'all' &&
                  item.isRead &&
                  (idx === 0 || (prevItem && !prevItem.isRead));

                // Show Day group divider when Sort = Day
                const showDayGroupHeader =
                  activeSort === 'day' &&
                  (idx === 0 ||
                    showReadDividerInAll ||
                    prevDayKey !== groupSourceDt.dayKey);

                const leftStripe = isCrit
                  ? 'border-l-[5px] border-l-[var(--mc-critical)]'
                  : isWarn
                    ? 'border-l-[5px] border-l-[var(--mc-warning)]'
                    : 'border-l-[5px] border-l-[var(--mc-info)]';

                const iconTone = isCrit
                  ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                  : isWarn
                    ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                    : 'border-status-info-border bg-status-info-bg text-status-info';

                const severityBadgeClass = isCrit
                  ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                  : isWarn
                    ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                    : 'border-status-info-border bg-status-info-bg text-status-info';

                const unreadCardSurface = isCrit
                  ? 'border-status-critical-border bg-mc-surface shadow-sm ring-1 ring-[var(--mc-critical)]/25 hover:border-[var(--mc-critical)]'
                  : isWarn
                    ? 'border-status-warning-border bg-mc-surface shadow-sm ring-1 ring-[var(--mc-warning)]/25 hover:border-[var(--mc-warning)]'
                    : 'border-status-info-border bg-mc-surface shadow-sm ring-1 ring-[var(--mc-info)]/20 hover:border-mc-accent';

                const timeHighlightClass =
                  !item.isRead && (dt.isFresh || isCrit)
                    ? isCrit
                      ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                      : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                    : 'border-mc-border-strong bg-mc-surface text-mc-text';

                return (
                  <div key={item.id} className="space-y-2">
                    {showUnreadHeaderInAll && (
                      <div className="flex items-center gap-2 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-mc-accent">
                        <span className="h-2 w-2 rounded-full bg-[var(--mc-critical)]" />
                        <span>
                          {t(
                            `Belum Dibaca / Outstanding (${visibleUnreadCount})`,
                            `Unread / Outstanding (${visibleUnreadCount})`,
                          )}
                        </span>
                        <span className="h-px flex-1 bg-mc-border-strong" />
                      </div>
                    )}

                    {showReadDividerInAll && (
                      <div className="flex items-center gap-2 pt-2 text-[11px] font-bold uppercase tracking-wider text-mc-text-secondary">
                        <CheckCheck className="h-3.5 w-3.5 text-status-success" />
                        <span>
                          {t(
                            `Sudah Dibaca / Read (${visibleReadCount}) — Otomatis di Bawah`,
                            `Read History (${visibleReadCount}) — Auto-Moved Below`,
                          )}
                        </span>
                        <span className="h-px flex-1 bg-mc-border-strong" />
                      </div>
                    )}

                    {showDayGroupHeader && (
                      <div className="flex items-center gap-2 pt-1">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-ctrl border px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${getDayRecencyPillClass(
                            groupSourceDt.dayRecency,
                          )}`}
                        >
                          <CalendarDays className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {groupSourceDt.dayBadge} · {groupSourceDt.dateLabel}
                          </span>
                        </span>
                        <span className="h-px flex-1 bg-mc-border" />
                      </div>
                    )}

                    <div
                      className={`group rounded-card border transition ${leftStripe} ${
                        item.isRead
                          ? 'border-mc-border-strong bg-mc-secondary/45 opacity-90 hover:bg-mc-surface hover:opacity-100'
                          : unreadCardSurface
                      }`}
                    >
                      <div className="flex flex-col gap-3 p-3.5 lg:flex-row lg:items-start lg:gap-4">
                        {/* Left Column: Severity Icon + Queue Index */}
                        <div className="flex items-center justify-between gap-2 lg:flex-col lg:items-center lg:pt-0.5">
                          <div
                            className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-card border ${iconTone}`}
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                            {!item.isRead && isCrit && (
                              <span
                                aria-hidden="true"
                                className="absolute -right-1 -top-1 flex h-2.5 w-2.5"
                              >
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--mc-critical)] opacity-75" />
                                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--mc-critical)]" />
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] font-bold text-mc-text-secondary tabular-nums">
                            #{idx + 1}
                          </span>
                        </div>

                        {/* Middle Column: Badges, Clear Title & Full Operational Body */}
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {/* Priority Badge (Color-Matched) */}
                            <span
                              className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide ${severityBadgeClass}`}
                            >
                              {isCrit && <Flame className="h-3 w-3" aria-hidden="true" />}
                              <span>{item.severity}</span>
                            </span>

                            {/* Operational Category Badge */}
                            <span className="rounded-ctrl border border-mc-border-strong bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-mc-text">
                              {item.category}
                            </span>

                            {item.entityType && (
                              <span className="rounded-ctrl border border-mc-border bg-mc-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-mc-text-secondary">
                                {item.entityType}
                              </span>
                            )}

                            {/* Read / Unread State */}
                            {!item.isRead ? (
                              <span className="inline-flex items-center gap-1 rounded-ctrl bg-mc-accent px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                UNREAD
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-success">
                                <Check className="h-3 w-3" />
                                READ
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleOpenNotification(item)}
                            className="block w-full text-left focus:outline-none"
                          >
                            <div className="text-sm font-bold leading-snug text-mc-text group-hover:text-mc-accent sm:text-[15px]">
                              {item.title}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary sm:text-[13px]">
                              {item.body}
                            </p>
                          </button>

                          {item.isRead && readDt && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 font-mono text-[10.5px] text-mc-text-secondary tabular-nums">
                              <Check className="h-3 w-3 text-status-success" />
                              <span>
                                {t('Dibaca:', 'Read:')} {readDt.dayName}, {readDt.dateLabel} ·{' '}
                                {readDt.timeLabel}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Right Column: Color-Highlighted Day, Date & Time Strip + Actions */}
                        <div className="flex shrink-0 flex-col justify-between gap-2.5 border-t border-mc-border pt-2.5 lg:w-[270px] lg:items-end lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums lg:justify-end">
                            {/* Highlighted DAY Badge */}
                            <span
                              className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 font-bold ${getDayRecencyPillClass(
                                dt.dayRecency,
                              )}`}
                            >
                              <CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{dt.dayBadge}</span>
                            </span>

                            {/* Highlighted DATE Badge */}
                            <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-info-border bg-status-info-bg px-2 py-0.5 font-bold text-status-info">
                              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{dt.dateLabel}</span>
                            </span>

                            {/* Highlighted TIME + Relative Badge */}
                            <span
                              className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 font-bold ${timeHighlightClass}`}
                            >
                              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{dt.timeLabel}</span>
                              {dt.relative && (
                                <span className="opacity-80">({dt.relative})</span>
                              )}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={() => void markItemReadOnly(item)}
                                className={`tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1.5 text-[11.5px] font-bold text-mc-text ${
                                  isMobileLayout ? 'min-h-[38px] flex-1 justify-center' : ''
                                }`}
                              >
                                <Check className="h-3.5 w-3.5 text-status-success" />
                                <span>{t('Tandai Dibaca', 'Mark Read')}</span>
                              </button>
                            )}
                            {item.actionUrl && (
                              <button
                                type="button"
                                onClick={() => void handleOpenNotification(item)}
                                className={`tactile-btn-primary inline-flex items-center gap-1 rounded-ctrl px-3 py-1.5 text-[11.5px] font-bold ${
                                  isMobileLayout ? 'min-h-[38px] flex-1 justify-center' : ''
                                }`}
                              >
                                <span>{t('Buka Detail', 'Open Detail')}</span>
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </GlassModal>
    </>
  );
}
