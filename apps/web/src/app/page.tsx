'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ClipboardList,
  Eye,
  KeyRound,
  LayoutDashboard,
  Network,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import {
  AttendanceLogDto,
  filterDashboardWidgetsForPermissions,
  FleetOverviewDto,
  KpiDashboardDto,
  LeaveRequestDto,
  NetworkTopologyResponseDto,
  PERMISSIONS,
  ROLE_META,
  RosterCalendarResponseDto,
  SOCKET_EVENTS,
  TicketDto,
  TrainingMatrixResponseDto,
  VehicleDto,
} from '@minecolabs/shared';
import {
  getWidgetColSpan,
  MainDashboardData,
  MainDashboardWidget,
} from '@/components/dashboard/MainDashboardWidgets';
import { AppShell } from '@/components/navigation/AppShell';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { ClayCard } from '@/components/ui/Surface';
import { apiFetch, isNetworkOrOfflineError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCurrentPositionNativeAware } from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { SYNC_COMPLETED_EVENT, useOfflineSync } from '@/lib/offline-sync-context';
import { createRealtimeSocket } from '@/lib/socket';

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function MainDashboardPage() {
  const {
    user,
    isLoading,
    hasPermission,
    effectiveRole,
    effectiveDashboardConfig,
    povPreview,
  } = useAuth();
  const { isMobileLayout } = useDevice();
  const { toast } = useFeedback();
  const { t } = useI18n();
  const { isOnline, readCache, writeCache, enqueueMutation } = useOfflineSync();
  const router = useRouter();

  const [todayIso] = useState<string>(() => getTodayIsoLocal());
  const [loadingData, setLoadingData] = useState(true);
  const [clockBusy, setClockBusy] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);

  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [fleetOverview, setFleetOverview] = useState<FleetOverviewDto | null>(null);
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [networkTopology, setNetworkTopology] = useState<NetworkTopologyResponseDto | null>(null);
  const [roster, setRoster] = useState<RosterCalendarResponseDto | null>(null);
  const [attendance, setAttendance] = useState<AttendanceLogDto[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestDto[]>([]);
  const [kpi, setKpi] = useState<KpiDashboardDto | null>(null);
  const [training, setTraining] = useState<TrainingMatrixResponseDto | null>(null);

  const canAccessMainDashboard =
    hasPermission(PERMISSIONS.DASHBOARD_VIEW) ||
    hasPermission(PERMISSIONS.TICKET_READ) ||
    hasPermission(PERMISSIONS.FLEET_READ) ||
    hasPermission(PERMISSIONS.WORKFORCE_READ) ||
    hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW);

  // Backward compatibility: if an old bookmark hits /?newWo=1, route straight to /tickets?newWo=1
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('newWo') === '1') {
      router.replace('/tickets?newWo=1');
    }
  }, [router]);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!canAccessMainDashboard) {
        router.replace('/public');
      }
    }
  }, [isLoading, user, canAccessMainDashboard, router]);

  // Active ordered widgets from Role / Per-User Dashboard Config filtered strictly by RBAC
  const activeWidgets = useMemo(() => {
    if (!effectiveDashboardConfig) return [];
    return filterDashboardWidgetsForPermissions(
      effectiveDashboardConfig.widgets,
      hasPermission,
    );
  }, [effectiveDashboardConfig, hasPermission]);

  const needTickets =
    hasPermission(PERMISSIONS.TICKET_READ) &&
    (activeWidgets.includes('MY_ASSIGNED_WO') || activeWidgets.includes('OPS_WO_PULSE'));
  const needFleet =
    hasPermission(PERMISSIONS.FLEET_READ) &&
    (activeWidgets.includes('FLEET_SAFETY_BOARD') ||
      activeWidgets.includes('EXPIRY_COMPLIANCE_WATCH'));
  const needNetwork =
    hasPermission(PERMISSIONS.MONITORING_READ) &&
    activeWidgets.includes('NETWORK_HEALTH_PULSE');
  const needRoster =
    (hasPermission(PERMISSIONS.WORKFORCE_READ) ||
      hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW)) &&
    activeWidgets.includes('MY_TODAY_SHIFT');
  const needAttendance =
    hasPermission(PERMISSIONS.WORKFORCE_READ) &&
    (activeWidgets.includes('MY_TODAY_SHIFT') ||
      activeWidgets.includes('TEAM_ATTENDANCE_LIVE'));
  const needLeaves =
    hasPermission(PERMISSIONS.WORKFORCE_READ) &&
    activeWidgets.includes('TEAM_ATTENDANCE_LIVE');
  const needKpi =
    hasPermission(PERMISSIONS.KPI_READ) && activeWidgets.includes('KPI_EXEC_MINI');
  const needTraining =
    (hasPermission(PERMISSIONS.WORKFORCE_READ) ||
      hasPermission(PERMISSIONS.WORKFORCE_TRAINING_VIEW)) &&
    activeWidgets.includes('EXPIRY_COMPLIANCE_WATCH');

  const loadDashboardData = useCallback(async () => {
    if (!user || !canAccessMainDashboard) return;
    setLoadingData(true);
    try {
      const jobs: Array<Promise<void>> = [];

      if (needTickets) {
        jobs.push(
          apiFetch<TicketDto[]>('/tickets')
            .then((res) => {
              setTickets(res);
              void writeCache('tickets:list', res);
            })
            .catch(async (err) => {
              if (isNetworkOrOfflineError(err)) {
                const cached = await readCache<TicketDto[]>('tickets:list');
                if (cached) setTickets(cached);
              }
            }),
        );
      }

      if (needFleet) {
        jobs.push(
          Promise.all([
            apiFetch<FleetOverviewDto>('/fleet/overview'),
            apiFetch<VehicleDto[]>('/fleet/vehicles'),
          ])
            .then(([ov, vehs]) => {
              setFleetOverview(ov);
              setVehicles(vehs);
              void writeCache('fleet:overview', ov);
              void writeCache('fleet:vehicles', vehs);
            })
            .catch(async (err) => {
              if (isNetworkOrOfflineError(err)) {
                const [cov, cvehs] = await Promise.all([
                  readCache<FleetOverviewDto>('fleet:overview'),
                  readCache<VehicleDto[]>('fleet:vehicles'),
                ]);
                if (cov) setFleetOverview(cov);
                if (cvehs) setVehicles(cvehs);
              }
            }),
        );
      }

      if (needNetwork) {
        jobs.push(
          apiFetch<NetworkTopologyResponseDto>('/monitoring/topology')
            .then((res) => setNetworkTopology(res))
            .catch(() => undefined),
        );
      }

      if (needRoster) {
        jobs.push(
          apiFetch<RosterCalendarResponseDto>(
            `/workforce/roster?from=${todayIso}&days=7`,
          )
            .then((res) => setRoster(res))
            .catch(() => undefined),
        );
      }

      if (needAttendance) {
        jobs.push(
          apiFetch<AttendanceLogDto[]>(
            `/workforce/attendance?from=${todayIso}&to=${todayIso}`,
          )
            .then((res) => setAttendance(res))
            .catch(() => undefined),
        );
      }

      if (needLeaves) {
        jobs.push(
          apiFetch<LeaveRequestDto[]>('/workforce/leaves')
            .then((res) => setLeaves(res))
            .catch(() => undefined),
        );
      }

      if (needKpi) {
        jobs.push(
          apiFetch<KpiDashboardDto>('/kpi/dashboard?days=30')
            .then((res) => setKpi(res))
            .catch(() => undefined),
        );
      }

      if (needTraining) {
        jobs.push(
          apiFetch<TrainingMatrixResponseDto>('/workforce/training/matrix')
            .then((res) => setTraining(res))
            .catch(() => undefined),
        );
      }

      await Promise.allSettled(jobs);
    } finally {
      setLoadingData(false);
    }
  }, [
    user,
    canAccessMainDashboard,
    needTickets,
    needFleet,
    needNetwork,
    needRoster,
    needAttendance,
    needLeaves,
    needKpi,
    needTraining,
    todayIso,
    readCache,
    writeCache,
  ]);

  useEffect(() => {
    if (!user || !canAccessMainDashboard) return;
    void loadDashboardData();

    const onSync = () => void loadDashboardData();
    window.addEventListener(SYNC_COMPLETED_EVENT, onSync);

    const socket = createRealtimeSocket();
    if (!socket) {
      return () => window.removeEventListener(SYNC_COMPLETED_EVENT, onSync);
    }
    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on(SOCKET_EVENTS.TICKET_CREATED, () => void loadDashboardData());
    socket.on(SOCKET_EVENTS.TICKET_UPDATED, () => void loadDashboardData());
    socket.on(SOCKET_EVENTS.TICKET_APPROVED, () => void loadDashboardData());
    socket.on(SOCKET_EVENTS.FLEET_UPDATED, () => void loadDashboardData());
    socket.on(SOCKET_EVENTS.NETWORK_UPDATE, () => void loadDashboardData());
    socket.on(SOCKET_EVENTS.SITE_HEARTBEAT, () => void loadDashboardData());

    return () => {
      window.removeEventListener(SYNC_COMPLETED_EVENT, onSync);
      socket.disconnect();
    };
  }, [user, canAccessMainDashboard, loadDashboardData]);

  const handleClockAction = useCallback(
    async (type: 'in' | 'out') => {
      if (!user?.employee?.id) return;
      setClockBusy(true);
      try {
        const pos = await getCurrentPositionNativeAware(2500).catch(() => null);
        const payload = {
          employeeId: user.employee.id,
          clientTimestamp: new Date().toISOString(),
          ...(pos
            ? {
                lat: pos.lat,
                lng: pos.lng,
              }
            : {}),
        };
        const path =
          type === 'in' ? '/workforce/attendance/clock-in' : '/workforce/attendance/clock-out';

        if (!isOnline) {
          await enqueueMutation({
            kind: type === 'in' ? 'ATTENDANCE_CLOCK_IN' : 'ATTENDANCE_CLOCK_OUT',
            label: type === 'in' ? 'Clock-In Lapangan' : 'Clock-Out Lapangan',
            method: 'POST',
            path,
            payload,
            entityType: 'ATTENDANCE',
            entityId: user.employee.id,
          });
          toast({
            tone: 'info',
            title: t('Disimpan ke Antrean Offline', 'Queued Offline'),
            description: t(
              'Absensi akan otomatis dikirim saat jaringan kembali aktif.',
              'Attendance will sync automatically when back online.',
            ),
          });
          return;
        }

        await apiFetch(path, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast({
          tone: 'success',
          title:
            type === 'in'
              ? t('Clock-In Berhasil', 'Clock-In Recorded')
              : t('Clock-Out Berhasil', 'Clock-Out Recorded'),
        });
        await loadDashboardData();
      } catch (err) {
        toast({
          tone: 'danger',
          title: t('Gagal Mencatat Absensi', 'Attendance Action Failed'),
          description: err instanceof Error ? err.message : 'Error',
        });
      } finally {
        setClockBusy(false);
      }
    },
    [user?.employee?.id, isOnline, enqueueMutation, toast, t, loadDashboardData],
  );

  const dashboardData: MainDashboardData = useMemo(
    () => ({
      todayIso,
      tickets,
      fleetOverview,
      vehicles,
      networkTopology,
      roster,
      attendance,
      leaves,
      kpi,
      training,
    }),
    [
      todayIso,
      tickets,
      fleetOverview,
      vehicles,
      networkTopology,
      roster,
      attendance,
      leaves,
      kpi,
      training,
    ],
  );

  const greetingText = useMemo(() => {
    const h = new Date().getHours();
    if (h < 11) return t('Selamat Pagi', 'Good Morning');
    if (h < 15) return t('Selamat Siang', 'Good Afternoon');
    if (h < 18) return t('Selamat Sore', 'Good Evening');
    return t('Selamat Malam', 'Good Evening');
  }, [t]);

  if (isLoading || !user || !canAccessMainDashboard) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mc-bg text-sm text-mc-text-secondary">
        Loading Main Dashboard...
      </div>
    );
  }

  const displayRole = effectiveRole ?? user.role;

  return (
    <AppShell
      liveConnected={liveConnected}
      breadcrumb="Main Dashboard"
      actions={[
        {
          id: 'dash-new-wo',
          label: t('Buat Work Order', 'New Work Order'),
          shortLabel: t('Buat WO', 'New WO'),
          icon: Plus,
          variant: 'primary',
          hidden: !hasPermission(PERMISSIONS.TICKET_CREATE),
          primaryMobile: true,
          href: '/tickets?newWo=1',
        },
        {
          id: 'dash-wo-list',
          label: t('Daftar Work Order', 'Work Orders'),
          shortLabel: 'Orders',
          icon: ClipboardList,
          variant: 'secondary',
          hidden: !hasPermission(PERMISSIONS.TICKET_READ),
          primaryMobile: true,
          href: '/tickets',
        },
        {
          id: 'dash-p2h',
          label: t('Fleet & P2H', 'Fleet & P2H'),
          icon: Truck,
          variant: 'secondary',
          hidden: !hasPermission(PERMISSIONS.FLEET_READ),
          href: '/fleet',
        },
        {
          id: 'dash-network',
          label: t('Network Map', 'Network Map'),
          icon: Network,
          variant: 'secondary',
          hidden: !hasPermission(PERMISSIONS.MONITORING_READ),
          href: '/monitoring',
        },
        {
          id: 'dash-rbac',
          label: t('Atur Widget RBAC', 'Customize RBAC'),
          icon: SlidersHorizontal,
          variant: 'secondary',
          hidden: !hasPermission(PERMISSIONS.RBAC_WRITE),
          href: '/admin/rbac',
        },
        {
          id: 'dash-refresh',
          label: t('Muat Ulang', 'Refresh'),
          icon: RefreshCw,
          variant: 'secondary',
          onClick: () => void loadDashboardData(),
        },
      ]}
    >
      {/* Personalized Industrial Command Header */}
      <ClayCard className="mb-5 p-4 sm:p-5">
        <div
          className={`flex flex-col justify-between gap-3 ${
            isMobileLayout ? '' : 'md:flex-row md:items-center'
          }`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-ctrl border border-mc-accent/30 bg-mc-accent/10 px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase tracking-wide text-mc-accent">
                <LayoutDashboard className="h-3 w-3" aria-hidden="true" />
                <span>Main Dashboard · First View</span>
              </span>
              <RoleBadge role={displayRole} />
              {povPreview && (
                <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 text-[10.5px] font-bold text-status-warning">
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>POV: {povPreview.label}</span>
                </span>
              )}
            </div>

            <h1
              className={`mt-2 font-bold leading-tight tracking-tight text-mc-text ${
                isMobileLayout ? 'text-xl' : 'text-[26px]'
              }`}
            >
              {greetingText}, {user.fullName}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary sm:text-sm">
              {t(
                `Tampilan awal modular untuk ${ROLE_META[displayRole]?.label ?? displayRole} (${activeWidgets.length} widget aktif sesuai konfigurasi RBAC).`,
                `Modular First View configured for ${ROLE_META[displayRole]?.label ?? displayRole} (${activeWidgets.length} active RBAC widgets).`,
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasPermission(PERMISSIONS.RBAC_WRITE) && (
              <Link href="/admin/rbac">
                <Button variant="secondary" size="sm">
                  <KeyRound className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  <span>{t('Atur Dashboard RBAC', 'Configure RBAC View')}</span>
                </Button>
              </Link>
            )}
            {hasPermission(PERMISSIONS.TICKET_READ) && (
              <Link href="/tickets">
                <Button variant="primary" size="sm">
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Buka Work Orders', 'Open Work Orders')}</span>
                </Button>
              </Link>
            )}
          </div>
        </div>
      </ClayCard>

      {/* Dynamic Modular Widget Grid (Rendered strictly in Super Admin RBAC order) */}
      {activeWidgets.length === 0 ? (
        <ClayCard className="p-8 text-center">
          <LayoutDashboard className="mx-auto h-8 w-8 text-mc-text-secondary" aria-hidden="true" />
          <h2 className="mt-2 text-sm font-bold text-mc-text">
            {t('Belum Ada Widget Dashboard Aktif', 'No Active Dashboard Widgets')}
          </h2>
          <p className="mt-1 text-xs text-mc-text-secondary">
            {t(
              'Super Admin dapat mengaktifkan widget Main Dashboard pada menu RBAC Control Center.',
              'Super Admin can assign Main Dashboard widgets inside the RBAC Control Center.',
            )}
          </p>
          {hasPermission(PERMISSIONS.RBAC_WRITE) && (
            <div className="mt-4">
              <Link href="/admin/rbac">
                <Button variant="primary" size="sm">
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Buka RBAC Control Center', 'Open RBAC Control Center')}</span>
                </Button>
              </Link>
            </div>
          )}
        </ClayCard>
      ) : (
        <div
          aria-label="Customizable main dashboard widgets"
          className={`grid grid-cols-1 gap-4 ${isMobileLayout ? '' : 'lg:grid-cols-12'}`}
        >
          {activeWidgets.map((widgetId) => (
            <div
              key={widgetId}
              data-widget-id={widgetId}
              className={isMobileLayout ? '' : getWidgetColSpan(widgetId)}
            >
              <MainDashboardWidget
                widgetId={widgetId}
                user={user}
                data={dashboardData}
                loading={loadingData}
                clockBusy={clockBusy}
                isMobileLayout={isMobileLayout}
                hasPermission={hasPermission}
                onClockAction={handleClockAction}
                t={t}
              />
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
