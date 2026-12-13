'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  PhoneCall,
  Plus,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  AttendanceLogDto,
  AttendanceStatus,
  EmployeeDto,
  LeaveRequestDto,
  LeaveStatus,
  LeaveType,
  OnCallCalloutDto,
  OnCallScheduleDto,
  PERMISSIONS,
  RosterRowDto,
  ShiftTemplateDto,
  TicketDto,
  TrainingCategory,
  TrainingMatrixResponseDto,
  WorkCyclePatternDto,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type WorkforceTab = 'roster' | 'attendance' | 'oncall' | 'training';

export default function WorkforcePage() {
  const { user, isLoading, hasPermission } = useAuth();
  const router = useRouter();

  const canRead = hasPermission(PERMISSIONS.WORKFORCE_READ);
  const canWrite = hasPermission(PERMISSIONS.WORKFORCE_WRITE);
  const canApproveLeave = hasPermission(PERMISSIONS.WORKFORCE_APPROVE);

  const [tab, setTab] = useState<WorkforceTab>('roster');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Core workforce state
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [shifts, setShifts] = useState<ShiftTemplateDto[]>([]);
  const [patterns, setPatterns] = useState<WorkCyclePatternDto[]>([]);
  const [rosterDates, setRosterDates] = useState<string[]>([]);
  const [rosterRows, setRosterRows] = useState<RosterRowDto[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestDto[]>([]);
  const [attendance, setAttendance] = useState<AttendanceLogDto[]>([]);
  const [onCalls, setOnCalls] = useState<OnCallScheduleDto[]>([]);
  const [callouts, setCallouts] = useState<OnCallCalloutDto[]>([]);
  const [trainingMatrix, setTrainingMatrix] = useState<TrainingMatrixResponseDto | null>(null);
  const [tickets, setTickets] = useState<TicketDto[]>([]);

  // Custom Cycle Modal
  const [showCustomCycleModal, setShowCustomCycleModal] = useState(false);
  const [patCode, setPatCode] = useState('');
  const [patName, setPatName] = useState('');
  const [patWorkDays, setPatWorkDays] = useState('5');
  const [patOffDays, setPatOffDays] = useState('2');
  const [patLeaveWork, setPatLeaveWork] = useState('0');
  const [patLeaveOff, setPatLeaveOff] = useState('0');
  const [patDesc, setPatDesc] = useState('');

  // Assign Roster form
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignPatternId, setAssignPatternId] = useState('');
  const [assignShiftId, setAssignShiftId] = useState('');
  const [assignOffset, setAssignOffset] = useState('0');

  // Leave request form
  const [lvEmpId, setLvEmpId] = useState('');
  const [lvType, setLvType] = useState<LeaveType>(LeaveType.ANNUAL);
  const [lvStart, setLvStart] = useState(new Date().toISOString().slice(0, 10));
  const [lvEnd, setLvEnd] = useState(new Date().toISOString().slice(0, 10));
  const [lvReason, setLvReason] = useState('');

  // Manual attendance form
  const [manEmpId, setManEmpId] = useState('');
  const [manDate, setManDate] = useState(new Date().toISOString().slice(0, 10));
  const [manStatus, setManStatus] = useState<AttendanceStatus>(AttendanceStatus.PRESENT);
  const [manLate, setManLate] = useState('0');
  const [manWorked, setManWorked] = useState('480');
  const [manNotes, setManNotes] = useState('');

  // On-Call schedule & callout forms
  const [ocEmpId, setOcEmpId] = useState('');
  const [ocStart, setOcStart] = useState('');
  const [ocEnd, setOcEnd] = useState('');
  const [ocScope, setOcScope] = useState('');
  const [ocPriority, setOcPriority] = useState('PRIMARY');

  const [coEmpId, setCoEmpId] = useState('');
  const [coTicketId, setCoTicketId] = useState('');
  const [coRespMin, setCoRespMin] = useState('20');
  const [coDurMin, setCoDurMin] = useState('90');
  const [coSummary, setCoSummary] = useState('');

  // Training catalog & record forms
  const [trCode, setTrCode] = useState('');
  const [trName, setTrName] = useState('');
  const [trCat, setTrCat] = useState<TrainingCategory>(TrainingCategory.HSE_MANDATORY);
  const [trValidMonths, setTrValidMonths] = useState('12');
  const [trMandatory, setTrMandatory] = useState(true);

  const [recEmpId, setRecEmpId] = useState('');
  const [recTrainId, setRecTrainId] = useState('');
  const [recCompletedAt, setRecCompletedAt] = useState(new Date().toISOString().slice(0, 10));
  const [recCertNo, setRecCertNo] = useState('');
  const [recProvider, setRecProvider] = useState('');
  const [recScore, setRecScore] = useState('90');

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/');
    }
  }, [isLoading, user, canRead, router]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [emps, sh, pats, ros, lvs, att, ocs, cos, trm, tks] = await Promise.all([
        apiFetch<EmployeeDto[]>('/employees').catch(() => [] as EmployeeDto[]),
        apiFetch<ShiftTemplateDto[]>('/workforce/shifts'),
        apiFetch<WorkCyclePatternDto[]>('/workforce/patterns'),
        apiFetch<{ dates: string[]; rows: RosterRowDto[] }>('/workforce/roster?days=14'),
        apiFetch<LeaveRequestDto[]>('/workforce/leaves'),
        apiFetch<AttendanceLogDto[]>('/workforce/attendance'),
        apiFetch<OnCallScheduleDto[]>('/workforce/on-call'),
        apiFetch<OnCallCalloutDto[]>('/workforce/on-call/callouts'),
        apiFetch<TrainingMatrixResponseDto>('/workforce/training/matrix'),
        apiFetch<TicketDto[]>('/tickets').catch(() => [] as TicketDto[]),
      ]);
      setEmployees(emps);
      setShifts(sh);
      setPatterns(pats);
      setRosterDates(ros.dates);
      setRosterRows(ros.rows);
      setLeaves(lvs);
      setAttendance(att);
      setOnCalls(ocs);
      setCallouts(cos);
      setTrainingMatrix(trm);
      setTickets(tks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workforce data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && canRead) loadAll();
  }, [user, canRead, loadAll]);

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await fn();
      setMessage(successMsg);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSelfClock = async (kind: 'clock-in' | 'clock-out') => {
    let lat: number | undefined;
    let lng: number | undefined;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 }),
        );
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch {
        // GPS optional on desktop without permission
      }
    }
    await runAction(
      async () => {
        await apiFetch(`/workforce/attendance/${kind}`, {
          method: 'POST',
          body: JSON.stringify({ lat, lng }),
        });
      },
      kind === 'clock-in' ? 'Clock-In recorded successfully.' : 'Clock-Out recorded successfully.',
    );
  };

  const handleCreateCustomCycle = async (e: FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      await apiFetch('/workforce/patterns', {
        method: 'POST',
        body: JSON.stringify({
          code: patCode,
          name: patName,
          workDays: Number(patWorkDays),
          offDays: Number(patOffDays),
          leaveCycleWorkDays: Number(patLeaveWork) || 0,
          leaveCycleOffDays: Number(patLeaveOff) || 0,
          isCustom: true,
          description: patDesc || undefined,
        }),
      });
      setShowCustomCycleModal(false);
      setPatCode('');
      setPatName('');
      setPatDesc('');
    }, 'Custom Work & Leave Cycle created.');
  };

  if (isLoading || !user || !canRead) return null;

  return (
    <AppShell breadcrumb="Roster, Attendance & Training">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            Workforce Operations Suite
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            Individual shift &amp; leave cycles (5:2, 6:1, roster, custom), timekeeping attendance, on-call standby, and HSE/technical training matrix
          </p>
        </div>

        {canWrite && (
          <Button variant="primary" size="sm" onClick={() => setShowCustomCycleModal(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Custom Work/Leave Cycle</span>
          </Button>
        )}
      </div>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Workforce modules"
        className="mb-5 flex flex-wrap gap-2 border-b border-mc-border pb-3"
      >
        {[
          { key: 'roster' as const, label: 'Roster & Leave Cycles', icon: CalendarClock },
          { key: 'attendance' as const, label: `Attendance (${attendance.length})`, icon: Clock },
          { key: 'oncall' as const, label: `On-Call & Callouts (${onCalls.length})`, icon: PhoneCall },
          {
            key: 'training' as const,
            label: `Training Matrix (${trainingMatrix?.summary.complianceRatePct ?? 0}%)`,
            icon: Award,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold ${
                active
                  ? 'tactile-btn-primary'
                  : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="mb-4 rounded-ctrl border border-status-success-border bg-status-success-bg px-4 py-3 text-xs font-medium text-status-success"
        >
          {message}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: ROSTER MATRIX, INDIVIDUAL CYCLES & LEAVE APPROVAL              */}
      {/* ===================================================================== */}
      {tab === 'roster' && (
        <div className="space-y-6">
          {/* Assign Individual Employee Roster */}
          {canWrite && (
            <Panel className="p-4">
              <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                Assign Individual Work Cycle &amp; Shift (Supports Different Patterns per Person)
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!assignEmpId || !assignPatternId || !assignShiftId) return;
                  runAction(
                    () =>
                      apiFetch('/workforce/roster/assign', {
                        method: 'POST',
                        body: JSON.stringify({
                          employeeId: assignEmpId,
                          patternId: assignPatternId,
                          shiftTemplateId: assignShiftId,
                          cycleOffsetDays: Number(assignOffset) || 0,
                        }),
                      }).then(() => undefined),
                    'Employee roster cycle updated.',
                  );
                }}
                className="grid gap-2.5 sm:grid-cols-5"
              >
                <SelectInput
                  required
                  value={assignEmpId}
                  onChange={(e) => setAssignEmpId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Employee*</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
                </SelectInput>
                <SelectInput
                  required
                  value={assignPatternId}
                  onChange={(e) => setAssignPatternId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Work / Leave Cycle*</option>
                  {patterns.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </SelectInput>
                <SelectInput
                  required
                  value={assignShiftId}
                  onChange={(e) => setAssignShiftId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Shift Template*</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} ({s.startTime}-{s.endTime})
                    </option>
                  ))}
                </SelectInput>
                <TextInput
                  type="number"
                  min={0}
                  max={60}
                  value={assignOffset}
                  onChange={(e) => setAssignOffset(e.target.value)}
                  placeholder="Cycle Offset Days"
                  title="Staggered off-day offset in days"
                  className="text-xs tabular-nums"
                />
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  Assign Cycle
                </Button>
              </form>
            </Panel>
          )}

          {/* 14-Day Dynamic Roster Calendar Matrix */}
          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <h2 className="text-sm font-semibold text-mc-text">
                14-Day Rolling Shift &amp; Roster Calendar
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span className="rounded-ctrl border border-status-info-border bg-status-info-bg px-2 py-0.5 text-status-info">
                  WORK
                </span>
                <span className="rounded-ctrl border border-status-neutral-border bg-status-neutral-bg px-2 py-0.5 text-status-neutral">
                  OFF
                </span>
                <span className="rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 text-status-warning">
                  ROSTER / LEAVE
                </span>
                <span className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 text-status-critical">
                  OC = On-Call
                </span>
              </div>
            </div>

            {loading ? (
              <div className="p-8 text-center text-sm text-mc-text-secondary">
                Computing roster schedule...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 text-mc-text-secondary">
                    <tr>
                      <th className="sticky left-0 z-10 min-w-[190px] bg-mc-secondary px-3 py-2.5 font-semibold">
                        Employee &amp; Cycle
                      </th>
                      {rosterDates.map((d) => (
                        <th
                          key={d}
                          className="min-w-[64px] px-1.5 py-2.5 text-center font-mono tabular-nums"
                        >
                          <div>{d.slice(5)}</div>
                          <div className="text-[10px] font-normal">
                            {new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', {
                              weekday: 'short',
                              timeZone: 'UTC',
                            })}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {rosterRows.map((row) => (
                      <tr key={row.employeeId} className="hover:bg-mc-secondary/30">
                        <td className="sticky left-0 z-10 border-r border-mc-border bg-mc-surface px-3 py-2">
                          <div className="font-mono font-bold text-mc-accent tabular-nums">
                            {row.employeeCode}
                          </div>
                          <div className="font-semibold text-mc-text">{row.fullName}</div>
                          <div className="font-mono text-[10px] text-mc-text-secondary">
                            {row.patternLabel}
                          </div>
                        </td>
                        {row.days.map((cell) => {
                          let cellClasses =
                            'bg-status-neutral-bg text-status-neutral border-status-neutral-border';
                          let label = 'OFF';
                          if (cell.dayType === 'WORK') {
                            cellClasses =
                              'bg-status-info-bg text-status-info border-status-info-border';
                            label = cell.shiftCode?.replace('SHIFT_', '') ?? 'WORK';
                          } else if (cell.dayType === 'ROSTER_LEAVE') {
                            cellClasses =
                              'bg-status-warning-bg text-status-warning border-status-warning-border';
                            label = 'R-LV';
                          } else if (cell.dayType === 'LEAVE') {
                            cellClasses =
                              'bg-status-warning-bg text-status-warning border-status-warning-border';
                            label = cell.leaveType === LeaveType.SICK ? 'SICK' : 'LEAVE';
                          }
                          return (
                            <td key={cell.date} className="p-1 text-center">
                              <div
                                title={`${row.fullName} · ${cell.date} · ${cell.dayType} ${cell.shiftTime ?? ''}${cell.isOnCall ? ' (ON-CALL)' : ''}`}
                                className={`rounded-ctrl border px-1 py-1 font-mono text-[10px] font-semibold ${cellClasses}`}
                              >
                                <div>{label}</div>
                                {cell.isOnCall && (
                                  <div className="mt-0.5 text-[9px] font-bold text-status-critical">
                                    OC
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {/* Leave Requests & Approval */}
          <Panel className="overflow-hidden">
            <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <h2 className="text-sm font-semibold text-mc-text">
                Leave &amp; Field Break Requests ({leaves.length})
              </h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(async () => {
                  await apiFetch('/workforce/leaves', {
                    method: 'POST',
                    body: JSON.stringify({
                      employeeId: lvEmpId || undefined,
                      leaveType: lvType,
                      startDate: lvStart,
                      endDate: lvEnd,
                      reason: lvReason,
                    }),
                  });
                  setLvReason('');
                }, 'Leave request submitted.');
              }}
              className="grid gap-2 border-b border-mc-border bg-mc-secondary/25 p-4 sm:grid-cols-6"
            >
              <SelectInput
                value={lvEmpId}
                onChange={(e) => setLvEmpId(e.target.value)}
                className="text-xs"
              >
                <option value="">Self ({user.employee?.employeeCode || user.fullName})</option>
                {canWrite &&
                  employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
              </SelectInput>
              <SelectInput
                value={lvType}
                onChange={(e) => setLvType(e.target.value as LeaveType)}
                className="text-xs"
              >
                {Object.values(LeaveType).map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </SelectInput>
              <TextInput
                type="date"
                required
                value={lvStart}
                onChange={(e) => setLvStart(e.target.value)}
                className="text-xs tabular-nums"
              />
              <TextInput
                type="date"
                required
                value={lvEnd}
                onChange={(e) => setLvEnd(e.target.value)}
                className="text-xs tabular-nums"
              />
              <TextInput
                required
                minLength={3}
                value={lvReason}
                onChange={(e) => setLvReason(e.target.value)}
                placeholder="Reason / handover note*"
                className="text-xs"
              />
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                Submit Leave
              </Button>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Employee</th>
                    <th className="px-4 py-2.5 font-semibold">Type &amp; Dates</th>
                    <th className="px-4 py-2.5 font-semibold">Reason</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    {canApproveLeave && (
                      <th className="px-4 py-2.5 text-right font-semibold">Decision</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border">
                  {leaves.map((lv) => (
                    <tr key={lv.id} className="hover:bg-mc-secondary/30">
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold text-mc-accent">
                          {lv.employee.employeeCode}
                        </span>{' '}
                        <span className="font-semibold text-mc-text">
                          {lv.employee.fullName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-mc-text">
                        {lv.leaveType} · {lv.startDate.slice(0, 10)} → {lv.endDate.slice(0, 10)} (
                        {lv.totalDays}d)
                      </td>
                      <td className="px-4 py-2.5 text-mc-text-secondary">{lv.reason}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${
                            lv.status === LeaveStatus.APPROVED
                              ? 'border-status-success-border bg-status-success-bg text-status-success'
                              : lv.status === LeaveStatus.REJECTED
                                ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                                : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                          }`}
                        >
                          {lv.status}
                        </span>
                      </td>
                      {canApproveLeave && (
                        <td className="px-4 py-2.5 text-right">
                          {lv.status === LeaveStatus.PENDING ? (
                            <div className="inline-flex gap-1.5">
                              <Button
                                variant="success"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(`/workforce/leaves/${lv.id}/decide`, {
                                        method: 'POST',
                                        body: JSON.stringify({ status: LeaveStatus.APPROVED }),
                                      }).then(() => undefined),
                                    'Leave request approved.',
                                  )
                                }
                                className="px-2 py-1 text-[11px]"
                              >
                                Approve
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () =>
                                      apiFetch(`/workforce/leaves/${lv.id}/decide`, {
                                        method: 'POST',
                                        body: JSON.stringify({ status: LeaveStatus.REJECTED }),
                                      }).then(() => undefined),
                                    'Leave request rejected.',
                                  )
                                }
                                className="px-2 py-1 text-[11px]"
                              >
                                Reject
                              </Button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-mc-text-secondary">
                              {lv.approver?.fullName || '—'}
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ATTENDANCE (JAM MASUK / JAM PULANG)                            */}
      {/* ===================================================================== */}
      {tab === 'attendance' && (
        <div className="space-y-6">
          {/* Self Clock-In / Clock-Out Tactile Panel */}
          <ClayCard className="p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Live Timekeeping — Jam Masuk &amp; Jam Pulang
                </div>
                <div className="mt-1 text-lg font-bold text-mc-text">
                  {user.fullName}{' '}
                  {user.employee?.employeeCode && (
                    <span className="font-mono text-sm text-mc-accent">
                      ({user.employee.employeeCode})
                    </span>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-xs text-mc-text-secondary tabular-nums">
                  Date: {new Date().toLocaleDateString()} · Auto-captures shift late minutes, worked hours, overtime &amp; optional GPS
                </div>
              </div>

              <div className="flex gap-2.5">
                <Button
                  variant="success"
                  disabled={busy}
                  onClick={() => handleSelfClock('clock-in')}
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Clock In (Masuk)</span>
                </Button>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => handleSelfClock('clock-out')}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Clock Out (Pulang)</span>
                </Button>
              </div>
            </div>
          </ClayCard>

          {/* Manual HR/Supervisor Attendance Entry */}
          {canWrite && (
            <Panel className="p-4">
              <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                Supervisor / HR Manual Attendance Entry &amp; Correction
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!manEmpId) return;
                  runAction(async () => {
                    await apiFetch('/workforce/attendance/manual', {
                      method: 'POST',
                      body: JSON.stringify({
                        employeeId: manEmpId,
                        workDate: manDate,
                        status: manStatus,
                        lateMinutes: Number(manLate) || 0,
                        workedMinutes: Number(manWorked) || 0,
                        notes: manNotes || undefined,
                      }),
                    });
                    setManNotes('');
                  }, 'Manual attendance record saved.');
                }}
                className="grid gap-2 sm:grid-cols-6"
              >
                <SelectInput
                  required
                  value={manEmpId}
                  onChange={(e) => setManEmpId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Employee*</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
                </SelectInput>
                <TextInput
                  type="date"
                  required
                  value={manDate}
                  onChange={(e) => setManDate(e.target.value)}
                  className="text-xs tabular-nums"
                />
                <SelectInput
                  value={manStatus}
                  onChange={(e) => setManStatus(e.target.value as AttendanceStatus)}
                  className="text-xs"
                >
                  {Object.values(AttendanceStatus).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </SelectInput>
                <TextInput
                  type="number"
                  min={0}
                  value={manLate}
                  onChange={(e) => setManLate(e.target.value)}
                  placeholder="Late (min)"
                  title="Late minutes"
                  className="text-xs tabular-nums"
                />
                <TextInput
                  type="number"
                  min={0}
                  value={manWorked}
                  onChange={(e) => setManWorked(e.target.value)}
                  placeholder="Worked (min)"
                  title="Worked minutes"
                  className="text-xs tabular-nums"
                />
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  Save Log
                </Button>
              </form>
            </Panel>
          )}

          {/* Attendance Log Table */}
          <Panel className="overflow-hidden">
            <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <h2 className="text-sm font-semibold text-mc-text">
                Attendance Records (Last 14 Days)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Date</th>
                    <th className="px-4 py-2.5 font-semibold">Employee</th>
                    <th className="px-4 py-2.5 font-semibold">Shift</th>
                    <th className="px-4 py-2.5 font-semibold">Clock In / Out</th>
                    <th className="px-4 py-2.5 font-semibold">Late</th>
                    <th className="px-4 py-2.5 font-semibold">Worked / OT</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border">
                  {attendance.map((a) => (
                    <tr key={a.id} className="hover:bg-mc-secondary/30">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-mc-text">
                        {a.workDate.slice(0, 10)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="font-mono font-bold text-mc-accent">
                          {a.employee.employeeCode}
                        </span>{' '}
                        <span className="font-semibold text-mc-text">
                          {a.employee.fullName}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-mc-text-secondary">
                        {a.shiftCode || '—'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-mc-text">
                        {a.clockInAt
                          ? new Date(a.clockInAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}{' '}
                        →{' '}
                        {a.clockOutAt
                          ? new Date(a.clockOutAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Active'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-status-warning">
                        {a.lateMinutes > 0 ? `${a.lateMinutes}m` : '0m'}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-mc-text">
                        {(a.workedMinutes / 60).toFixed(1)}h
                        {a.overtimeMinutes > 0 && (
                          <span className="ml-1 text-mc-accent">
                            (+{(a.overtimeMinutes / 60).toFixed(1)}h OT)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`inline-flex rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${
                            a.status === AttendanceStatus.PRESENT
                              ? 'border-status-success-border bg-status-success-bg text-status-success'
                              : a.status === AttendanceStatus.LATE
                                ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                                : a.status === AttendanceStatus.ABSENT
                                  ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                                  : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                          }`}
                        >
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ON-CALL STANDBY & CALL-OUTS                                    */}
      {/* ===================================================================== */}
      {tab === 'oncall' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel className="overflow-hidden">
            <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <h2 className="text-sm font-semibold text-mc-text">
                Active On-Call Standby Roster ({onCalls.length})
              </h2>
            </div>

            {canWrite && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!ocEmpId || !ocStart || !ocEnd || !ocScope) return;
                  runAction(async () => {
                    await apiFetch('/workforce/on-call', {
                      method: 'POST',
                      body: JSON.stringify({
                        employeeId: ocEmpId,
                        startAt: new Date(ocStart).toISOString(),
                        endAt: new Date(ocEnd).toISOString(),
                        scopeArea: ocScope,
                        priorityLevel: ocPriority,
                      }),
                    });
                    setOcScope('');
                  }, 'On-call schedule added.');
                }}
                className="grid gap-2 border-b border-mc-border bg-mc-secondary/25 p-4 sm:grid-cols-2"
              >
                <SelectInput
                  required
                  value={ocEmpId}
                  onChange={(e) => setOcEmpId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Select Employee*</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
                </SelectInput>
                <SelectInput
                  value={ocPriority}
                  onChange={(e) => setOcPriority(e.target.value)}
                  className="text-xs"
                >
                  <option value="PRIMARY">PRIMARY</option>
                  <option value="BACKUP">BACKUP</option>
                </SelectInput>
                <TextInput
                  type="datetime-local"
                  required
                  value={ocStart}
                  onChange={(e) => setOcStart(e.target.value)}
                  className="text-xs"
                />
                <TextInput
                  type="datetime-local"
                  required
                  value={ocEnd}
                  onChange={(e) => setOcEnd(e.target.value)}
                  className="text-xs"
                />
                <TextInput
                  required
                  value={ocScope}
                  onChange={(e) => setOcScope(e.target.value)}
                  placeholder="Coverage Scope (e.g. Plant Electrical)"
                  className="text-xs"
                />
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  Add On-Call Slot
                </Button>
              </form>
            )}

            <div className="divide-y divide-mc-border">
              {onCalls.map((oc) => (
                <div key={oc.id} className="flex items-start justify-between gap-2 p-4 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-mc-accent">
                        {oc.employee.employeeCode}
                      </span>
                      <span className="font-semibold text-mc-text">
                        {oc.employee.fullName}
                      </span>
                      <span className="rounded-ctrl border border-status-info-border bg-status-info-bg px-1.5 py-0.5 font-mono text-[10px] font-semibold text-status-info">
                        {oc.priorityLevel}
                      </span>
                    </div>
                    <div className="mt-1 font-medium text-mc-text">{oc.scopeArea}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                      {new Date(oc.startAt).toLocaleString()} → {new Date(oc.endAt).toLocaleString()}
                    </div>
                    {oc.employee.phone && (
                      <div className="mt-0.5 font-mono text-[11px] text-mc-text-secondary">
                        Tel: {oc.employee.phone}
                      </div>
                    )}
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          () =>
                            apiFetch(`/workforce/on-call/${oc.id}`, {
                              method: 'DELETE',
                            }).then(() => undefined),
                          'On-call schedule removed.',
                        )
                      }
                      aria-label="Remove on-call slot"
                      className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <h2 className="text-sm font-semibold text-mc-text">
                Emergency Call-Out History ({callouts.length})
              </h2>
            </div>

            {canWrite && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!coEmpId || !coSummary) return;
                  runAction(async () => {
                    await apiFetch('/workforce/on-call/callouts', {
                      method: 'POST',
                      body: JSON.stringify({
                        employeeId: coEmpId,
                        ticketId: coTicketId || undefined,
                        responseMinutes: Number(coRespMin) || 0,
                        durationMinutes: Number(coDurMin) || 0,
                        summary: coSummary,
                      }),
                    });
                    setCoSummary('');
                  }, 'On-call callout logged.');
                }}
                className="grid gap-2 border-b border-mc-border bg-mc-secondary/25 p-4 sm:grid-cols-2"
              >
                <SelectInput
                  required
                  value={coEmpId}
                  onChange={(e) => setCoEmpId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Responding Employee*</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
                </SelectInput>
                <SelectInput
                  value={coTicketId}
                  onChange={(e) => setCoTicketId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Link Work Order (optional)</option>
                  {tickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.title}
                    </option>
                  ))}
                </SelectInput>
                <TextInput
                  type="number"
                  min={0}
                  value={coRespMin}
                  onChange={(e) => setCoRespMin(e.target.value)}
                  placeholder="Response (min)"
                  className="text-xs tabular-nums"
                />
                <TextInput
                  type="number"
                  min={0}
                  value={coDurMin}
                  onChange={(e) => setCoDurMin(e.target.value)}
                  placeholder="Duration (min)"
                  className="text-xs tabular-nums"
                />
                <TextInput
                  required
                  value={coSummary}
                  onChange={(e) => setCoSummary(e.target.value)}
                  placeholder="Call-out summary*"
                  className="text-xs"
                />
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  Log Call-Out
                </Button>
              </form>
            )}

            <div className="divide-y divide-mc-border">
              {callouts.map((co) => (
                <div key={co.id} className="p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-mc-accent">
                        {co.employee.employeeCode}
                      </span>{' '}
                      <span className="font-semibold text-mc-text">
                        {co.employee.fullName}
                      </span>
                      {co.ticket && (
                        <span className="ml-2 font-mono text-[11px] font-semibold text-mc-accent">
                          [{co.ticket.code}]
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                      Resp: <strong>{co.responseMinutes}m</strong> · Dur:{' '}
                      <strong>{co.durationMinutes}m</strong>
                    </span>
                  </div>
                  <p className="mt-1 text-mc-text-secondary">{co.summary}</p>
                  <div className="mt-1 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                    {new Date(co.calledAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: TRAINING & CERTIFICATION COMPLIANCE MATRIX                     */}
      {/* ===================================================================== */}
      {tab === 'training' && trainingMatrix && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              label="Training Compliance"
              value={`${trainingMatrix.summary.complianceRatePct}%`}
              sublabel="Mandatory permits valid"
              icon={CheckCircle2}
              tone="success"
            />
            <StatCard
              label="Valid Certificates"
              value={trainingMatrix.summary.validCount}
              icon={Award}
              tone="info"
            />
            <StatCard
              label="Expiring <= 30 Days"
              value={trainingMatrix.summary.expiringSoonCount}
              icon={AlertTriangle}
              tone="warning"
            />
            <StatCard
              label="Expired / Missing"
              value={
                trainingMatrix.summary.expiredCount +
                trainingMatrix.summary.missingMandatoryCount
              }
              sublabel={`${trainingMatrix.summary.expiredCount} expired · ${trainingMatrix.summary.missingMandatoryCount} missing`}
              icon={ShieldAlert}
              tone="critical"
            />
          </div>

          {canWrite && (
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Record employee certificate */}
              <Panel className="p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Record Employee Training / Certificate
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!recEmpId || !recTrainId) return;
                    runAction(async () => {
                      await apiFetch('/workforce/training/records', {
                        method: 'POST',
                        body: JSON.stringify({
                          employeeId: recEmpId,
                          trainingId: recTrainId,
                          completedAt: recCompletedAt,
                          certificateNo: recCertNo || undefined,
                          provider: recProvider || undefined,
                          score: Number(recScore) || undefined,
                        }),
                      });
                      setRecCertNo('');
                    }, 'Training certificate recorded.');
                  }}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  <SelectInput
                    required
                    value={recEmpId}
                    onChange={(e) => setRecEmpId(e.target.value)}
                    className="text-xs"
                  >
                    <option value="">Employee*</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.employeeCode} — {e.fullName}
                      </option>
                    ))}
                  </SelectInput>
                  <SelectInput
                    required
                    value={recTrainId}
                    onChange={(e) => setRecTrainId(e.target.value)}
                    className="text-xs"
                  >
                    <option value="">Training Program*</option>
                    {trainingMatrix.catalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name}
                      </option>
                    ))}
                  </SelectInput>
                  <TextInput
                    type="date"
                    required
                    value={recCompletedAt}
                    onChange={(e) => setRecCompletedAt(e.target.value)}
                    className="text-xs tabular-nums"
                  />
                  <TextInput
                    value={recCertNo}
                    onChange={(e) => setRecCertNo(e.target.value)}
                    placeholder="Certificate No."
                    className="font-mono text-xs"
                  />
                  <TextInput
                    value={recProvider}
                    onChange={(e) => setRecProvider(e.target.value)}
                    placeholder="Provider / Trainer"
                    className="text-xs"
                  />
                  <div className="flex gap-2">
                    <TextInput
                      type="number"
                      min={0}
                      max={100}
                      value={recScore}
                      onChange={(e) => setRecScore(e.target.value)}
                      placeholder="Score"
                      className="w-20 text-xs tabular-nums"
                    />
                    <Button type="submit" variant="primary" size="sm" disabled={busy} className="flex-1">
                      Save Cert
                    </Button>
                  </div>
                </form>
              </Panel>

              {/* Add training catalog item */}
              <Panel className="p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Add Training Program to Catalog
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(async () => {
                      await apiFetch('/workforce/training/catalog', {
                        method: 'POST',
                        body: JSON.stringify({
                          code: trCode,
                          name: trName,
                          category: trCat,
                          validityMonths: Number(trValidMonths) || 12,
                          isMandatory: trMandatory,
                        }),
                      });
                      setTrCode('');
                      setTrName('');
                    }, 'Training catalog item added.');
                  }}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  <TextInput
                    required
                    value={trCode}
                    onChange={(e) => setTrCode(e.target.value)}
                    placeholder="Code (HSE-CONFINED)"
                    className="font-mono text-xs"
                  />
                  <TextInput
                    required
                    value={trName}
                    onChange={(e) => setTrName(e.target.value)}
                    placeholder="Training Name*"
                    className="text-xs"
                  />
                  <SelectInput
                    value={trCat}
                    onChange={(e) => setTrCat(e.target.value as TrainingCategory)}
                    className="text-xs"
                  >
                    {Object.values(TrainingCategory).map((tc) => (
                      <option key={tc} value={tc}>
                        {tc}
                      </option>
                    ))}
                  </SelectInput>
                  <TextInput
                    type="number"
                    min={0}
                    max={120}
                    value={trValidMonths}
                    onChange={(e) => setTrValidMonths(e.target.value)}
                    placeholder="Validity (months)"
                    className="text-xs tabular-nums"
                  />
                  <label className="flex items-center gap-2 text-xs font-medium text-mc-text">
                    <input
                      type="checkbox"
                      checked={trMandatory}
                      onChange={(e) => setTrMandatory(e.target.checked)}
                      className="h-4 w-4 accent-[var(--mc-accent)]"
                    />
                    Mandatory for Compliance KPI
                  </label>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    Add Program
                  </Button>
                </form>
              </Panel>
            </div>
          )}

          {/* Dense Opaque Employee x Training Compliance Matrix */}
          <Panel className="overflow-hidden">
            <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <h2 className="text-sm font-semibold text-mc-text">
                Employee Competency &amp; Permit Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mc-border bg-mc-secondary/70 text-mc-text-secondary">
                  <tr>
                    <th className="min-w-[190px] px-4 py-3 font-semibold">Employee</th>
                    <th className="px-3 py-3 text-center font-semibold">Compliance</th>
                    {trainingMatrix.catalog.map((cat) => (
                      <th key={cat.id} className="min-w-[120px] px-3 py-3 text-center">
                        <div className="font-mono font-bold text-mc-text">{cat.code}</div>
                        <div className="text-[10px] font-normal text-mc-text-secondary">
                          {cat.isMandatory ? 'Mandatory' : 'Optional'} · {cat.validityMonths}m
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border">
                  {trainingMatrix.rows.map((row) => (
                    <tr key={row.employeeId} className="hover:bg-mc-secondary/30">
                      <td className="px-4 py-2.5">
                        <div className="font-mono font-bold text-mc-accent">
                          {row.employeeCode}
                        </div>
                        <div className="font-semibold text-mc-text">{row.fullName}</div>
                        <div className="text-[11px] text-mc-text-secondary">
                          {row.positionTitle || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-bold tabular-nums">
                        <span
                          className={
                            row.compliancePct === 100
                              ? 'text-status-success'
                              : row.compliancePct >= 66
                                ? 'text-status-warning'
                                : 'text-status-critical'
                          }
                        >
                          {row.compliancePct}%
                        </span>
                      </td>
                      {trainingMatrix.catalog.map((cat) => {
                        const rec = row.recordsByTrainingId[cat.id];
                        if (!rec) {
                          return (
                            <td key={cat.id} className="px-3 py-2.5 text-center">
                              <span
                                className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 text-[10px] font-semibold ${
                                  cat.isMandatory
                                    ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                                    : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                                }`}
                              >
                                <XCircle className="h-3 w-3" aria-hidden="true" />
                                {cat.isMandatory ? 'MISSING' : '—'}
                              </span>
                            </td>
                          );
                        }
                        const styles =
                          rec.status === 'VALID'
                            ? 'border-status-success-border bg-status-success-bg text-status-success'
                            : rec.status === 'EXPIRING_SOON'
                              ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                              : 'border-status-critical-border bg-status-critical-bg text-status-critical';
                        return (
                          <td key={cat.id} className="px-3 py-2.5 text-center">
                            <div
                              title={`Cert: ${rec.certificateNo ?? 'N/A'} · Expires: ${rec.expiresAt?.slice(0, 10) ?? 'No expiry'}`}
                              className={`inline-flex flex-col items-center rounded-ctrl border px-2 py-1 text-[10px] font-semibold ${styles}`}
                            >
                              <span>
                                {rec.status === 'EXPIRING_SOON' ? 'EXPIRING' : rec.status}
                              </span>
                              {rec.daysUntilExpiry !== null && (
                                <span className="font-mono text-[9px] tabular-nums">
                                  {rec.daysUntilExpiry >= 0
                                    ? `${rec.daysUntilExpiry}d left`
                                    : `${Math.abs(rec.daysUntilExpiry)}d ago`}
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {/* Liquid Glass Modal: Create Custom Work Cycle & Leave Cycle */}
      <GlassModal
        open={showCustomCycleModal}
        onClose={() => setShowCustomCycleModal(false)}
        title="Create Manual Custom Work & Leave Cycle"
        subtitle="Define any custom shift pattern (e.g. 10:4, 14:7) and optional roster field-break leave cycle (e.g. 42 on : 14 leave)"
      >
        <form onSubmit={handleCreateCustomCycle} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="cp-code">Pattern Code*</FieldLabel>
              <TextInput
                id="cp-code"
                required
                value={patCode}
                onChange={(e) => setPatCode(e.target.value)}
                placeholder="CUSTOM-10-4"
                className="font-mono"
              />
            </div>
            <div>
              <FieldLabel htmlFor="cp-name">Pattern Name*</FieldLabel>
              <TextInput
                id="cp-name"
                required
                value={patName}
                onChange={(e) => setPatName(e.target.value)}
                placeholder="Custom 10 Work : 4 Off"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="cp-wd">Work Days (per cycle)*</FieldLabel>
              <TextInput
                id="cp-wd"
                type="number"
                min={1}
                max={90}
                required
                value={patWorkDays}
                onChange={(e) => setPatWorkDays(e.target.value)}
                className="tabular-nums"
              />
            </div>
            <div>
              <FieldLabel htmlFor="cp-od">Off Days (per cycle)*</FieldLabel>
              <TextInput
                id="cp-od"
                type="number"
                min={0}
                max={60}
                required
                value={patOffDays}
                onChange={(e) => setPatOffDays(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="rounded-card border border-mc-border bg-mc-secondary/45 p-3">
            <div className="mb-2 text-xs font-semibold text-mc-text">
              Optional Roster Leave Cycle (Field Break — set 0 if not applicable)
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="cp-lw">On-Site Days (e.g. 42)</FieldLabel>
                <TextInput
                  id="cp-lw"
                  type="number"
                  min={0}
                  max={180}
                  value={patLeaveWork}
                  onChange={(e) => setPatLeaveWork(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="cp-lo">Roster Leave Days (e.g. 14)</FieldLabel>
                <TextInput
                  id="cp-lo"
                  type="number"
                  min={0}
                  max={90}
                  value={patLeaveOff}
                  onChange={(e) => setPatLeaveOff(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="cp-desc">Description</FieldLabel>
            <TextInput
              id="cp-desc"
              value={patDesc}
              onChange={(e) => setPatDesc(e.target.value)}
              placeholder="Optional notes on crew rotation..."
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-mc-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowCustomCycleModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Save Custom Cycle
            </Button>
          </div>
        </form>
      </GlassModal>
    </AppShell>
  );
}
