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
  Gauge,
  Printer,
  RotateCcw,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  DepartmentDto,
  KpiDashboardDto,
  PERMISSIONS,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import { EquipmentStatusBadge } from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { SelectInput } from '@/components/ui/FormControls';
import { Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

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
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-mc-text">{label}</span>
        <span className="font-mono font-bold text-mc-text tabular-nums">
          {value}
          {suffix}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-ctrl border border-mc-border bg-mc-secondary">
        <div
          className={`h-full transition-all ${barColors[tone]}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export default function KpiDashboardPage() {
  const { user, isLoading, hasPermission } = useAuth();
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

      const [data, depts] = await Promise.all([
        apiFetch<KpiDashboardDto>(`/kpi/dashboard?${qs.toString()}`),
        apiFetch<DepartmentDto[]>('/org/departments').catch(() => [] as DepartmentDto[]),
      ]);
      setKpi(data);
      setDepartments(depts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load KPI dashboard');
    } finally {
      setLoading(false);
    }
  }, [days, departmentId]);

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
    const rows = kpi.technicians.map((t) => [
      t.employeeCode,
      `"${t.fullName}"`,
      `"${t.departmentName ?? ''}"`,
      `"${t.positionTitle ?? ''}"`,
      `"${t.workPattern ?? ''}"`,
      t.attendanceDays,
      t.scheduledWorkDays,
      t.attendanceRatioPct,
      t.punctualityPct,
      t.ticketsIssued,
      t.ticketsCompleted,
      t.completionRatePct,
      t.redoJobsCount,
      t.redoIndexPct,
      t.firstTimeFixRatePct,
      t.slaOnTimePct,
      t.loggedManHours,
      t.wrenchTimeUtilizationPct,
      t.trainingCompliancePct,
      t.performanceRatioIndex,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minecolabs_kpi_report_${days}d_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !user || !canReadKpi) return null;

  const s = kpi?.summary;

  return (
    <AppShell breadcrumb="KPI & Performance">
      {/* Header & Report Controls */}
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            KPI &amp; Operational Performance Report
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            Performance Ratio Index, Attendance Ratio, Issued Completion, Redo Jobs Index, MTTR/MTBF, Wrench Time &amp; Training Compliance
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <SelectInput
            value={days}
            onChange={(e) => setDays(e.target.value)}
            aria-label="Reporting window"
            className="w-36 py-1.5 text-xs"
          >
            <option value="7">Last 7 Days</option>
            <option value="14">Last 14 Days</option>
            <option value="30">Last 30 Days</option>
            <option value="90">Last 90 Days</option>
          </SelectInput>

          <SelectInput
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            aria-label="Filter department"
            className="w-48 py-1.5 text-xs"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.code} — {d.name}
              </option>
            ))}
          </SelectInput>

          <Button variant="secondary" size="sm" onClick={handleExportCsv} disabled={!kpi}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>

          <Button variant="primary" size="sm" onClick={() => window.print()} disabled={!kpi}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Report</span>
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
        <Panel className="p-8 text-center text-sm text-mc-text-secondary">
          Calculating KPI performance indices...
        </Panel>
      ) : (
        <div className="space-y-6">
          {/* ROW 1: Primary 4 Performance Ratio Indices */}
          <section aria-label="Core performance ratio indices">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              Core Performance Ratio Indices ({kpi.period.days}-Day Window)
            </h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard
                label="Performance Ratio Index"
                value={`${s.performanceRatioIndex}%`}
                sublabel="Weighted composite score"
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
                sublabel={`Punctuality: ${s.punctualityRatePct}% on-time`}
                icon={Users}
                tone={s.attendanceRatioPct >= 90 ? 'success' : 'warning'}
              />
              <StatCard
                label="Issued Completion Index"
                value={`${s.issuedCompletionPct}%`}
                sublabel={`${s.completedWorkOrders} / ${s.issuedWorkOrders} WOs completed`}
                icon={CheckCircle2}
                tone="info"
              />
              <StatCard
                label="Redo Jobs Index"
                value={`${s.redoJobsIndexPct}%`}
                sublabel={`${s.redoJobsCount} reworks · FTFR ${s.firstTimeFixRatePct}%`}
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
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              Reliability, SLA, Utilization &amp; Compliance Indices
            </h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard
                label="MTTR (Active Repair)"
                value={`${s.avgMttrActiveHours}h`}
                sublabel={`Avg Hold Wait: ${s.avgHoldWaitHours}h`}
                icon={Wrench}
                tone="info"
              />
              <StatCard
                label="Fleet Availability"
                value={`${s.fleetAvailabilityPct}%`}
                sublabel={`Avg MTBF: ${s.avgMtbfHours}h`}
                icon={Activity}
                tone="success"
              />
              <StatCard
                label="SLA On-Time Rate"
                value={`${s.slaOnTimePct}%`}
                sublabel={`Wrench Utilization: ${s.wrenchTimeUtilizationPct}%`}
                icon={Clock}
                tone={s.slaOnTimePct >= 85 ? 'success' : 'warning'}
              />
              <StatCard
                label="Training Compliance"
                value={`${s.trainingCompliancePct}%`}
                sublabel={`On-Call Resp: ${s.avgOnCallResponseMin}m (${s.onCallCalloutsCount} calls)`}
                icon={Award}
                tone={s.trainingCompliancePct >= 90 ? 'success' : 'warning'}
              />
            </div>
          </section>

          {/* Visual Performance Ratio Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Panel className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-mc-text">
                  Performance Ratio Index Breakdown
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary">
                  Composite Weights
                </span>
              </div>
              <div className="space-y-3.5">
                <IndexBar
                  label="Attendance Ratio Index (Weight 20%)"
                  value={s.attendanceRatioPct}
                  tone={s.attendanceRatioPct >= 90 ? 'success' : 'warning'}
                />
                <IndexBar
                  label="Issued Work Order Completion Index (Weight 25%)"
                  value={s.issuedCompletionPct}
                  tone="info"
                />
                <IndexBar
                  label="First-Time Fix Rate / Anti-Redo Index (Weight 25%)"
                  value={s.firstTimeFixRatePct}
                  tone={s.firstTimeFixRatePct >= 85 ? 'success' : 'warning'}
                />
                <IndexBar
                  label="SLA On-Time Compliance (Weight 15%)"
                  value={s.slaOnTimePct}
                  tone={s.slaOnTimePct >= 85 ? 'success' : 'warning'}
                />
                <IndexBar
                  label="Mandatory HSE/Tech Training Compliance (Weight 15%)"
                  value={s.trainingCompliancePct}
                  tone={s.trainingCompliancePct >= 90 ? 'success' : 'warning'}
                />
                <IndexBar
                  label="Redo / Rework Jobs Index (Lower is Better)"
                  value={s.redoJobsIndexPct}
                  tone={s.redoJobsIndexPct <= 10 ? 'success' : 'critical'}
                />
              </div>
            </Panel>

            <Panel className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-mc-text">
                  Work Order Status Distribution
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                  {s.issuedWorkOrders} total issued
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
                            className="h-full bg-mc-accent"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            </Panel>
          </div>

          {/* Technician Productivity Scorecard Table */}
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                <ShieldCheck className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <span>Technician &amp; Personnel Productivity Scorecard</span>
              </h2>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                {kpi.technicians.length} personnel ranked by Performance Ratio Index
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Employee</th>
                    <th className="px-3 py-3 text-right font-semibold">Attendance %</th>
                    <th className="px-3 py-3 text-right font-semibold">Issued / Done</th>
                    <th className="px-3 py-3 text-right font-semibold">Completion %</th>
                    <th className="px-3 py-3 text-right font-semibold">Redo Index</th>
                    <th className="px-3 py-3 text-right font-semibold">SLA %</th>
                    <th className="px-3 py-3 text-right font-semibold">Man-Hrs / Util</th>
                    <th className="px-3 py-3 text-right font-semibold">Training %</th>
                    <th className="px-4 py-3 text-right font-semibold">Perf Ratio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border">
                  {kpi.technicians.map((t) => (
                    <tr key={t.employeeId} className="hover:bg-mc-secondary/30">
                      <td className="px-4 py-3">
                        <div className="font-mono font-bold text-mc-accent">
                          {t.employeeCode}
                        </div>
                        <div className="font-semibold text-mc-text">{t.fullName}</div>
                        <div className="text-[11px] text-mc-text-secondary">
                          {t.positionTitle || '—'} · Cycle {t.workPattern || '5:2'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-mc-text">
                          {t.attendanceRatioPct}%
                        </div>
                        <div className="text-[10px] text-mc-text-secondary">
                          {t.attendanceDays}/{t.scheduledWorkDays}d · {t.punctualityPct}% OT
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                        {t.ticketsCompleted} / {t.ticketsIssued}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-mc-text">
                        {t.completionRatePct}%
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <span
                          className={
                            t.redoIndexPct === 0
                              ? 'font-semibold text-status-success'
                              : 'font-semibold text-status-critical'
                          }
                        >
                          {t.redoIndexPct}%
                        </span>
                        <div className="text-[10px] text-mc-text-secondary">
                          {t.redoJobsCount} redo · FTFR {t.firstTimeFixRatePct}%
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-mc-text">
                        {t.slaOnTimePct}%
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-mc-text">{t.loggedManHours}h</div>
                        <div className="text-[10px] text-mc-text-secondary">
                          {t.wrenchTimeUtilizationPct}% util
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-mc-text">
                        {t.trainingCompliancePct}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-bold tabular-nums">
                        <span
                          className={`inline-flex rounded-ctrl border px-2 py-0.5 ${
                            t.performanceRatioIndex >= 85
                              ? 'border-status-success-border bg-status-success-bg text-status-success'
                              : t.performanceRatioIndex >= 70
                                ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                                : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                          }`}
                        >
                          {t.performanceRatioIndex}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Equipment Reliability (MTTR / MTBF / Availability) */}
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                <Cpu className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <span>Equipment Reliability (MTTR · MTBF · Availability)</span>
              </h2>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                {kpi.equipment.length} monitored assets
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Asset</th>
                    <th className="px-3 py-3 font-semibold">Status</th>
                    <th className="px-3 py-3 text-right font-semibold">WOs / Breakdowns</th>
                    <th className="px-3 py-3 text-right font-semibold">Active Repair</th>
                    <th className="px-3 py-3 text-right font-semibold">Hold Wait</th>
                    <th className="px-3 py-3 text-right font-semibold">MTTR</th>
                    <th className="px-3 py-3 text-right font-semibold">MTBF</th>
                    <th className="px-4 py-3 text-right font-semibold">Availability</th>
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
        </div>
      )}
    </AppShell>
  );
}
