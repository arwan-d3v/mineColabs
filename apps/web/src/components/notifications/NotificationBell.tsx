'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  Info,
  Loader2,
  Radar,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  NotificationFilterTab,
  NotificationInboxDto,
  NotificationSeverity,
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
  isNativeCapacitorApp,
  registerNativeFcmPush,
  triggerHaptic,
} from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { createRealtimeSocket } from '@/lib/socket';

const DEVICE_PUSH_OPTIN_KEY = 'mc_device_push_enabled';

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
 * Displays a real OS-level notification via the active PWA Service Worker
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

  // Preferred path: ServiceWorkerRegistration.showNotification (works on Desktop Chrome/Edge/Firefox AND installed Android/iOS PWA)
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

function formatNotificationDateTime(iso: string, locale: 'id' | 'en') {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { dayDate: '—', time: '—', relative: '', isToday: false };
  }

  const localeTag = locale === 'id' ? 'id-ID' : 'en-GB';
  const dayDate = new Intl.DateTimeFormat(localeTag, {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const time = new Intl.DateTimeFormat(localeTag, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);

  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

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

  return { dayDate, time, relative, isToday };
}

export function NotificationBell({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { isMobileLayout, runtime } = useDevice();
  const { toast, isOnline } = useFeedback();
  const { locale, t } = useI18n();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationFilterTab>('all');
  const [inbox, setInbox] = useState<NotificationInboxDto | null>(null);
  const [busyPush, setBusyPush] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | 'unsupported'
  >('default');
  const [hasSwPushSubscription, setHasSwPushSubscription] = useState(false);
  const [devicePushEnabled, setDevicePushEnabled] = useState(false);

  const canScanAlerts =
    user?.role === RoleCode.SUPER_ADMIN ||
    user?.role === RoleCode.ADMIN ||
    user?.role === RoleCode.SUPERVISOR ||
    user?.role === RoleCode.FOREMAN;

  const syncDevicePushState = useCallback(async () => {
    if (typeof window === 'undefined') return;

    if (!('Notification' in window)) {
      setBrowserPermission('unsupported');
      setDevicePushEnabled(false);
      return;
    }

    const perm = Notification.permission;
    setBrowserPermission(perm);

    const optIn = localStorage.getItem(DEVICE_PUSH_OPTIN_KEY);
    // If browser already granted permission, default to enabled unless explicitly disabled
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
      const data = await apiFetch<NotificationInboxDto>('/notifications?limit=80');
      setInbox(data);
    } catch {
      // ignore offline/transient fetch errors
    }
  }, [user, isOnline]);

  useEffect(() => {
    void syncDevicePushState();
  }, [syncDevicePushState]);

  useEffect(() => {
    if (!user) {
      setInbox(null);
      return;
    }
    void loadInbox();

    // Auto-register Android APK FCM device token when running inside Capacitor shell
    void registerNativeFcmPush(async (deviceToken) => {
      await apiFetch('/notifications/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          channel: PushChannel.FCM_ANDROID,
          deviceToken,
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Capacitor-Android',
        }),
      }).catch(() => undefined);
    });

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
          items: [notif, ...prev.items].slice(0, 100),
        };
      });

      toast({
        tone:
          notif.severity === NotificationSeverity.CRITICAL
            ? 'danger'
            : notif.severity === NotificationSeverity.WARNING
              ? 'warning'
              : 'info',
        title: notif.title,
        description: notif.body,
        durationMs: notif.severity === NotificationSeverity.CRITICAL ? 7000 : 4500,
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
  }, [user, loadInbox, toast, router]);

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

  const handleEnableDevicePush = async () => {
    setBusyPush(true);
    try {
      // 1) Capacitor Android Native APK -> register native FCM push directly
      if (isNativeCapacitorApp()) {
        const ok = await registerNativeFcmPush(async (deviceToken) => {
          await apiFetch('/notifications/subscriptions', {
            method: 'POST',
            body: JSON.stringify({
              channel: PushChannel.FCM_ANDROID,
              deviceToken,
              userAgent: navigator.userAgent,
            }),
          });
        });
        if (ok) {
          void triggerHaptic('success');
          toast({
            tone: 'success',
            title: t('Push Android APK Aktif', 'Android APK Push Enabled'),
            description: t(
              'Perangkat Android ini telah terhubung ke sistem alert MineColabs.',
              'This Android device is now linked to MineColabs alerts.',
            ),
          });
          await loadInbox();
        } else {
          toast({
            tone: 'warning',
            title: t('Izin Push Android Belum Diberikan', 'Android Push Permission Needed'),
            description: t(
              'Izinkan notifikasi untuk MineColabs di Pengaturan Aplikasi Android.',
              'Allow notifications for MineColabs in Android App Settings.',
            ),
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
            'Pada iOS, tambahkan MineColabs ke Home Screen (PWA) terlebih dahulu untuk mengaktifkan push.',
            'On iOS, install MineColabs to Home Screen (PWA) first to enable push notifications.',
          ),
        });
        return;
      }

      const perm =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      setBrowserPermission(perm);

      if (perm !== 'granted') {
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
              'Notifikasi desktop/PWA aktif — alert CRITICAL, P2H, dan SLA akan tampil langsung di perangkat ini.',
              'Desktop/PWA notifications active — CRITICAL, P2H, and SLA alerts will pop up natively.',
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
          : t('Notifikasi Desktop / PWA Aktif', 'Desktop / PWA Notifications Connected'),
        description: vapidLinked
          ? t(
              'Perangkat ini terhubung penuh (real-time + background push saat tab tertutup).',
              'This device is fully connected (real-time + background push when closed).',
            )
          : t(
              'Terkoneksi ke notifikasi bawaan browser/PWA. Untuk push saat browser tertutup total, set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY di .env server.',
              'Connected to native browser/PWA notifications. For closed-browser background push, configure VAPID keys in server .env.',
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
      const shown = await showNativeDeviceNotification({
        title: t('Test Alert MineColabs FMS', 'MineColabs FMS Test Alert'),
        body: t(
          'Koneksi notifikasi browser/PWA bawaan perangkat berjalan normal.',
          'Native browser/PWA device notification connection is working properly.',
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
  const visibleItems = useMemo(
    () => sortNotificationsQueue(allItems, activeTab),
    [allItems, activeTab],
  );

  if (!user) return null;

  const unreadBadgeCount = inbox?.unreadCount ?? unreadItemsCount;
  const isDevicePushConnected =
    (browserPermission === 'granted' && devicePushEnabled) ||
    hasSwPushSubscription ||
    (isNativeCapacitorApp() && (inbox?.activeSubscriptionsCount ?? 0) > 0);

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

      <GlassModal
        open={open}
        onClose={() => setOpen(false)}
        maxWidthClass="max-w-4xl"
        title="Notification Center"
        subtitle={t(
          'Alert real-time Work Order CRITICAL, P2H Safety Interlock, SLA & kedaluwarsa sertifikat/sarana (H-60/H-30/H-7).',
          'Real-time alerts for CRITICAL Work Orders, P2H Safety Interlock, SLA, and H-60/H-30/H-7 expiries.',
        )}
      >
        <div className="space-y-4">
          {/* High-Contrast Native Device Push & Scan Control Bar */}
          <div className="flex flex-col justify-between gap-3 rounded-card border-2 border-mc-border-strong bg-mc-surface p-3.5 text-xs shadow-sm sm:flex-row sm:items-center">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-mc-text">
                  {runtime === 'apk'
                    ? t('Push Android Native (FCM)', 'Android Native Push (FCM)')
                    : runtime === 'pwa'
                      ? t('Push PWA & Notifikasi Perangkat', 'PWA & Device Push Notifications')
                      : t(
                          'Push Browser Desktop & PWA Device',
                          'Desktop Browser & PWA Device Push',
                        )}
                </span>

                {isDevicePushConnected ? (
                  <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-success">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {hasSwPushSubscription
                        ? t('TERKONEKSI (VAPID + OS)', 'CONNECTED (VAPID + OS)')
                        : t('TERKONEKSI (OS / PWA)', 'CONNECTED (OS / PWA)')}
                    </span>
                  </span>
                ) : browserPermission === 'denied' ? (
                  <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-critical">
                    <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('DIBLOKIR BROWSER', 'BLOCKED BY BROWSER')}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-warning">
                    <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('BELUM AKTIF', 'NOT CONNECTED')}</span>
                  </span>
                )}
              </div>

              <div className="text-[11.5px] text-mc-text-secondary">
                {browserPermission === 'denied'
                  ? t(
                      'Izin notifikasi diblokir. Klik ikon info/gembok di address bar browser → ubah Notifications ke Allow.',
                      'Notifications are blocked. Click the site info icon in your browser bar and allow Notifications.',
                    )
                  : isDevicePushConnected
                    ? t(
                        `Alert operasional terkoneksi ke tray notifikasi bawaan perangkat (${inbox?.activeSubscriptionsCount ?? 0} langganan background aktif).`,
                        `Operational alerts are linked to native OS notifications (${inbox?.activeSubscriptionsCount ?? 0} background subscription(s)).`,
                      )
                    : t(
                        'Klik Aktifkan Push untuk menghubungkan notifikasi langsung ke browser desktop atau PWA bawaan perangkat Anda.',
                        'Click Enable Push to connect alerts directly to your desktop browser or installed PWA notification tray.',
                      )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isDevicePushConnected || (inbox?.vapidPublicKey && !hasSwPushSubscription) ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busyPush}
                  onClick={handleEnableDevicePush}
                  className={isMobileLayout ? 'min-h-[42px] flex-1' : ''}
                >
                  {busyPush ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isDevicePushConnected
                      ? t('Sinkron VAPID Background', 'Sync VAPID Background')
                      : t('Aktifkan Push', 'Enable Push')}
                  </span>
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={testingPush}
                  onClick={handleTestNativeNotification}
                  className={isMobileLayout ? 'min-h-[42px]' : ''}
                >
                  {testingPush ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5 text-mc-accent" />
                  )}
                  <span>{t('Test Notif Device', 'Test Device Push')}</span>
                </Button>
              )}

              {canScanAlerts && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={scanning || !isOnline}
                  onClick={handleScanAlerts}
                  className={isMobileLayout ? 'min-h-[42px]' : ''}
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

          {/* 3-Tab Filter Bar: All | Unread | Read + Bulk Mark Read */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-mc-border-strong pb-3">
            <div
              role="tablist"
              aria-label="Notification filter tabs"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-card border border-mc-border-strong bg-mc-secondary/80 p-1"
            >
              {(
                [
                  {
                    key: 'all' as const,
                    label: 'All',
                    count: allItems.length,
                    highlightUnread: false,
                  },
                  {
                    key: 'unread' as const,
                    label: 'Unread',
                    count: unreadItemsCount,
                    highlightUnread: unreadItemsCount > 0,
                  },
                  {
                    key: 'read' as const,
                    label: 'Read',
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
                    className={`inline-flex items-center gap-2 rounded-ctrl px-3.5 py-1.5 text-xs font-bold transition ${
                      isMobileLayout ? 'min-h-[38px]' : ''
                    } ${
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

            <div className="flex items-center gap-2">
              {unreadItemsCount > 0 && activeTab !== 'read' && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="tactile-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-ctrl px-3 text-xs font-bold text-mc-accent"
                >
                  <CheckCheck className="h-4 w-4" />
                  <span>{t('Tandai Semua Dibaca', 'Mark All Read')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Queue Ordering Legend for Outstanding Alerts */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/65 px-3 py-1.5 text-[11px] font-medium text-mc-text">
            <span className="flex items-center gap-1.5">
              <span className="font-bold text-mc-accent">
                {activeTab === 'read'
                  ? t('Riwayat Dibaca:', 'Read History:')
                  : t('Urutan Antrean:', 'Queue Order:')}
              </span>
              <span className="text-mc-text-secondary">
                {activeTab === 'read'
                  ? t(
                      'Notifikasi yang sudah dibuka (terbaru dibaca di atas, terlama di bawah).',
                      'Opened notifications (most recently read at top, oldest at bottom).',
                    )
                  : t(
                      'Prioritas tertinggi (CRITICAL → WARNING → INFO) & terbaru di atas · Pertama masuk di paling bawah.',
                      'Highest priority (CRITICAL → WARNING → INFO) & newest on top · First-in at the bottom.',
                    )}
              </span>
            </span>
            <span className="font-mono text-[10.5px] font-bold text-mc-text tabular-nums">
              {visibleItems.length} {t('item', 'items')}
            </span>
          </div>

          {/* Wide, High-Contrast Notification Queue List */}
          <div
            className={`space-y-2.5 overflow-y-auto pr-1 ${
              isMobileLayout ? 'max-h-[56dvh]' : 'max-h-[58vh]'
            }`}
          >
            {visibleItems.length === 0 ? (
              <div className="rounded-card border-2 border-dashed border-mc-border-strong bg-mc-surface py-12 text-center text-xs font-medium text-mc-text-secondary">
                {activeTab === 'unread'
                  ? t(
                      'Tidak ada notifikasi outstanding yang belum dibaca.',
                      'All caught up — no unread outstanding notifications.',
                    )
                  : activeTab === 'read'
                    ? t(
                        'Belum ada notifikasi yang dibuka atau ditandai dibaca.',
                        'No opened or read notifications yet.',
                      )
                    : t('Belum ada notifikasi operasional.', 'No operational notifications yet.')}
              </div>
            ) : (
              visibleItems.map((item, idx) => {
                const isCrit = item.severity === NotificationSeverity.CRITICAL;
                const isWarn = item.severity === NotificationSeverity.WARNING;
                const Icon = isCrit ? AlertOctagon : isWarn ? AlertTriangle : Info;
                const dt = formatNotificationDateTime(item.createdAt, locale);
                const readDt = item.readAt
                  ? formatNotificationDateTime(item.readAt, locale)
                  : null;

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

                return (
                  <div
                    key={item.id}
                    className={`group rounded-card border transition ${leftStripe} ${
                      item.isRead
                        ? 'border-mc-border-strong bg-mc-secondary/45 hover:bg-mc-surface'
                        : 'border-mc-border-strong bg-mc-surface shadow-sm ring-1 ring-mc-accent/20 hover:border-mc-accent'
                    }`}
                  >
                    <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-start sm:gap-3.5">
                      {/* Severity Icon + Queue Number */}
                      <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-center">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-card border ${iconTone}`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <span className="font-mono text-[10px] font-bold text-mc-text-secondary tabular-nums">
                          #{idx + 1}
                        </span>
                      </div>

                      {/* Main Notification Content */}
                      <div className="min-w-0 flex-1 space-y-2">
                        {/* Top Row: Badges + Highlighted Day, Date & Time */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-ctrl border px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide ${severityBadgeClass}`}
                            >
                              {item.severity}
                            </span>
                            <span className="rounded-ctrl border border-mc-border-strong bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-mc-text">
                              {item.category}
                            </span>
                            {!item.isRead ? (
                              <span className="inline-flex items-center gap-1 rounded-ctrl bg-mc-accent px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                UNREAD
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-0.5 font-mono text-[10px] font-semibold text-mc-text-secondary">
                                <Check className="h-3 w-3 text-status-success" />
                                READ
                              </span>
                            )}
                          </div>

                          {/* Highlighted Day, Date & Time Pills */}
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
                            <span
                              className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 font-bold ${
                                dt.isToday
                                  ? 'border-mc-accent/60 bg-mc-accent-soft text-mc-accent'
                                  : 'border-mc-border-strong bg-mc-secondary text-mc-text'
                              }`}
                            >
                              <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>{dt.dayDate}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-0.5 font-bold text-mc-text">
                              <Clock className="h-3 w-3 shrink-0 text-mc-accent" aria-hidden="true" />
                              <span>{dt.time}</span>
                            </span>
                            {dt.relative && (
                              <span className="text-[10.5px] font-semibold text-mc-text-secondary">
                                ({dt.relative})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Title & Description */}
                        <button
                          type="button"
                          onClick={() => void handleOpenNotification(item)}
                          className="block w-full text-left focus:outline-none"
                        >
                          <div className="text-sm font-bold leading-snug text-mc-text group-hover:text-mc-accent">
                            {item.title}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary">
                            {item.body}
                          </p>
                        </button>

                        {/* Footer Action Row */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mc-border pt-2">
                          <div className="text-[11px] text-mc-text-secondary">
                            {item.isRead && readDt ? (
                              <span className="font-mono tabular-nums">
                                {t('Dibaca:', 'Read:')} {readDt.dayDate} · {readDt.time}
                              </span>
                            ) : (
                              <span className="font-medium text-mc-text">
                                {t(
                                  'Menunggu ditinjau oleh operator',
                                  'Pending operator review',
                                )}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={() => void markItemReadOnly(item)}
                                className={`tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text ${
                                  isMobileLayout ? 'min-h-[36px]' : ''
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
                                className={`tactile-btn-primary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 text-[11px] font-bold ${
                                  isMobileLayout ? 'min-h-[36px]' : ''
                                }`}
                              >
                                <span>{t('Buka Detail', 'Open')}</span>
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
