'use client';

import Link from 'next/link';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  FileSpreadsheet,
  KeyRound,
  LogIn,
  LogOut,
  Network,
  Plus,
  Printer,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCircle2,
  Users,
  Wallet,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  AttendanceLogDto,
  DashboardWidgetId,
  evaluateExpiryAlertTier,
  FleetOverviewDto,
  KpiDashboardDto,
  LeaveRequestDto,
  LeaveStatus,
  NetworkTopologyResponseDto,
  PERMISSIONS,
  RosterCalendarResponseDto,
  TicketDto,
  TicketPriority,
  TicketStatus,
  TrainingMatrixResponseDto,
  UserSummary,
  VehicleDto,
  VehicleStatus,
} from '@minecolabs/shared';
import {
  PriorityBadge,
  StatusBadge,
} from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { ClayCard } from '@/components/ui/Surface';
import { triggerHaptic } from '@/lib/capacitor-bridge';

const OUTSTANDING_SET = new Set<TicketStatus>([
  TicketStatus.QUEUED,
  TicketStatus.WAITING_PERMIT,
  TicketStatus.IN_PROGRESS,
  TicketStatus.WAITING_PART,
  TicketStatus.REWORK_REQUIRED,
  TicketStatus.PENDING_APPROVAL,
]);

export interface MainDashboardData {
  todayIso: string;
  tickets: TicketDto[];
  fleetOverview: FleetOverviewDto | null;
  vehicles: VehicleDto[];
  networkTopology: NetworkTopologyResponseDto | null;
  roster: RosterCalendarResponseDto | null;
  attendance: AttendanceLogDto[];
  leaves: LeaveRequestDto[];
  kpi: KpiDashboardDto | null;
  training: TrainingMatrixResponseDto | null;
}

export interface WidgetRendererProps {
  widgetId: DashboardWidgetId;
  user: UserSummary;
  data: MainDashboardData;
  loading: boolean;
  clockBusy: boolean;
  isMobileLayout: boolean;
  hasPermission: (perm: string) => boolean;
  onClockAction: (type: 'in' | 'out') => Promise<void>;
  t: (idText: string, enText: string) => string;
}

/**
 * Responsive grid span per widget on desktop (12-column grid).
 * Full-width command widgets take 12 cols; paired operational cards take 6 cols.
 */
export function getWidgetColSpan(widgetId: DashboardWidgetId): string {
  switch (widgetId) {
    case 'OPS_WO_PULSE':
    case 'QUICK_ACTION_TILES':
      return 'lg:col-span-12';
    case 'MY_TODAY_SHIFT':
    case 'MY_ASSIGNED_WO':
    case 'FLEET_SAFETY_BOARD':
    case 'NETWORK_HEALTH_PULSE':
    case 'TEAM_ATTENDANCE_LIVE':
    case 'KPI_EXEC_MINI':
    case 'EXPIRY_COMPLIANCE_WATCH':
    default:
      return 'lg:col-span-6';
  }
}

function WidgetHeader({
  title,
  subtitle,
  icon: Icon,
  href,
  linkLabel,
  badge,
}: {
  title: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  linkLabel?: string;
  badge?: React.ReactNode;
}) {
  return (
    <div className="mb-3.5 flex flex-wrap items-start justify-between gap-2 border-b border-mc-border pb-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-ctrl border border-mc-border bg-mc-secondary text-mc-accent">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-sm font-bold text-mc-text">{title}</h2>
            {badge}
          </div>
          {subtitle && (
            <p className="truncate text-[11px] text-mc-text-secondary">{subtitle}</p>
          )}
        </div>
      </div>

      {href && linkLabel && (
        <Link
          href={href}
          className="inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-xs font-semibold text-mc-accent transition hover:bg-mc-accent/10"
        >
          <span>{linkLabel}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

export function MainDashboardWidget({
  widgetId,
  user,
  data,
  loading,
  clockBusy,
  isMobileLayout,
  hasPermission,
  onClockAction,
  t,
}: WidgetRendererProps) {
  switch (widgetId) {
    case 'MY_TODAY_SHIFT':
      return (
        <MyTodayShiftWidget
          user={user}
          data={data}
          loading={loading}
          clockBusy={clockBusy}
          isMobileLayout={isMobileLayout}
          hasPermission={hasPermission}
          onClockAction={onClockAction}
          t={t}
        />
      );
    case 'MY_ASSIGNED_WO':
      return (
        <MyAssignedWoWidget
          user={user}
          data={data}
          loading={loading}
          hasPermission={hasPermission}
          t={t}
        />
      );
    case 'OPS_WO_PULSE':
      return (
        <OpsWoPulseWidget
          data={data}
          loading={loading}
          hasPermission={hasPermission}
          t={t}
        />
      );
    case 'FLEET_SAFETY_BOARD':
      return (
        <FleetSafetyBoardWidget
          data={data}
          loading={loading}
          hasPermission={hasPermission}
          t={t}
        />
      );
    case 'NETWORK_HEALTH_PULSE':
      return <NetworkHealthPulseWidget data={data} loading={loading} t={t} />;
    case 'TEAM_ATTENDANCE_LIVE':
      return (
        <TeamAttendanceLiveWidget
          data={data}
          loading={loading}
          t={t}
        />
      );
    case 'KPI_EXEC_MINI':
      return (
        <KpiExecMiniWidget
          data={data}
          loading={loading}
          hasPermission={hasPermission}
          t={t}
        />
      );
    case 'EXPIRY_COMPLIANCE_WATCH':
      return (
        <ExpiryComplianceWatchWidget
          data={data}
          loading={loading}
          hasPermission={hasPermission}
          t={t}
        />
      );
    case 'QUICK_ACTION_TILES':
      return (
        <QuickActionTilesWidget
          hasPermission={hasPermission}
          isMobileLayout={isMobileLayout}
          t={t}
        />
      );
    default:
      return null;
  }
}

/* -------------------------------------------------------------------------- */
/* 1. MY_TODAY_SHIFT                                                          */
/* -------------------------------------------------------------------------- */
function MyTodayShiftWidget({
  user,
  data,
  loading,
  clockBusy,
  isMobileLayout,
  hasPermission,
  onClockAction,
  t,
}: Omit<WidgetRendererProps, 'widgetId'>) {
  const empId = user.employee?.id ?? null;
  const myRosterRow = empId
    ? data.roster?.rows.find((r) => r.employeeId === empId) ?? null
    : null;
  const todayCell =
    myRosterRow?.days.find((d) => d.date === data.todayIso) ??
    myRosterRow?.days[0] ??
    null;

  const myTodayLog = empId
    ? data.attendance.find(
        (a) => a.employeeId === empId && a.workDate.slice(0, 10) === data.todayIso,
      ) ?? null
    : null;

  const canClockSelf =
    hasPermission(PERMISSIONS.WORKFORCE_ATTENDANCE_SELF) ||
    hasPermission(PERMISSIONS.WORKFORCE_READ);

  const hasClockedIn = Boolean(myTodayLog?.clockInAt);
  const hasClockedOut = Boolean(myTodayLog?.clockOutAt);

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('Shift & Absensi Saya Hari Ini', 'My Shift & Attendance Today')}
        subtitle={
          myRosterRow
            ? `${myRosterRow.employeeCode} · ${myRosterRow.patternLabel}`
            : data.todayIso
        }
        icon={CalendarClock}
        href="/workforce"
        linkLabel={t('Buka Roster', 'Open Roster')}
        badge={
          todayCell?.isCountdownAlert ? (
            <span className="rounded-ctrl border border-status-warning-border bg-status-warning-bg px-1.5 py-0.5 text-[10px] font-bold text-status-warning">
              Pre-RR H-7
            </span>
          ) : null
        }
      />

      {loading && !myRosterRow && !myTodayLog ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Memuat jadwal shift...', 'Loading today shift...')}
        </div>
      ) : !empId ? (
        <div className="rounded-ctrl border border-mc-border bg-mc-secondary/50 p-3 text-xs text-mc-text-secondary">
          {t(
            'Akun ini belum terhubung ke profil Karyawan (Employee). Buka Workforce untuk melihat roster kru.',
            'This account is not linked to an Employee profile yet. Open Workforce to view crew roster.',
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-ctrl border border-mc-border bg-mc-secondary/50 p-3">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-mc-text-secondary">
                {t('Jadwal Hari Ini', 'Scheduled Shift')}
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-lg font-bold text-mc-text">
                  {todayCell?.shiftCode || todayCell?.dayType || '—'}
                </span>
                {todayCell?.dayCounter != null && (
                  <span className="font-mono text-[11px] font-semibold text-mc-accent">
                    Day {todayCell.dayCounter}/{myRosterRow?.maxOnSiteDays ?? 60}
                  </span>
                )}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-mc-text-secondary">
                {todayCell?.shiftTime ||
                  (todayCell?.dayType === 'OFF'
                    ? t('Hari Libur / Off', 'Scheduled Off')
                    : t('Lihat detail roster', 'See roster details'))}
              </div>
            </div>

            <div className="rounded-ctrl border border-mc-border bg-mc-secondary/50 p-3">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-mc-text-secondary">
                {t('Status Kehadiran', 'Attendance Status')}
              </div>
              <div className="mt-1 text-sm font-bold text-mc-text">
                {hasClockedOut
                  ? t('Selesai Shift', 'Shift Completed')
                  : hasClockedIn
                    ? t('Sedang Bertugas', 'On Duty')
                    : t('Belum Clock-In', 'Not Clocked In')}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                {myTodayLog?.clockInAt
                  ? `IN ${new Date(myTodayLog.clockInAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'IN —'}
                {' · '}
                {myTodayLog?.clockOutAt
                  ? `OUT ${new Date(myTodayLog.clockOutAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : 'OUT —'}
              </div>
            </div>
          </div>

          {myRosterRow && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-surface px-3 py-2 text-xs">
              <span className="text-mc-text-secondary">
                KIMPER / Mine Permit:{' '}
                <strong
                  className={
                    myRosterRow.kimperStatus === 'VALID'
                      ? 'text-status-success'
                      : myRosterRow.kimperStatus === 'EXPIRING_SOON'
                        ? 'text-status-warning'
                        : 'text-status-critical'
                  }
                >
                  {myRosterRow.kimperStatus}
                </strong>
              </span>
              {todayCell?.isOnCall && (
                <span className="rounded-ctrl border border-status-info-border bg-status-info-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-info">
                  ON-CALL STANDBY
                </span>
              )}
            </div>
          )}

          {canClockSelf && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                variant="primary"
                disabled={clockBusy || hasClockedIn}
                onClick={() => {
                  void triggerHaptic('medium');
                  void onClockAction('in');
                }}
                className={isMobileLayout ? 'min-h-[44px]' : ''}
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>
                  {hasClockedIn
                    ? t('Sudah Clock-In', 'Clocked In')
                    : t('Clock-In Sekarang', 'Clock In Now')}
                </span>
              </Button>
              <Button
                variant="secondary"
                disabled={clockBusy || !hasClockedIn || hasClockedOut}
                onClick={() => {
                  void triggerHaptic('medium');
                  void onClockAction('out');
                }}
                className={isMobileLayout ? 'min-h-[44px]' : ''}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>
                  {hasClockedOut
                    ? t('Sudah Clock-Out', 'Clocked Out')
                    : t('Clock-Out', 'Clock Out')}
                </span>
              </Button>
            </div>
          )}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. MY_ASSIGNED_WO                                                          */
/* -------------------------------------------------------------------------- */
function MyAssignedWoWidget({
  user,
  data,
  loading,
  hasPermission,
  t,
}: Pick<WidgetRendererProps, 'user' | 'data' | 'loading' | 'hasPermission' | 't'>) {
  const myTickets = data.tickets.filter(
    (tk) =>
      OUTSTANDING_SET.has(tk.status) &&
      (tk.assignee?.id === user.id || tk.reporter?.id === user.id),
  );
  const showingFallback = myTickets.length === 0;
  const activeList = (
    showingFallback
      ? data.tickets.filter((tk) => OUTSTANDING_SET.has(tk.status))
      : myTickets
  ).slice(0, 5);

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('Work Order Tugas Saya', 'My Assigned Work Orders')}
        subtitle={
          showingFallback
            ? t('Menampilkan antrean aktif terbaru', 'Showing latest active queue')
            : t(`${myTickets.length} WO aktif terkait Anda`, `${myTickets.length} active WOs linked to you`)
        }
        icon={Wrench}
        href="/tickets"
        linkLabel={t('Semua WO', 'All WOs')}
        badge={
          <span className="rounded-full border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-bold text-mc-text tabular-nums">
            {myTickets.length}
          </span>
        }
      />

      {loading && data.tickets.length === 0 ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Memuat Work Order...', 'Loading Work Orders...')}
        </div>
      ) : activeList.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-ctrl border border-dashed border-mc-border py-6 text-center">
          <CheckCircle2 className="h-6 w-6 text-status-success" aria-hidden="true" />
          <p className="text-xs font-medium text-mc-text-secondary">
            {t('Tidak ada Work Order outstanding saat ini.', 'No outstanding Work Orders right now.')}
          </p>
          {hasPermission(PERMISSIONS.TICKET_CREATE) && (
            <Link href="/tickets?newWo=1">
              <Button variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Buat Work Order', 'New Work Order')}</span>
              </Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="divide-y divide-mc-border">
          {activeList.map((tk) => (
            <Link
              key={tk.id}
              href={`/tickets/${tk.id}`}
              className="flex items-start justify-between gap-2 py-2.5 transition hover:bg-mc-secondary/40 -mx-2 px-2 rounded-ctrl"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-mc-accent">
                    {tk.code}
                  </span>
                  <PriorityBadge priority={tk.priority} />
                  <StatusBadge status={tk.status} />
                </div>
                <div className="mt-1 truncate text-xs font-semibold text-mc-text">
                  {tk.title}
                </div>
                {tk.equipment && (
                  <div className="truncate font-mono text-[10.5px] text-mc-text-secondary">
                    {tk.equipment.assetCode} — {tk.equipment.name}
                  </div>
                )}
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-mc-text-secondary" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. OPS_WO_PULSE                                                            */
/* -------------------------------------------------------------------------- */
function OpsWoPulseWidget({
  data,
  loading,
  hasPermission,
  t,
}: Pick<WidgetRendererProps, 'data' | 'loading' | 'hasPermission' | 't'>) {
  const outstanding = data.tickets.filter((tk) => OUTSTANDING_SET.has(tk.status));
  const queued = data.tickets.filter((tk) => tk.status === TicketStatus.QUEUED).length;
  const inProgress = data.tickets.filter((tk) => tk.status === TicketStatus.IN_PROGRESS).length;
  const waitingHold = data.tickets.filter(
    (tk) =>
      tk.status === TicketStatus.WAITING_PART ||
      tk.status === TicketStatus.WAITING_PERMIT,
  ).length;
  const pendingApproval = data.tickets.filter(
    (tk) => tk.status === TicketStatus.PENDING_APPROVAL,
  ).length;
  const critical = outstanding.filter(
    (tk) => tk.priority === TicketPriority.CRITICAL,
  ).length;

  const priorityRank: Record<TicketPriority, number> = {
    [TicketPriority.CRITICAL]: 4,
    [TicketPriority.HIGH]: 3,
    [TicketPriority.MEDIUM]: 2,
    [TicketPriority.LOW]: 1,
  };
  const topUrgent = [...outstanding]
    .sort((a, b) => priorityRank[b.priority] - priorityRank[a.priority])
    .slice(0, 4);

  return (
    <ClayCard className="p-4">
      <WidgetHeader
        title={t('Operational Work Order Pulse', 'Operational Work Order Pulse')}
        subtitle={t(
          'Ringkasan antrean WO real-time, breakdown kritis, hold part/permit, dan persetujuan SPV',
          'Real-time WO queue summary, critical breakdowns, hold part/permit & SPV approvals',
        )}
        icon={ClipboardList}
        href="/tickets"
        linkLabel={t('Buka Papan Work Order', 'Open Work Orders Board')}
        badge={
          critical > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-critical">
              <AlertOctagon className="h-3 w-3" aria-hidden="true" />
              {critical} CRITICAL
            </span>
          ) : null
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <MiniMetric label="Outstanding" value={outstanding.length} tone="info" />
        <MiniMetric label="Job Queue" value={queued} tone="neutral" />
        <MiniMetric label="In Progress" value={inProgress} tone="info" />
        <MiniMetric label="Hold Part/PTW" value={waitingHold} tone="warning" />
        <MiniMetric
          label="Pending Approval"
          value={pendingApproval}
          tone={pendingApproval > 0 ? 'warning' : 'success'}
        />
      </div>

      {loading && data.tickets.length === 0 ? (
        <div className="py-4 text-center text-xs text-mc-text-secondary">
          {t('Memuat status Work Order...', 'Loading Work Order status...')}
        </div>
      ) : topUrgent.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {topUrgent.map((tk) => (
            <div
              key={tk.id}
              className="flex items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/40 px-3 py-2.5 transition hover:border-mc-border-strong"
            >
              <Link href={`/tickets/${tk.id}`} className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold text-mc-accent">
                    {tk.code}
                  </span>
                  <PriorityBadge priority={tk.priority} />
                  <StatusBadge status={tk.status} />
                </div>
                <div className="mt-1 truncate text-xs font-semibold text-mc-text">
                  {tk.title}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-mc-text-secondary">
                  {tk.equipment ? `${tk.equipment.assetCode} · ` : ''}
                  Lead: {tk.assignee?.fullName ?? 'Unassigned'}
                </div>
              </Link>
              {hasPermission(PERMISSIONS.TICKET_PRINT) && (
                <Link
                  href={`/tickets/${tk.id}/print`}
                  title="Print WO A4"
                  className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl text-mc-text-secondary hover:text-mc-text"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-ctrl border border-dashed border-mc-border py-4 text-center text-xs text-mc-text-secondary">
          {t('Seluruh antrean Work Order bersih.', 'All Work Order queues are clear.')}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. FLEET_SAFETY_BOARD                                                      */
/* -------------------------------------------------------------------------- */
function FleetSafetyBoardWidget({
  data,
  loading,
  hasPermission,
  t,
}: Pick<WidgetRendererProps, 'data' | 'loading' | 'hasPermission' | 't'>) {
  const ov = data.fleetOverview;
  const groundedUnits = data.vehicles.filter(
    (v) => v.status === VehicleStatus.GROUNDED_DO_NOT_OPERATE,
  );

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('Fleet & P2H Safety Board', 'Fleet & P2H Safety Board')}
        subtitle={t(
          'Kelayakan operasi sarana tambang, Safety Interlock P2H & defect aktif',
          'Mining fleet readiness, P2H Safety Interlock & active defects',
        )}
        icon={Truck}
        href="/fleet"
        linkLabel={t('Buka Fleet & P2H', 'Open Fleet')}
        badge={
          ov && ov.groundedCount > 0 ? (
            <span className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-critical">
              {ov.groundedCount} GROUNDED
            </span>
          ) : null
        }
      />

      {loading && !ov ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Memuat status sarana...', 'Loading fleet status...')}
        </div>
      ) : !ov ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Data sarana belum tersedia.', 'Fleet overview unavailable.')}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MiniMetric label="Ready" value={ov.readyCount} tone="success" />
            <MiniMetric
              label="Grounded"
              value={ov.groundedCount}
              tone={ov.groundedCount > 0 ? 'critical' : 'neutral'}
            />
            <MiniMetric label="P2H Today" value={ov.todayPrestartsCount} tone="info" />
            <MiniMetric
              label="Open Defects"
              value={ov.openDefectsCount}
              tone={ov.openDefectsCount > 0 ? 'warning' : 'neutral'}
            />
          </div>

          {groundedUnits.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-status-critical">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Unit Dilarang Beroperasi (Safety Interlock):', 'Grounded Units (Do Not Operate):')}</span>
              </div>
              {groundedUnits.slice(0, 3).map((v) => (
                <Link
                  key={v.id}
                  href="/fleet"
                  className="flex items-center justify-between gap-2 rounded-ctrl border border-status-critical-border bg-status-critical-bg/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-status-critical">
                      {v.hullNumber}
                    </span>
                    <span className="ml-2 text-mc-text">
                      {v.brand} {v.model}
                    </span>
                    {v.groundingReason && (
                      <div className="truncate text-[11px] text-mc-text-secondary">
                        {v.groundingReason}
                      </div>
                    )}
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-status-critical" aria-hidden="true" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-ctrl border border-status-success-border bg-status-success-bg/50 px-3 py-2 text-xs text-status-success">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t(
                  `Semua ${ov.totalVehicles} sarana bebas dari larangan operasi (0 Grounded).`,
                  `All ${ov.totalVehicles} vehicles clear of Safety Interlock (0 Grounded).`,
                )}
              </span>
            </div>
          )}

          {hasPermission(PERMISSIONS.FLEET_PRESTART) && (
            <Link href="/fleet">
              <Button variant="secondary" size="sm" className="w-full">
                <Truck className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                <span>{t('Isi Form P2H Prestart Hari Ini', 'Submit P2H Prestart Inspection')}</span>
              </Button>
            </Link>
          )}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 4B. NETWORK_HEALTH_PULSE                                                   */
/* -------------------------------------------------------------------------- */
function NetworkHealthPulseWidget({
  data,
  loading,
  t,
}: Pick<WidgetRendererProps, 'data' | 'loading' | 't'>) {
  const topo = data.networkTopology;
  const site = topo?.site ?? null;
  const summary = topo?.summary ?? null;
  const downNodes = (topo?.nodes ?? []).filter((n) => n.status === 'DOWN');

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('Site Network Infrastructure', 'Site Network Infrastructure')}
        subtitle={
          site
            ? `${site.name} (${site.code})`
            : t('Status topologi jaringan site & collector', 'Site network topology & collector health')
        }
        icon={Network}
        href="/monitoring"
        linkLabel={t('Buka Peta', 'Open Map')}
        badge={
          site ? (
            <span
              className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 font-mono text-[10px] font-bold ${
                site.collectorOk
                  ? 'border-status-success-border bg-status-success-bg text-status-success'
                  : 'border-status-critical-border bg-status-critical-bg text-status-critical'
              }`}
            >
              {site.collectorOk ? (
                <Radio className="h-3 w-3" />
              ) : (
                <WifiOff className="h-3 w-3" />
              )}
              <span>{site.collectorOk ? 'ONLINE' : 'DISCONNECTED'}</span>
            </span>
          ) : null
        }
      />

      {loading && !topo ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Memuat status jaringan site...', 'Loading site network status...')}
        </div>
      ) : !summary || summary.totalNodes === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-ctrl border border-dashed border-mc-border py-5 text-center text-xs text-mc-text-secondary">
          <Network className="h-5 w-5 text-mc-accent" />
          <span>
            {t(
              'Belum ada telemetri collector site. Buka Peta Jaringan untuk panduan koneksi.',
              'No site collector telemetry yet. Open Network Map for setup guide.',
            )}
          </span>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MiniMetric label="UP" value={summary.upCount} tone="success" />
            <MiniMetric
              label="WARNING"
              value={summary.warningCount}
              tone={summary.warningCount > 0 ? 'warning' : 'neutral'}
            />
            <MiniMetric
              label="DOWN"
              value={summary.downCount}
              tone={summary.downCount > 0 ? 'critical' : 'neutral'}
            />
            <MiniMetric label="Clients" value={summary.totalClients} tone="info" />
          </div>

          {downNodes.length > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-status-critical">
                <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Node Jaringan DOWN:', 'Network Nodes DOWN:')}</span>
              </div>
              {downNodes.slice(0, 3).map((n) => (
                <Link
                  key={n.id}
                  href={`/monitoring?assetId=${encodeURIComponent(n.id)}`}
                  className="flex items-center justify-between gap-2 rounded-ctrl border border-status-critical-border bg-status-critical-bg/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-status-critical">{n.displayName}</span>
                    <span className="ml-2 font-mono text-[11px] text-mc-text-secondary">
                      {n.ipAddress} · {n.siteArea}
                    </span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-status-critical" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-ctrl border border-status-success-border bg-status-success-bg/50 px-3 py-2 text-xs text-status-success">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t(
                  `Seluruh ${summary.totalNodes} perangkat jaringan terpantau aktif (0 DOWN).`,
                  `All ${summary.totalNodes} network nodes reachable (0 DOWN).`,
                )}
              </span>
            </div>
          )}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. TEAM_ATTENDANCE_LIVE                                                    */
/* -------------------------------------------------------------------------- */
function TeamAttendanceLiveWidget({
  data,
  loading,
  t,
}: Pick<WidgetRendererProps, 'data' | 'loading' | 't'>) {
  const todayLogs = data.attendance.filter(
    (a) => a.workDate.slice(0, 10) === data.todayIso,
  );
  const presentCount = todayLogs.filter((a) => Boolean(a.clockInAt)).length;
  const lateCount = todayLogs.filter((a) => a.lateMinutes > 0).length;
  const verifiedCount = todayLogs.filter((a) => a.isVerifiedBySpv).length;
  const pendingLeaves = data.leaves.filter((lv) => lv.status === LeaveStatus.PENDING);

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('Kehadiran Kru & Persetujuan Cuti', 'Live Team Attendance & Leaves')}
        subtitle={t(`Rekap harian ${data.todayIso}`, `Daily summary ${data.todayIso}`)}
        icon={Users}
        href="/workforce"
        linkLabel={t('Kelola Workforce', 'Manage Workforce')}
        badge={
          pendingLeaves.length > 0 ? (
            <span className="rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-warning">
              {pendingLeaves.length} CUTI PENDING
            </span>
          ) : null
        }
      />

      {loading && data.attendance.length === 0 && data.leaves.length === 0 ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Memuat absensi tim...', 'Loading team attendance...')}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="grid grid-cols-3 gap-2">
            <MiniMetric label={t('Hadir', 'Present')} value={presentCount} tone="success" />
            <MiniMetric
              label={t('Terlambat', 'Late')}
              value={lateCount}
              tone={lateCount > 0 ? 'warning' : 'neutral'}
            />
            <MiniMetric label={t('Verifikasi SPV', 'Verified')} value={verifiedCount} tone="info" />
          </div>

          {pendingLeaves.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-mc-text-secondary">
                {t('Pengajuan Cuti Menunggu Persetujuan:', 'Pending Leave Requests:')}
              </div>
              {pendingLeaves.slice(0, 3).map((lv) => (
                <Link
                  key={lv.id}
                  href="/workforce"
                  className="flex items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/40 px-3 py-2 text-xs hover:border-mc-border-strong"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-mc-text">
                      {lv.employee.fullName}
                    </div>
                    <div className="truncate text-[11px] text-mc-text-secondary">
                      {lv.leaveType} · {lv.startDate.slice(0, 10)} ({lv.totalDays}d)
                    </div>
                  </div>
                  <span className="rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 text-[10px] font-bold text-status-warning">
                    REVIEW
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-ctrl border border-mc-border bg-mc-secondary/40 px-3 py-2.5 text-xs text-mc-text-secondary">
              {t(
                'Tidak ada pengajuan cuti tertunda saat ini.',
                'No pending leave approvals at this time.',
              )}
            </div>
          )}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. KPI_EXEC_MINI                                                           */
/* -------------------------------------------------------------------------- */
function KpiExecMiniWidget({
  data,
  loading,
  hasPermission,
  t,
}: Pick<WidgetRendererProps, 'data' | 'loading' | 'hasPermission' | 't'>) {
  const s = data.kpi?.summary ?? null;

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('KPI Eksekutif (30 Hari)', 'Executive KPI Pulse (30 Days)')}
        subtitle={t(
          'Availability, MTTR aktif, FTFR, kehadiran & kepatuhan training',
          'Availability, active MTTR, FTFR, attendance & training compliance',
        )}
        icon={BarChart3}
        href="/kpi"
        linkLabel={t('Buka KPI BI', 'Open KPI BI')}
      />

      {loading && !s ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Menghitung metrik KPI...', 'Computing KPI metrics...')}
        </div>
      ) : !s ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Ringkasan KPI belum tersedia.', 'KPI summary unavailable.')}
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <MiniMetric
              label="Perf. Index"
              value={`${s.performanceRatioIndex.toFixed(1)}%`}
              tone={s.performanceRatioIndex >= 85 ? 'success' : 'warning'}
            />
            <MiniMetric
              label="Availability"
              value={`${s.fleetAvailabilityPct.toFixed(1)}%`}
              tone={s.fleetAvailabilityPct >= 90 ? 'success' : 'warning'}
            />
            <MiniMetric
              label="MTTR Active"
              value={`${s.avgMttrActiveHours.toFixed(1)}h`}
              tone="info"
            />
            <MiniMetric
              label="First-Time Fix"
              value={`${s.firstTimeFixRatePct.toFixed(1)}%`}
              tone={s.firstTimeFixRatePct >= 90 ? 'success' : 'warning'}
            />
            <MiniMetric
              label="Attendance"
              value={`${s.attendanceRatioPct.toFixed(1)}%`}
              tone="info"
            />
            <MiniMetric
              label="Training"
              value={`${s.trainingCompliancePct.toFixed(1)}%`}
              tone={s.trainingCompliancePct >= 90 ? 'success' : 'warning'}
            />
          </div>

          {hasPermission(PERMISSIONS.KPI_EXPORT) && (
            <div className="flex flex-wrap gap-2 pt-1">
              <Link href="/kpi" className="flex-1">
                <Button variant="secondary" size="sm" className="w-full">
                  <FileSpreadsheet className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  <span>{t('Export Excel / Detail', 'Export Excel / Detail')}</span>
                </Button>
              </Link>
              <Link href="/kpi/print" className="flex-1">
                <Button variant="secondary" size="sm" className="w-full">
                  <Printer className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  <span>{t('PDF Eksekutif', 'Executive PDF')}</span>
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. EXPIRY_COMPLIANCE_WATCH                                                 */
/* -------------------------------------------------------------------------- */
function ExpiryComplianceWatchWidget({
  data,
  loading,
  hasPermission,
  t,
}: Pick<WidgetRendererProps, 'data' | 'loading' | 'hasPermission' | 't'>) {
  const alerts: Array<{
    id: string;
    source: 'FLEET' | 'TRAINING';
    title: string;
    detail: string;
    severity: 'EXPIRED' | 'H7' | 'H30' | 'H60';
    daysRemaining: number | null;
    href: string;
  }> = [];

  if (hasPermission(PERMISSIONS.FLEET_READ)) {
    for (const v of data.vehicles) {
      const docs: Array<{ label: string; iso: string | null }> = [
        { label: 'STNK', iso: v.stnkExpiresAt },
        { label: 'KIR', iso: v.kirExpiresAt },
        { label: 'Asuransi', iso: v.insuranceExpiresAt },
        { label: 'Commissioning', iso: v.commissioningExpiresAt },
      ];
      for (const doc of docs) {
        const evalRes = evaluateExpiryAlertTier(doc.iso);
        if (evalRes.alertTier) {
          alerts.push({
            id: `veh-${v.id}-${doc.label}`,
            source: 'FLEET',
            title: `${v.hullNumber} · ${doc.label}`,
            detail:
              evalRes.alertTier === 'EXPIRED'
                ? t('Kedaluwarsa', 'Expired')
                : t(`${evalRes.daysRemaining} hari lagi`, `${evalRes.daysRemaining} days left`),
            severity: evalRes.alertTier,
            daysRemaining: evalRes.daysRemaining,
            href: '/fleet',
          });
        }
      }
    }
  }

  if (data.training) {
    const catalogById = new Map(data.training.catalog.map((c) => [c.id, c]));
    for (const row of data.training.rows) {
      for (const [trainingId, rec] of Object.entries(row.recordsByTrainingId)) {
        if (rec.status === 'EXPIRED' || rec.status === 'EXPIRING_SOON') {
          const cat = catalogById.get(trainingId);
          alerts.push({
            id: `trn-${rec.recordId}`,
            source: 'TRAINING',
            title: `${row.fullName} · ${cat?.code ?? 'CERT'}`,
            detail:
              rec.status === 'EXPIRED'
                ? t('Sertifikat Kedaluwarsa', 'Certificate Expired')
                : t(
                    `${rec.daysUntilExpiry ?? 0} hari lagi`,
                    `${rec.daysUntilExpiry ?? 0} days left`,
                  ),
            severity:
              rec.status === 'EXPIRED'
                ? 'EXPIRED'
                : (rec.daysUntilExpiry ?? 30) <= 7
                  ? 'H7'
                  : 'H30',
            daysRemaining: rec.daysUntilExpiry,
            href: '/workforce',
          });
        }
      }
    }
  }

  alerts.sort((a, b) => (a.daysRemaining ?? -999) - (b.daysRemaining ?? -999));

  return (
    <ClayCard className="flex h-full flex-col p-4">
      <WidgetHeader
        title={t('Compliance & Expiry Radar', 'Compliance & Expiry Radar')}
        subtitle={t(
          'Pemantauan STNK/KIR/Commissioning sarana & sertifikat KIMPER/HSE',
          'Vehicle STNK/KIR/Commissioning & KIMPER/HSE certificate alerts',
        )}
        icon={AlertTriangle}
        badge={
          alerts.length > 0 ? (
            <span className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-critical">
              {alerts.length} ALERT
            </span>
          ) : null
        }
      />

      {loading && alerts.length === 0 ? (
        <div className="py-6 text-center text-xs text-mc-text-secondary">
          {t('Memeriksa kepatuhan dokumen...', 'Checking document compliance...')}
        </div>
      ) : alerts.length === 0 ? (
        <div className="flex flex-1 items-center gap-2 rounded-ctrl border border-status-success-border bg-status-success-bg/50 px-3 py-4 text-xs text-status-success">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {t(
              'Tidak ada dokumen sarana atau sertifikat KIMPER yang mendekati kedaluwarsa.',
              'No fleet documents or KIMPER certificates expiring soon.',
            )}
          </span>
        </div>
      ) : (
        <div className="space-y-1.5">
          {alerts.slice(0, 5).map((al) => {
            const isCrit = al.severity === 'EXPIRED' || al.severity === 'H7';
            return (
              <Link
                key={al.id}
                href={al.href}
                className={`flex items-center justify-between gap-2 rounded-ctrl border px-3 py-2 text-xs transition ${
                  isCrit
                    ? 'border-status-critical-border bg-status-critical-bg/50 hover:bg-status-critical-bg/80'
                    : 'border-status-warning-border bg-status-warning-bg/50 hover:bg-status-warning-bg/80'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-mc-text">{al.title}</div>
                  <div className="text-[11px] text-mc-text-secondary">
                    {al.source} · {al.detail}
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-ctrl px-2 py-0.5 font-mono text-[10px] font-bold ${
                    isCrit ? 'text-status-critical' : 'text-status-warning'
                  }`}
                >
                  {al.severity}
                </span>
              </Link>
            );
          })}
        </div>
      )}
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. QUICK_ACTION_TILES                                                      */
/* -------------------------------------------------------------------------- */
function QuickActionTilesWidget({
  hasPermission,
  isMobileLayout,
  t,
}: Pick<WidgetRendererProps, 'hasPermission' | 'isMobileLayout' | 't'>) {
  const tiles = [
    {
      id: 'tile-new-wo',
      href: '/tickets?newWo=1',
      label: t('+ Buat Work Order', '+ New Work Order'),
      sub: t('Lapor kerusakan / job baru', 'Log fault or new job'),
      icon: Plus,
      show: hasPermission(PERMISSIONS.TICKET_CREATE),
      highlight: true,
    },
    {
      id: 'tile-tickets',
      href: '/tickets',
      label: t('FMS Work Orders', 'FMS Work Orders'),
      sub: t('Antrean & approval WO', 'WO queue & approvals'),
      icon: ClipboardList,
      show: hasPermission(PERMISSIONS.TICKET_READ),
    },
    {
      id: 'tile-fleet',
      href: '/fleet',
      label: t('Fleet & P2H', 'Fleet & P2H'),
      sub: t('Inspeksi harian & defect', 'Daily P2H & defects'),
      icon: Truck,
      show: hasPermission(PERMISSIONS.FLEET_READ),
    },
    {
      id: 'tile-monitoring',
      href: '/monitoring',
      label: t('Site Network Map', 'Site Network Map'),
      sub: t('Topologi, ping & clients', 'Topology, ping & clients'),
      icon: Network,
      show: hasPermission(PERMISSIONS.MONITORING_READ),
    },
    {
      id: 'tile-workforce',
      href: '/workforce',
      label: t('Roster & Absensi', 'Roster & Attendance'),
      sub: t('Jadwal shift & clock-in', 'Shift roster & clock-in'),
      icon: CalendarClock,
      show:
        hasPermission(PERMISSIONS.WORKFORCE_READ) ||
        hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW),
    },
    {
      id: 'tile-kpi',
      href: '/kpi',
      label: t('KPI & BI Export', 'KPI & BI Export'),
      sub: t('MTTR, Availability & Excel', 'MTTR, Availability & Excel'),
      icon: BarChart3,
      show: hasPermission(PERMISSIONS.KPI_READ),
    },
    {
      id: 'tile-employees',
      href: '/employees',
      label: t('Employees & Org', 'Employees & Org'),
      sub: t('Direktori & struktur', 'Directory & org chart'),
      icon: Users,
      show:
        hasPermission(PERMISSIONS.EMPLOYEE_READ) ||
        hasPermission(PERMISSIONS.ORG_READ),
    },
    {
      id: 'tile-masters',
      href: '/masters',
      label: t('Operational Masters', 'Operational Masters'),
      sub: t('Equipment & spareparts', 'Equipment & spareparts'),
      icon: Database,
      show: hasPermission(PERMISSIONS.MASTER_READ),
    },
    {
      id: 'tile-pay',
      href: '/compensation',
      label: t('My Compensation', 'My Compensation'),
      sub: t('Estimasi slip & lembur', 'Payslip & overtime'),
      icon: Wallet,
      show: hasPermission(PERMISSIONS.PAYROLL_SELF),
    },
    {
      id: 'tile-rbac',
      href: '/admin/rbac',
      label: t('RBAC Control Center', 'RBAC Control Center'),
      sub: t('Role, user & dashboard', 'Roles, users & dashboard'),
      icon: KeyRound,
      show:
        hasPermission(PERMISSIONS.RBAC_READ) ||
        hasPermission(PERMISSIONS.USER_WRITE),
    },
    {
      id: 'tile-profile',
      href: '/profile',
      label: t('My Profile', 'My Profile'),
      sub: t('Foto, kontak & sandi', 'Avatar, contact & password'),
      icon: UserCircle2,
      show: true,
    },
  ].filter((tile) => tile.show);

  return (
    <ClayCard className="p-4">
      <WidgetHeader
        title={t('Pintasan Cepat Modul', 'Quick Module Shortcuts')}
        subtitle={t(
          'Otomatis menyesuaikan hak akses RBAC aktif Anda',
          'Automatically tailored to your active RBAC permissions',
        )}
        icon={Clock}
      />

      <div
        className={`grid gap-2.5 ${
          isMobileLayout
            ? 'grid-cols-2'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
        }`}
      >
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <Link
              key={tile.id}
              href={tile.href}
              onClick={() => void triggerHaptic('light')}
              className={`group flex min-h-[68px] flex-col justify-between rounded-ctrl border p-3 transition ${
                tile.highlight
                  ? 'tactile-btn-primary border-transparent'
                  : 'border-mc-border bg-mc-secondary/45 hover:border-mc-accent hover:bg-mc-surface'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    tile.highlight ? 'text-white' : 'text-mc-accent'
                  }`}
                  aria-hidden="true"
                />
                <ArrowRight
                  className={`h-3.5 w-3.5 opacity-60 transition group-hover:translate-x-0.5 group-hover:opacity-100 ${
                    tile.highlight ? 'text-white' : 'text-mc-text-secondary'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 min-w-0">
                <div
                  className={`truncate text-xs font-bold ${
                    tile.highlight ? 'text-white' : 'text-mc-text'
                  }`}
                >
                  {tile.label}
                </div>
                <div
                  className={`truncate text-[10.5px] ${
                    tile.highlight ? 'text-white/80' : 'text-mc-text-secondary'
                  }`}
                >
                  {tile.sub}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </ClayCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Shared Mini Metric Pill                                                    */
/* -------------------------------------------------------------------------- */
function MiniMetric({
  label,
  value,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  tone?: 'info' | 'success' | 'warning' | 'critical' | 'neutral';
}) {
  const toneClass: Record<typeof tone, string> = {
    info: 'border-status-info-border bg-status-info-bg/50 text-status-info',
    success: 'border-status-success-border bg-status-success-bg/50 text-status-success',
    warning: 'border-status-warning-border bg-status-warning-bg/50 text-status-warning',
    critical: 'border-status-critical-border bg-status-critical-bg/60 text-status-critical',
    neutral: 'border-mc-border bg-mc-secondary/50 text-mc-text',
  };

  return (
    <div className={`rounded-ctrl border px-2.5 py-2 ${toneClass[tone]}`}>
      <div className="truncate text-[10px] font-semibold uppercase tracking-wide opacity-80">
        {label}
      </div>
      <div className="mt-0.5 font-mono text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}
