'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  Info,
  Loader2,
  Radar,
} from 'lucide-react';
import {
  NotificationInboxDto,
  NotificationSeverity,
  PushChannel,
  RoleCode,
  SOCKET_EVENTS,
  UserNotificationDto,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { GlassModal } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { registerNativeFcmPush } from '@/lib/capacitor-bridge';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { createRealtimeSocket } from '@/lib/socket';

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

export function NotificationBell({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { toast, isOnline } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [inbox, setInbox] = useState<NotificationInboxDto | null>(null);
  const [busyPush, setBusyPush] = useState(false);
  const [scanning, setScanning] = useState(false);

  const canScanAlerts =
    user?.role === RoleCode.SUPER_ADMIN ||
    user?.role === RoleCode.ADMIN ||
    user?.role === RoleCode.SUPERVISOR ||
    user?.role === RoleCode.FOREMAN;

  const loadInbox = useCallback(async () => {
    if (!user || !isOnline) return;
    try {
      const data = await apiFetch<NotificationInboxDto>('/notifications?limit=40');
      setInbox(data);
    } catch {
      // ignore offline/transient fetch errors
    }
  }, [user, isOnline]);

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
          items: [notif, ...prev.items].slice(0, 50),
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
    };

    socket.on(SOCKET_EVENTS.NOTIFICATION_CREATED, handleIncoming);
    return () => {
      socket.disconnect();
    };
  }, [user, loadInbox, toast]);

  const handleMarkRead = async (item: UserNotificationDto) => {
    if (!item.isRead) {
      await apiFetch(`/notifications/${item.id}/read`, { method: 'PATCH' }).catch(
        () => undefined,
      );
      setInbox((prev) =>
        prev
          ? {
              ...prev,
              unreadCount: Math.max(0, prev.unreadCount - 1),
              items: prev.items.map((x) =>
                x.id === item.id ? { ...x, isRead: true } : x,
              ),
            }
          : prev,
      );
    }
    if (item.actionUrl) {
      setOpen(false);
      router.push(item.actionUrl);
    }
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    setInbox((prev) =>
      prev
        ? {
            ...prev,
            unreadCount: 0,
            items: prev.items.map((x) => ({ ...x, isRead: true })),
          }
        : prev,
    );
  };

  const handleEnableWebPush = async () => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      toast({
        tone: 'warning',
        title: t('Browser Tidak Mendukung Web Push', 'Web Push Not Supported'),
        description: t(
          'Gunakan Chrome, Edge, Firefox, atau install PWA di ponsel.',
          'Use Chrome, Edge, Firefox, or installed PWA on mobile.',
        ),
      });
      return;
    }

    if (!inbox?.vapidPublicKey) {
      toast({
        tone: 'warning',
        title: t('VAPID Key Belum Dikonfigurasi', 'VAPID Key Not Configured'),
        description: t(
          'Set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY di .env server untuk mengaktifkan Web Push background.',
          'Set VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY in server .env to enable background Web Push.',
        ),
      });
      return;
    }

    setBusyPush(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        toast({
          tone: 'warning',
          title: t('Izin Notifikasi Ditolak', 'Notification Permission Denied'),
        });
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(inbox.vapidPublicKey),
      });
      const json = sub.toJSON();
      await apiFetch('/notifications/subscriptions', {
        method: 'POST',
        body: JSON.stringify({
          channel: PushChannel.WEB_PUSH,
          endpoint: json.endpoint,
          p256dh: json.keys?.p256dh,
          auth: json.keys?.auth,
          userAgent: navigator.userAgent,
        }),
      });
      toast({
        tone: 'success',
        title: t('Web Push Diaktifkan', 'Web Push Enabled'),
        description: t(
          'Perangkat ini akan menerima notifikasi CRITICAL, P2H Grounded, dan SLA secara langsung.',
          'This device will now receive CRITICAL, P2H Grounded, and SLA push alerts.',
        ),
      });
      await loadInbox();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Mengaktifkan Web Push', 'Failed to Enable Web Push'),
        description: err instanceof Error ? err.message : 'Subscription error',
      });
    } finally {
      setBusyPush(false);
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

  if (!user) return null;

  const unread = inbox?.unreadCount ?? 0;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void loadInbox();
        }}
        title={t('Pusat Notifikasi & Push Alert', 'Notification Center & Push Alerts')}
        aria-label="Open notifications"
        className={`relative inline-flex items-center justify-center rounded-ctrl border transition ${
          compact ? 'h-8 w-8 shrink-0' : 'h-8 w-8'
        } ${
          unread > 0
            ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
            : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
        }`}
      >
        {unread > 0 ? (
          <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--mc-critical)] px-1 font-mono text-[9px] font-bold text-white tabular-nums">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      <GlassModal
        open={open}
        onClose={() => setOpen(false)}
        title="Notification Center"
        subtitle={t(
          'Alert real-time Work Order CRITICAL, P2H Safety Interlock, SLA & kedaluwarsa sertifikat/sarana (H-60/H-30/H-7).',
          'Real-time alerts for CRITICAL Work Orders, P2H Safety Interlock, SLA, and H-60/H-30/H-7 expiries.',
        )}
      >
        <div className="space-y-4">
          {/* Push Channel & Admin Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-mc-border bg-mc-secondary/40 p-3 text-xs">
            <div className="space-y-0.5">
              <div className="font-semibold text-mc-text">
                {t('Push Browser (VAPID) & FCM', 'Browser Push (VAPID) & FCM')}
              </div>
              <div className="text-[11px] text-mc-text-secondary">
                {inbox?.activeSubscriptionsCount
                  ? t(
                      `${inbox.activeSubscriptionsCount} perangkat terdaftar aktif.`,
                      `${inbox.activeSubscriptionsCount} active device subscription(s).`,
                    )
                  : t(
                      'Aktifkan push agar alert tetap masuk saat aplikasi di background.',
                      'Enable push to receive alerts in the background.',
                    )}
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={busyPush || !isOnline}
                onClick={handleEnableWebPush}
              >
                {busyPush ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BellRing className="h-3.5 w-3.5" />
                )}
                <span>{t('Aktifkan Push', 'Enable Push')}</span>
              </Button>
              {canScanAlerts && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={scanning || !isOnline}
                  onClick={handleScanAlerts}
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

          {/* Inbox Header */}
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-mc-text">
              {t('Kotak Masuk Alert', 'Alert Inbox')} ({unread} {t('belum dibaca', 'unread')})
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 font-semibold text-mc-accent hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>{t('Tandai Semua Dibaca', 'Mark All Read')}</span>
              </button>
            )}
          </div>

          {/* Inbox List */}
          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {!inbox || inbox.items.length === 0 ? (
              <div className="rounded-card border border-dashed border-mc-border py-8 text-center text-xs text-mc-text-secondary">
                {t('Belum ada notifikasi operasional.', 'No operational notifications yet.')}
              </div>
            ) : (
              inbox.items.map((item) => {
                const isCrit = item.severity === NotificationSeverity.CRITICAL;
                const isWarn = item.severity === NotificationSeverity.WARNING;
                const Icon = isCrit ? AlertOctagon : isWarn ? AlertTriangle : Info;
                const iconTone = isCrit
                  ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                  : isWarn
                    ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                    : 'border-status-info-border bg-status-info-bg text-status-info';

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMarkRead(item)}
                    className={`flex w-full items-start gap-3 rounded-card border p-3 text-left text-xs transition ${
                      item.isRead
                        ? 'border-mc-border bg-mc-surface/70 opacity-80 hover:opacity-100'
                        : 'border-mc-accent/50 bg-mc-surface shadow-sm hover:border-mc-accent'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-ctrl border ${iconTone}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-mc-text">{item.title}</span>
                        {!item.isRead && (
                          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--mc-accent)]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-mc-text-secondary">
                        {item.body}
                      </p>
                      <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                        <span>{item.category}</span>
                        <span>·</span>
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </GlassModal>
    </>
  );
}
