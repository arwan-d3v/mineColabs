'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Award,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  FileSpreadsheet,
  Gauge,
  Printer,
  RotateCcw,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  DepartmentDto,
  escapeCsvCell,
  KpiDashboardDto,
  PERMISSIONS,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import { EquipmentStatusBadge } from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { SelectInput } from '@/components/ui/FormControls';
import { ClayCard, Panel } from '@/components/ui/Surface';
import { apiFetch, apiFetchBlob } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

function IndexBar({
  label,
  value,
  tone = 'info',
  suffix = '%',
}: {
  label: string;
  value: number;
  tone?: 'success' | 'info' | 'warning' | 'critical';
  suffix?: string;
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const barColors = {
    success: 'bg-status-success',
    info: 'bg-mc-accent',
    warning: 'bg-status-warning',
    critical: 'bg-status-critical',
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 break-words font-medium text-mc-text">{label}</span>
        <span className="shrink-0 font-mono font-bold text-mc-text tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-ctrl border border-mc-border bg-mc-secondary">
        <div
          className={`h-full transition-all duration-300 ${barColors[tone]}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export default function KpiDashboardPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const { runWithProgress, toast } = useFeedback();
  const router = useRouter();

  const canReadKpi = hasPermission(PERMISSIONS.KPI_READ);

  const [days, setDays] = useState('30');
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [kpi, setKpi] = useState<KpiDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canReadKpi) router.replace('/');
    }
  }, [isLoading, user, canReadKpi, router]);

  const loadKpi = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const qs = new URLSearchParams({ days });
      if (departmentId) qs.set('departmentId', departmentId);

      const [data, depts] = await runWithProgress(
        t('Menghitung indeks performa KPI…', 'Calculating KPI performance indices…'),
        async (setStep) => {
          setStep(45);
          return Promise.all([
            apiFetch<KpiDashboardDto>(`/kpi/dashboard?${qs.toString()}`),
            apiFetch<DepartmentDto[]>('/org/departments').catch(() => [] as DepartmentDto[]),
          ]);
        },
      );
      setKpi(data);
      setDepartments(depts);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load KPI dashboard';
      setError(msg);
      toast({
        tone: 'danger',
        title: t('Gagal memuat laporan KPI', 'Failed to load KPI report'),
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }, [days, departmentId, runWithProgress, toast, t]);

  useEffect(() => {
    if (user && canReadKpi) loadKpi();
  }, [user, canReadKpi, loadKpi]);

  const handleExportCsv = () => {
    if (!kpi) return;
    const headers = [
      'NIK',
      'Employee Name',
      'Department',
      'Position',
      'Work Pattern',
      'Attendance Days',
      'Scheduled Days',
      'Attendance Ratio %',
      'Punctuality %',
      'Tickets Issued',
      'Tickets Completed',
      'Issued Completion %',
      'Redo Jobs Count',
      'Redo Index %',
      'First-Time Fix Rate %',
      'SLA On-Time %',
      'Logged Man-Hours',
      'Wrench Time Utilization %',
      'Training Compliance %',
      'Performance Ratio Index %',
    ];
    const rows = kpi.technicians.map((tech) =>
      [
        tech.employeeCode,
        tech.fullName,
        tech.departmentName ?? '',
        tech.positionTitle ?? '',
        tech.workPattern ?? '',
        tech.attendanceDays,
        tech.scheduledWorkDays,
        tech.attendanceRatioPct,
        tech.punctualityPct,
        tech.ticketsIssued,
        tech.ticketsCompleted,
        tech.completionRatePct,
        tech.redoJobsCount,
        tech.redoIndexPct,
        tech.firstTimeFixRatePct,
        tech.slaOnTimePct,
        tech.loggedManHours,
        tech.wrenchTimeUtilizationPct,
        tech.trainingCompliancePct,
        tech.performanceRatioIndex,
      ].map(escapeCsvCell),
    );
    const csv = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minecolabs_kpi_report_${days}d_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      tone: 'success',
      title: t('CSV Berhasil Diunduh', 'CSV Exported'),
      description: t(
        `Laporan KPI ${days} hari siap dibuka di Excel.`,
        `${days}-day KPI report ready for spreadsheet review.`,
      ),
    });
  };

  const handleExportXlsx = async () => {
    if (!kpi) return;
    try {
      const qs = new URLSearchParams({ days });
      if (departmentId) qs.set('departmentId', departmentId);
      const blob = await runWithProgress(
        t('Menyusun workbook Excel (.xlsx) ber-chart…', 'Building multi-sheet Excel (.xlsx) workbook…'),
        async (setStep) => {
          setStep(50);
          return apiFetchBlob(`/kpi/export/xlsx?${qs.toString()}`);
        },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MineColabs-Executive-KPI-${days}d-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast({
        tone: 'success',
        title: t('Excel (.xlsx) Berhasil Diunduh', 'Excel (.xlsx) Exported'),
        description: t(
          'Berisi 4 sheet (Executive Summary + Chart, Technician Scorecard, Equipment Reliability, WO Breakdown).',
          'Includes 4 sheets (Executive Summary + Chart, Technician Scorecard, Equipment Reliability, WO Breakdown).',
        ),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Ekspor Excel', 'Excel Export Failed'),
        description: err instanceof Error ? err.message : 'Export failed',
      });
    }
  };

  const handleOpenExecutivePrint = () => {
    const qs = new URLSearchParams({ days });
    if (departmentId) qs.set('departmentId', departmentId);
    window.open(`/kpi/print?${qs.toString()}`, '_blank', 'noopener,noreferrer');
  };

  if (isLoading || !user || !canReadKpi) return null;

  const s = kpi?.summary;

  return (
    <AppShell
      breadcrumb="KPI & Performance"
      actions={[
        {
          id: 'kpi-xlsx',
          label: t('Export Excel (.xlsx)', 'Export Excel (.xlsx)'),
          shortLabel: 'Excel',
          icon: FileSpreadsheet,
          variant: 'primary',
          hidden: !hasPermission(PERMISSIONS.KPI_EXPORT),
          primaryMobile: true,
          onClick: () => void handleExportXlsx(),
        },
        {
          id: 'kpi-pdf',
          label: t('PDF Eksekutif & Chart', 'Executive PDF'),
          shortLabel: 'PDF',
          icon: Printer,
          variant: 'secondary',
          hidden: !hasPermission(PERMISSIONS.KPI_EXPORT),
          primaryMobile: true,
          onClick: handleOpenExecutivePrint,
        },
        {
          id: 'kpi-refresh',
          label: t('Muat Ulang', 'Refresh'),
          icon: RotateCcw,
          variant: 'secondary',
          onClick: () => void loadKpi(),
        },
      ]}
    >
      {/* Header & Report Controls (Title stays EN; Sub-content bilingual ID default / EN) */}
      <div
        className={`mb-5 flex flex-col justify-between gap-3 ${
          isMobileLayout ? '' : 'lg:flex-row lg:items-end'
        }`}
      >
        <div className="min-w-0">
          <h1
            className={`font-bold leading-tight tracking-tight text-mc-text ${
              isMobileLayout ? 'text-xl' : 'text-[28px]'
            }`}
          >
            KPI &amp; Operational Performance Report
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary sm:text-sm">
            {t(
              'Indeks rasio performa tim, kehadiran, penyelesaian Work Order, indeks rework, keandalan unit (MTTR/MTBF), utilisasi jam kerja & kepatuhan training.',
              'Performance Ratio Index, Attendance Ratio, Issued Completion, Redo Jobs Index, MTTR/MTBF, Wrench Time & Training Compliance.',
            )}
          </p>
        </div>

        <div
          className={`no-print ${
            isMobileLayout
              ? 'grid w-full grid-cols-2 gap-2'
              : 'flex flex-wrap items-center gap-2'
          }`}
        >
          <SelectInput
            value={days}
            onChange={(e) => setDays(e.target.value)}
            aria-label="Reporting window"
            className={`py-1.5 text-xs ${isMobileLayout ? 'w-full' : 'w-36'}`}
          >
            <option value="7">{t('7 Hari Terakhir', 'Last 7 Days')}</option>
            <option value="14">{t('14 Hari Terakhir', 'Last 14 Days')}</option>
            <option value="30">{t('30 Hari Terakhir', 'Last 30 Days')}</option>
            <option value="90">{t('90 Hari Terakhir', 'Last 90 Days')}</option>
          </SelectInput>

          <SelectInput
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            aria-label="Filter department"
            className={`py-1.5 text-xs ${isMobileLayout ? 'w-full' : 'w-48'}`}
          >
            <option value="">{t('Semua Departemen', 'All Departments')}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </SelectInput>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            disabled={!kpi}
            className={isMobileLayout ? 'w-full' : ''}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('Ekspor CSV', 'Export CSV')}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportXlsx}
            disabled={!kpi}
            className={isMobileLayout ? 'w-full' : ''}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-status-success" aria-hidden="true" />
            <span>{t('Excel (.xlsx)', 'Excel (.xlsx)')}</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenExecutivePrint}
            disabled={!kpi}
            className={isMobileLayout ? 'w-full' : ''}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('PDF Eksekutif & Chart', 'Executive PDF & Charts')}</span>
          </Button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}

      {loading || !kpi || !s ? (
        <div className="space-y-3">
          <div className={`grid gap-3 ${isMobileLayout ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>
            {[1, 2, 3, 4].map((i) => (
              <ClayCard key={i} className="space-y-2 p-4">
                <div className="mc-shimmer h-3 w-24 rounded" />
                <div className="mc-shimmer h-7 w-20 rounded" />
                <div className="mc-shimmer h-3 w-28 rounded" />
              </ClayCard>
            ))}
          </div>
        </div>
      ) : (
        <div className="mc-tab-enter space-y-5">
          {/* ROW 1: Primary 4 Performance Ratio Indices */}
          <section aria-label="Core performance ratio indices">
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              Core Performance Ratio Indices ({kpi.period.days}{' '}
              {t('Hari', 'Days')})
            </h2>
            <div
              className={`grid ${
                isMobileLayout
                  ? 'grid-cols-2 gap-2.5'
                  : 'grid-cols-2 gap-4 lg:grid-cols-4'
              }`}
            >
              <StatCard
                label="Performance Ratio Index"
                value={`${s.performanceRatioIndex}%`}
                sublabel={t('Skor komposit berbobot', 'Weighted composite score')}
                icon={Gauge}
                tone={
                  s.performanceRatioIndex >= 85
                    ? 'success'
                    : s.performanceRatioIndex >= 70
                      ? 'warning'
                      : 'critical'
                }
              />
              <StatCard
                label="Attendance Ratio Index"
                value={`${s.attendanceRatioPct}%`}
                sublabel={t(
                  `Tepat waktu: ${s.punctualityRatePct}%`,
                  `Punctuality: ${s.punctualityRatePct}% on-time`,
                )}
                icon={Users}
                tone={s.attendanceRatioPct >= 90 ? 'success' : 'warning'}
              />
              <StatCard
                label="Issued Completion Index"
                value={`${s.issuedCompletionPct}%`}
                sublabel={t(
                  `${s.completedWorkOrders} / ${s.issuedWorkOrders} WO selesai`,
                  `${s.completedWorkOrders} / ${s.issuedWorkOrders} WOs completed`,
                )}
                icon={CheckCircle2}
                tone="info"
              />
              <StatCard
                label="Redo Jobs Index"
                value={`${s.redoJobsIndexPct}%`}
                sublabel={t(
                  `${s.redoJobsCount} perbaikan ulang · FTFR ${s.firstTimeFixRatePct}%`,
                  `${s.redoJobsCount} reworks · FTFR ${s.firstTimeFixRatePct}%`,
                )}
                icon={RotateCcw}
                tone={
                  s.redoJobsIndexPct <= 10
                    ? 'success'
                    : s.redoJobsIndexPct <= 25
                      ? 'warning'
                      : 'critical'
                }
              />
            </div>
          </section>

          {/* ROW 2: Reliability, SLA, Wrench Time, On-Call & Training */}
          <section aria-label="Reliability and readiness indices">
            <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              Reliability, SLA, Utilization &amp; Compliance Indices
            </h2>
            <div
              className={`grid ${
                isMobileLayout
                  ? 'grid-cols-2 gap-2.5'
                  : 'grid-cols-2 gap-4 lg:grid-cols-4'
              }`}
            >
              <StatCard
                label="MTTR (Active Repair)"
                value={`${s.avgMttrActiveHours}h`}
                sublabel={t(
                  `Rata-rata tunggu: ${s.avgHoldWaitHours}j`,
                  `Avg Hold Wait: ${s.avgHoldWaitHours}h`,
                )}
                icon={Wrench}
                tone="info"
              />
              <StatCard
                label="Fleet Availability"
                value={`${s.fleetAvailabilityPct}%`}
                sublabel={t(
                  `Rata-rata MTBF: ${s.avgMtbfHours}j`,
                  `Avg MTBF: ${s.avgMtbfHours}h`,
                )}
                icon={Activity}
                tone="success"
              />
              <StatCard
                label="SLA On-Time Rate"
                value={`${s.slaOnTimePct}%`}
                sublabel={t(
                  `Utilisasi kerja: ${s.wrenchTimeUtilizationPct}%`,
                  `Wrench Utilization: ${s.wrenchTimeUtilizationPct}%`,
                )}
                icon={Clock}
                tone={s.slaOnTimePct >= 85 ? 'success' : 'warning'}
              />
              <StatCard
                label="Training Compliance"
                value={`${s.trainingCompliancePct}%`}
                sublabel={t(
                  `Respon On-Call: ${s.avgOnCallResponseMin}m (${s.onCallCalloutsCount} panggilan)`,
                  `On-Call Resp: ${s.avgOnCallResponseMin}m (${s.onCallCalloutsCount} calls)`,
                )}
                icon={Award}
                tone={s.trainingCompliancePct >= 90 ? 'success' : 'warning'}
              />
            </div>
          </section>

          {/* Visual Performance Ratio Charts */}
          <div className={`grid gap-4 ${isMobileLayout ? 'grid-cols-1' : 'lg:grid-cols-2 lg:gap-6'}`}>
            <Panel className="p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-mc-text sm:text-base">
                  Performance Ratio Index Breakdown
                </h2>
                <span className="shrink-0 font-mono text-[11px] text-mc-text-secondary">
                  {t('Bobot Komposit', 'Composite Weights')}
                </span>
              </div>
              <div className="space-y-3.5">
                <IndexBar
                  label={t('Rasio Kehadiran (Bobot 20%)', 'Attendance Ratio Index (Weight 20%)')}
                  value={s.attendanceRatioPct}
                  tone={s.attendanceRatioPct >= 90 ? 'success' : 'warning'}
                />
                <IndexBar
                  label={t('Penyelesaian Work Order (Bobot 25%)', 'Issued Work Order Completion Index (Weight 25%)')}
                  value={s.issuedCompletionPct}
                  tone="info"
                />
                <IndexBar
                  label={t('Perbaikan Sekali Jadi / Anti-Redo (Bobot 25%)', 'First-Time Fix Rate / Anti-Redo Index (Weight 25%)')}
                  value={s.firstTimeFixRatePct}
                  tone={s.firstTimeFixRatePct >= 85 ? 'success' : 'warning'}
                />
                <IndexBar
                  label={t('Kepatuhan SLA Tepat Waktu (Bobot 15%)', 'SLA On-Time Compliance (Weight 15%)')}
                  value={s.slaOnTimePct}
                  tone={s.slaOnTimePct >= 85 ? 'success' : 'warning'}
                />
                <IndexBar
                  label={t('Kepatuhan Training Wajib HSE/Teknis (Bobot 15%)', 'Mandatory HSE/Tech Training Compliance (Weight 15%)')}
                  value={s.trainingCompliancePct}
                  tone={s.trainingCompliancePct >= 90 ? 'success' : 'warning'}
                />
                <IndexBar
                  label={t('Indeks Pekerjaan Ulang / Redo (Makin rendah makin baik)', 'Redo / Rework Jobs Index (Lower is Better)')}
                  value={s.redoJobsIndexPct}
                  tone={s.redoJobsIndexPct <= 10 ? 'success' : 'critical'}
                />
              </div>
            </Panel>

            <Panel className="p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-mc-text sm:text-base">
                  Work Order Status Distribution
                </h2>
                <span className="shrink-0 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                  {s.issuedWorkOrders} {t('total diterbitkan', 'total issued')}
                </span>
              </div>
              <div className="space-y-3">
                {kpi.statusBreakdown
                  .filter((b) => b.count > 0)
                  .map((b) => {
                    const pct =
                      s.issuedWorkOrders > 0
                        ? Math.round((b.count / s.issuedWorkOrders) * 100)
                        : 0;
                    return (
                      <div key={b.status} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-mono font-semibold text-mc-text">
                            {b.status.replace(/_/g, ' ')}
                          </span>
                          <span className="font-mono text-mc-text-secondary tabular-nums">
                            {b.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-ctrl bg-mc-secondary">
                          <div
                            className="h-full bg-mc-accent transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </Panel>
          </div>

          {/* Technician Productivity Scorecard (Split: Mobile Clay Cards vs Desktop Table) */}
          {isMobileLayout ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-mc-text">
                  <ShieldCheck className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>Technician Productivity Scorecard</span>
                </h2>
                <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                  {kpi.technicians.length} {t('personel', 'staff')}
                </span>
              </div>
              {kpi.technicians.map((tech) => (
                <ClayCard key={tech.employeeId} className="p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-bold text-mc-accent">
                        {tech.employeeCode}
                      </div>
                      <div className="truncate text-sm font-bold text-mc-text">
                        {tech.fullName}
                      </div>
                      <div className="truncate text-[11px] text-mc-text-secondary">
                        {tech.positionTitle || '—'} · {t('Siklus', 'Cycle')} {tech.workPattern || '5:2'}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-ctrl border px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                        tech.performanceRatioIndex >= 85
                          ? 'border-status-success-border bg-status-success-bg text-status-success'
                          : tech.performanceRatioIndex >= 70
                            ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                            : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                      }`}
                    >
                      {tech.performanceRatioIndex}%
                    </span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-ctrl border border-mc-border bg-mc-secondary/35 p-2 font-mono text-[10px] tabular-nums">
                    <div>
                      <div className="text-mc-text-secondary">{t('Hadir', 'Attend')}</div>
                      <div className="font-bold text-mc-text">{tech.attendanceRatioPct}%</div>
                    </div>
                    <div>
                      <div className="text-mc-text-secondary">{t('WO Selesai', 'WO Done')}</div>
                      <div className="font-bold text-mc-text">
                        {tech.ticketsIssued > 0
                          ? `${tech.ticketsCompleted}/${tech.ticketsIssued} (${tech.completionRatePct}%)`
                          : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-mc-text-secondary">Redo / SLA</div>
                      <div className="font-bold text-mc-text">
                        {tech.ticketsIssued > 0 ? (
                          <>
                            <span className={tech.redoIndexPct === 0 ? 'text-status-success' : 'text-status-critical'}>
                              {tech.redoIndexPct}%
                            </span>{' '}
                            / {tech.ticketsCompleted > 0 ? `${tech.slaOnTimePct}%` : '—'}
                          </>
                        ) : (
                          '—'
                        )}
                      </div>
                    </div>
                  </div>
                </ClayCard>
              ))}
            </section>
          ) : (
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5">
                <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                  <ShieldCheck className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>Technician &amp; Personnel Productivity Scorecard</span>
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                  {kpi.technicians.length}{' '}
                  {t('personel diurutkan berdasarkan Rasio Performa', 'personnel ranked by Performance Ratio Index')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">{t('Karyawan', 'Employee')}</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Kehadiran %', 'Attendance %')}</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Terbit / Selesai', 'Issued / Done')}</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Selesai %', 'Completion %')}</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Indeks Redo', 'Redo Index')}</th>
                      <th className="px-3 py-3 text-right font-semibold">SLA %</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Jam Kerja / Util', 'Man-Hrs / Util')}</th>
                      <th className="px-3 py-3 text-right font-semibold">Training %</th>
                      <th className="px-4 py-3 text-right font-semibold">{t('Rasio Performa', 'Perf Ratio')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {kpi.technicians.map((tech) => (
                      <tr key={tech.employeeId} className="hover:bg-mc-secondary/30">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-mc-accent">
                            {tech.employeeCode}
                          </div>
                          <div className="font-semibold text-mc-text">{tech.fullName}</div>
                          <div className="text-[11px] text-mc-text-secondary">
                            {tech.positionTitle || '—'} · {t('Siklus', 'Cycle')} {tech.workPattern || '5:2'}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          <div className="font-semibold text-mc-text">
                            {tech.attendanceRatioPct}%
                          </div>
                          <div className="text-[10px] text-mc-text-secondary">
                            {tech.attendanceDays}/{tech.scheduledWorkDays}d · {tech.punctualityPct}% OT
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                          {tech.ticketsCompleted} / {tech.ticketsIssued}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-mc-text">
                          {tech.ticketsIssued > 0 ? (
                            `${tech.completionRatePct}%`
                          ) : (
                            <span className="font-normal text-mc-text-secondary">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {tech.ticketsIssued > 0 ? (
                            <>
                              <span
                                className={
                                  tech.redoIndexPct === 0
                                    ? 'font-semibold text-status-success'
                                    : 'font-semibold text-status-critical'
                                }
                              >
                                {tech.redoIndexPct}%
                              </span>
                              <div className="text-[10px] text-mc-text-secondary">
                                {tech.redoJobsCount} redo · FTFR {tech.firstTimeFixRatePct}%
                              </div>
                            </>
                          ) : (
                            <span className="text-mc-text-secondary">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                          {tech.ticketsCompleted > 0 ? (
                            `${tech.slaOnTimePct}%`
                          ) : (
                            <span className="text-mc-text-secondary">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          <div className="font-semibold text-mc-text">{tech.loggedManHours}h</div>
                          <div className="text-[10px] text-mc-text-secondary">
                            {tech.wrenchTimeUtilizationPct}% util
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-mc-text">
                          {tech.trainingCompliancePct}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sm font-bold tabular-nums">
                          <span
                            className={`inline-flex rounded-ctrl border px-2 py-0.5 ${
                              tech.performanceRatioIndex >= 85
                                ? 'border-status-success-border bg-status-success-bg text-status-success'
                                : tech.performanceRatioIndex >= 70
                                  ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                                  : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                            }`}
                          >
                            {tech.performanceRatioIndex}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {/* Equipment Reliability (Split: Mobile Clay Cards vs Desktop Table) */}
          {isMobileLayout ? (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-mc-text">
                  <Cpu className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>Equipment Reliability</span>
                </h2>
                <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                  {kpi.equipment.length} {t('unit dipantau', 'monitored assets')}
                </span>
              </div>
              {kpi.equipment.map((eq) => (
                <ClayCard key={eq.equipmentId} className="p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-bold text-mc-accent">
                        {eq.assetCode}
                      </div>
                      <div className="truncate text-sm font-bold text-mc-text">{eq.name}</div>
                    </div>
                    <EquipmentStatusBadge status={eq.status} />
                  </div>
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-ctrl border border-mc-border bg-mc-secondary/35 p-2 font-mono text-[10px] tabular-nums">
                    <div>
                      <div className="text-mc-text-secondary">MTTR / MTBF</div>
                      <div className="font-bold text-mc-text">
                        {eq.mttrHours}h / {eq.mtbfHours}h
                      </div>
                    </div>
                    <div>
                      <div className="text-mc-text-secondary">WO / Brk</div>
                      <div className="font-bold text-mc-text">
                        {eq.totalTickets} / <span className="text-status-critical">{eq.breakdownCount}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-mc-text-secondary">{t('Kesiapan', 'Avail')}</div>
                      <div className="font-bold text-status-success">{eq.availabilityPct}%</div>
                    </div>
                  </div>
                </ClayCard>
              ))}
            </section>
          ) : (
            <Panel className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5">
                <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                  <Cpu className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>Equipment Reliability (MTTR · MTBF · Availability)</span>
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                  {kpi.equipment.length} {t('unit/aset dipantau', 'monitored assets')}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">{t('Aset / Unit', 'Asset')}</th>
                      <th className="px-3 py-3 font-semibold">Status</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('WO / Breakdown', 'WOs / Breakdowns')}</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Perbaikan Aktif', 'Active Repair')}</th>
                      <th className="px-3 py-3 text-right font-semibold">{t('Waktu Tunggu', 'Hold Wait')}</th>
                      <th className="px-3 py-3 text-right font-semibold">MTTR</th>
                      <th className="px-3 py-3 text-right font-semibold">MTBF</th>
                      <th className="px-4 py-3 text-right font-semibold">{t('Kesiapan Unit', 'Availability')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {kpi.equipment.map((eq) => (
                      <tr key={eq.equipmentId} className="hover:bg-mc-secondary/30">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-mc-accent">{eq.assetCode}</div>
                          <div className="font-semibold text-mc-text">{eq.name}</div>
                        </td>
                        <td className="px-3 py-3">
                          <EquipmentStatusBadge status={eq.status} />
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                          {eq.totalTickets} /{' '}
                          <strong className="text-status-critical">{eq.breakdownCount}</strong>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                          {eq.activeRepairHours}h
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-status-warning">
                          {eq.holdWaitHours}h
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-mc-text">
                          {eq.mttrHours}h
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                          {eq.mtbfHours}h
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-status-success">
                          {eq.availabilityPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </div>
      )}
    </AppShell>
  );
}
