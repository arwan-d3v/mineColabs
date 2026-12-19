'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarCheck2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  LogIn,
  LogOut,
  Phone,
  PhoneCall,
  Plus,
  Printer,
  SlidersHorizontal,
} from 'lucide-react';
import {
  AttendanceStatus,
  LeaveStatus,
  LeaveType,
  ScheduleCategory,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { SelectInput, TextInput } from '@/components/ui/FormControls';
import { InstructionCallout, RosterSkeleton } from '@/components/ui/InstructionCallout';
import { ClayCard } from '@/components/ui/Surface';
import { useI18n } from '@/lib/i18n-context';
import {
  getRosterCellVisual,
  ROSTER_GROUP_META,
  WorkforceViewProps,
} from './workforce-helpers';

/**
 * Dedicated Split-Rendered Mobile Workforce View (PWA & Android/iOS APK optimized)
 * Uses Claymorphic raised cards + Liquid Glass floating bars instead of wide desktop tables.
 */
export default function MobileWorkforceView(props: WorkforceViewProps) {
  const {
    user,
    canWrite,
    canApproveLeave,
    tab,
    setTab,
    loading,
    busy,
    error,
    message,
    employees,
    shifts,
    patterns,
    periods,
    roster,
    leaves,
    attendance,
    onCalls,
    callouts,
    trainingMatrix,
    selectedPeriodId,
    categoryFilter,
    onSelectPeriod,
    onQuickHorizon,
    onCategoryFilterChange,
    onOpenCustomCycleModal,
    onOpenShiftModal,
    onOpenPrintView,
    onOpenPeriodPlanner,
    onToggleKimper,
  } = props;

  // Mobile week stepper (lets users inspect a 30d or 90d closing period 1 week at a time cleanly!)
  const { t } = useI18n();
  const [activeWeekIdx, setActiveWeekIdx] = useState(1);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [showManualAttForm, setShowManualAttForm] = useState(false);

  // Mobile Foreman/SPV+ manual attendance state
  const [manEmpId, setManEmpId] = useState('');
  const [manDate, setManDate] = useState(new Date().toISOString().slice(0, 10));
  const [manShiftCode, setManShiftCode] = useState('');
  const [manClockIn, setManClockIn] = useState('07:00');
  const [manClockOut, setManClockOut] = useState('16:00');
  const [manStatus, setManStatus] = useState<AttendanceStatus>(AttendanceStatus.PRESENT);
  const [manNotes, setManNotes] = useState('');

  // Mobile Assign form state
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignPatternId, setAssignPatternId] = useState('');
  const [assignShiftId, setAssignShiftId] = useState('');
  const [assignOffset, setAssignOffset] = useState('0');

  // Mobile Leave form state
  const [lvType, setLvType] = useState<LeaveType>(LeaveType.ANNUAL);
  const [lvStart, setLvStart] = useState(new Date().toISOString().slice(0, 10));
  const [lvEnd, setLvEnd] = useState(new Date().toISOString().slice(0, 10));
  const [lvReason, setLvReason] = useState('');

  useEffect(() => {
    if (roster && activeWeekIdx > roster.weeks.length) {
      setActiveWeekIdx(1);
    }
  }, [roster, activeWeekIdx]);

  const activeWeek =
    roster?.weeks.find((w) => w.weekIndex === activeWeekIdx) ?? roster?.weeks[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Liquid Glass Segmented Tab Strip */}
      <div
        role="tablist"
        aria-label="Mobile workforce tabs"
        className="glass-surface grid grid-cols-4 gap-1 rounded-[12px] p-1"
      >
        {[
          { key: 'roster' as const, label: 'Roster', icon: CalendarClock },
          { key: 'attendance' as const, label: 'Absen', icon: Clock },
          { key: 'oncall' as const, label: 'On-Call', icon: PhoneCall },
          { key: 'training' as const, label: 'Training', icon: Award },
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
              className={`flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-[9px] px-1 py-1 text-[10px] font-bold transition active:scale-[0.97] ${
                active
                  ? 'tactile-btn-primary'
                  : 'text-mc-text-secondary hover:text-mc-text'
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
          className="rounded-card border border-status-critical-border bg-status-critical-bg px-3.5 py-2.5 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="rounded-card border border-status-success-border bg-status-success-bg px-3.5 py-2.5 text-xs font-medium text-status-success"
        >
          {message}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MOBILE TAB 1: ROSTER, 90-DAY PERIOD & TUTUP BUKU CARDS                */}
      {/* ===================================================================== */}
      {tab === 'roster' && (
        <div key="m-roster" className="mc-tab-enter space-y-3.5">
          <InstructionCallout
            tone="info"
            title={t('Panduan Mobile Roster', 'Mobile Roster Guide')}
            summary={t(
              'Tap kartu tanggal untuk atur shift / Long Shift (LS)',
              'Tap any day chip to assign shift / Long Shift (LS)',
            )}
            steps={[
              {
                label: t('Navigasi Mingguan', 'Weekly Stepper'),
                detail: t(
                  'Gunakan tombol panah Minggu di bawah untuk geser periode 30D/90D tanpa scroll horizontal.',
                  'Use the Week stepper arrows below to browse 30D/90D periods cleanly without horizontal scrolling.',
                ),
              },
              {
                label: t('KIMPER & Peringatan Coverage', 'KIMPER & Coverage Alerts'),
                detail: t(
                  'Tap badge KIMPER untuk sinkron 2 arah ke HSE-KIMPER; tap chip alert merah untuk lompat ke minggu bermasalah.',
                  'Tap the KIMPER badge to sync 2-way with HSE-KIMPER; tap any red alert chip to jump straight to that week.',
                ),
              },
            ]}
          />
          {/* Quick Action Buttons (Foreman / SPV+ & PDF Export) */}
          <div className="space-y-2">
            {canWrite && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onOpenPeriodPlanner({ tab: 'assign' })}
                  className="min-h-[42px] text-xs"
                >
                  <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                  <span>Checklist Shift</span>
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onOpenCustomCycleModal}
                  className="min-h-[42px] text-xs"
                >
                  <Plus className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>Custom 90D / Office</span>
                </Button>
              </div>
            )}
            <div className={`grid gap-2 ${canWrite ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {canWrite && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onOpenShiftModal}
                  className="min-h-[40px] text-xs"
                >
                  <Clock className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  <span>Custom Jam Shift</span>
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={onOpenPrintView}
                className="min-h-[40px] text-xs"
              >
                <Printer className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                <span>Export PNG / PDF</span>
              </Button>
            </div>
          </div>

          {/* Mobile Claymorphic Coverage Alert Banner */}
          {roster && roster.coverageAlertsCount > 0 && (
            <div className="rounded-card border border-status-critical-border bg-status-critical-bg p-3 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-status-critical">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{roster.coverageAlertsCount} Peringatan Coverage Shift</span>
              </div>
              <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
                {roster.coverage
                  .filter((c) => c.alerts.length > 0)
                  .slice(0, 8)
                  .map((c) => {
                    const targetWeek =
                      roster.weeks.find((w) => w.dates.includes(c.date))?.weekIndex ?? 1;
                    return (
                      <button
                        key={c.date}
                        type="button"
                        onClick={() => setActiveWeekIdx(targetWeek)}
                        className="shrink-0 rounded-ctrl border border-status-critical-border bg-mc-surface px-2 py-1 font-mono text-[10px] font-semibold text-status-critical"
                      >
                        {c.date.slice(5)}: {c.alerts[0]}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Period & Schedule Filter Clay Card */}
          <ClayCard className="space-y-3 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-mc-text-secondary">
                Periode Tutup Buku
              </span>
              {canWrite && (
                <button
                  type="button"
                  onClick={() => onOpenPeriodPlanner({ tab: 'periods' })}
                  className="inline-flex items-center gap-1 rounded-ctrl px-2 py-0.5 text-[11px] font-semibold text-mc-accent hover:bg-mc-accent-soft"
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  <span>Custom Periode</span>
                </button>
              )}
            </div>

            <SelectInput
              value={selectedPeriodId}
              onChange={(e) => onSelectPeriod(e.target.value)}
              className="min-h-[40px] text-xs"
            >
              <option value="">Rolling / Quick Horizon</option>
              {periods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.startDate.slice(5, 10)} → {p.endDate.slice(5, 10)})
                </option>
              ))}
            </SelectInput>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { days: 14, label: '14 Hari' },
                { days: 30, label: '30 Hari' },
                { days: 90, label: '90 Hari (13W)' },
              ].map((q) => (
                <button
                  key={q.days}
                  type="button"
                  onClick={() => onQuickHorizon(q.days)}
                  className={`min-h-[34px] rounded-ctrl font-mono text-[11px] font-semibold ${
                    !selectedPeriodId && roster?.totalDays === q.days
                      ? 'tactile-btn-primary'
                      : 'tactile-btn-secondary'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>

            {/* Horizontal Scrollable Category Filter Chips */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { key: 'ALL', label: 'Semua' },
                  { key: ScheduleCategory.FIELD_SHIFT, label: 'Field Shift' },
                  { key: ScheduleCategory.NON_STAFF_OFFICE, label: 'Non-Staff Office' },
                  { key: ScheduleCategory.STAFF_OFFICE, label: 'Staff Office' },
                ] as const
              ).map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => onCategoryFilterChange(c.key)}
                  className={`shrink-0 rounded-ctrl px-3 py-1.5 text-[11px] font-semibold ${
                    categoryFilter === c.key
                      ? 'tactile-btn-primary'
                      : 'clay-chip text-mc-text-secondary'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {canWrite && (
              <button
                type="button"
                onClick={() => setShowAssignForm((v) => !v)}
                className="w-full rounded-ctrl border border-dashed border-mc-border-strong py-1.5 text-[11px] font-semibold text-mc-text-secondary hover:border-mc-accent hover:text-mc-accent"
              >
                {showAssignForm ? '− Tutup Assign Siklus Karyawan' : '+ Assign Siklus Karyawan (5:2, 90D, Non-Staff Office)'}
              </button>
            )}

            {canWrite && showAssignForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!assignEmpId || !assignPatternId || !assignShiftId) return;
                  props
                    .onAssignRoster({
                      employeeId: assignEmpId,
                      patternId: assignPatternId,
                      shiftTemplateId: assignShiftId,
                      cycleOffsetDays: Number(assignOffset) || 0,
                    })
                    .then(() => setShowAssignForm(false));
                }}
                className="space-y-2 border-t border-mc-border pt-3"
              >
                <SelectInput
                  required
                  value={assignEmpId}
                  onChange={(e) => setAssignEmpId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Pilih Karyawan*</option>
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
                  <option value="">Pilih Siklus / Jadwal Office*</option>
                  {patterns.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </SelectInput>
                <div className="grid grid-cols-3 gap-2">
                  <SelectInput
                    required
                    value={assignShiftId}
                    onChange={(e) => setAssignShiftId(e.target.value)}
                    className="col-span-2 text-xs"
                  >
                    <option value="">Shift Dasar*</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} ({s.startTime}-{s.endTime})
                      </option>
                    ))}
                  </SelectInput>
                  <TextInput
                    type="number"
                    min={0}
                    max={90}
                    value={assignOffset}
                    onChange={(e) => setAssignOffset(e.target.value)}
                    placeholder="Offset"
                    className="text-xs tabular-nums"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm" disabled={busy} className="w-full">
                  Simpan Siklus Karyawan
                </Button>
              </form>
            )}
          </ClayCard>

          {/* Week Stepper Strip (for browsing 14D / 30D / 90D effortlessly on phone) */}
          {roster && activeWeek && (
            <div className="glass-surface flex items-center justify-between gap-2 rounded-card px-2.5 py-2">
              <button
                type="button"
                disabled={activeWeek.weekIndex <= 1}
                onClick={() => setActiveWeekIdx((w) => Math.max(1, w - 1))}
                aria-label="Previous week"
                className="tactile-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-ctrl disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="min-w-0 text-center">
                <div className="font-mono text-xs font-bold text-mc-accent">
                  Minggu {activeWeek.weekIndex} dari {roster.weeks.length}
                </div>
                <div className="font-mono text-[10px] text-mc-text-secondary tabular-nums">
                  {activeWeek.startDate} → {activeWeek.endDate}
                </div>
              </div>
              <button
                type="button"
                disabled={activeWeek.weekIndex >= roster.weeks.length}
                onClick={() =>
                  setActiveWeekIdx((w) => Math.min(roster.weeks.length, w + 1))
                }
                aria-label="Next week"
                className="tactile-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-ctrl disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Claymorphic Employee Roster Cards */}
          {loading || !roster ? (
            <RosterSkeleton mobile />
          ) : (
            <div key={`m-wk-${activeWeek?.weekIndex ?? 1}`} className="mc-tab-enter space-y-2.5">
              {roster.rows.map((row) => {
                const grpMeta = ROSTER_GROUP_META[row.rosterGroup];
                const weekCells = activeWeek
                  ? row.days.filter((d) => d.weekIndex === activeWeek.weekIndex)
                  : row.days.slice(0, 7);

                return (
                  <ClayCard key={row.employeeId} className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold ${grpMeta.badgeClass}`}
                          >
                            {grpMeta.code}
                          </span>
                          <span className="font-mono text-xs font-bold text-mc-accent">
                            {row.employeeCode}
                          </span>
                          <button
                            type="button"
                            disabled={!canWrite || busy}
                            onClick={() =>
                              canWrite && onToggleKimper(row.employeeId, !row.hasValidKimper)
                            }
                            className={`rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold ${
                              row.hasValidKimper
                                ? 'border-[#EC4899]/40 bg-[#EC4899]/15 text-[#C026D3] dark:text-[#F0ABFC]'
                                : 'border-mc-border bg-mc-secondary text-mc-text-secondary'
                            }`}
                          >
                            KIMPER: {row.hasValidKimper ? 'Y' : row.kimperStatus === 'EXPIRED' ? 'EXP' : 'N'}
                          </button>
                        </div>
                        <div className="mt-0.5 truncate text-sm font-bold text-mc-text">
                          {row.fullName}
                        </div>
                        <div className="font-mono text-[10px] text-mc-text-secondary">
                          {row.patternLabel}
                          {row.fixedOffWeekdays.length > 0
                            ? ` · OFF ${row.fixedOffWeekdays.map((d) => ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][d]).join('/')}`
                            : ''}
                        </div>
                      </div>
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenPeriodPlanner({
                              tab: 'assign',
                              employeeId: row.employeeId,
                            })
                          }
                          className="tactile-btn-secondary shrink-0 rounded-ctrl px-2.5 py-1.5 text-[11px] font-semibold text-mc-accent"
                        >
                          Atur Shift
                        </button>
                      )}
                    </div>

                    {/* 7-Day Tactile Strip with Mining Counter & Colors */}
                    <div className="mt-3 grid grid-cols-7 gap-1">
                      {weekCells.map((cell) => {
                        const visual = getRosterCellVisual(cell, 'counter');
                        const dayShort = new Date(`${cell.date}T00:00:00Z`).toLocaleDateString(
                          'id-ID',
                          { weekday: 'narrow', timeZone: 'UTC' },
                        );
                        return (
                          <button
                            key={cell.date}
                            type="button"
                            disabled={!canWrite}
                            onClick={() =>
                              canWrite &&
                              onOpenPeriodPlanner({
                                tab: 'assign',
                                employeeId: row.employeeId,
                                preselectDate: cell.date,
                              })
                            }
                            className={`relative flex flex-col items-center rounded-ctrl border px-0.5 py-1.5 text-center transition active:scale-[0.96] ${visual.classes} ${
                              cell.isFatigueWarning ? 'ring-2 ring-status-critical' : ''
                            }`}
                          >
                            <span className="text-[9px] opacity-80">{dayShort}</span>
                            <span className="font-mono text-[10px] font-bold tabular-nums">
                              {cell.date.slice(8)}
                            </span>
                            <span className="mt-0.5 max-w-full truncate font-mono text-[9px] font-extrabold">
                              {visual.label}
                            </span>
                            {cell.isOverride && (
                              <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-current" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </ClayCard>
                );
              })}
            </div>
          )}

          {/* Mobile Leave Requests Section */}
          <ClayCard className="p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-mc-text">
                Pengajuan Cuti ({leaves.length})
              </span>
              <button
                type="button"
                onClick={() => setShowLeaveForm((v) => !v)}
                className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold text-mc-accent"
              >
                {showLeaveForm ? 'Tutup' : '+ Ajukan Cuti'}
              </button>
            </div>

            {showLeaveForm && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  props
                    .onSubmitLeave({
                      leaveType: lvType,
                      startDate: lvStart,
                      endDate: lvEnd,
                      reason: lvReason,
                    })
                    .then(() => {
                      setLvReason('');
                      setShowLeaveForm(false);
                    });
                }}
                className="mt-3 space-y-2 border-t border-mc-border pt-3"
              >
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
                <div className="grid grid-cols-2 gap-2">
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
                </div>
                <TextInput
                  required
                  minLength={3}
                  value={lvReason}
                  onChange={(e) => setLvReason(e.target.value)}
                  placeholder="Alasan / catatan serah terima*"
                  className="text-xs"
                />
                <Button type="submit" variant="primary" size="sm" disabled={busy} className="w-full">
                  Kirim Pengajuan Cuti
                </Button>
              </form>
            )}

            <div className="mt-3 space-y-2">
              {leaves.slice(0, 6).map((lv) => (
                <div
                  key={lv.id}
                  className="rounded-ctrl border border-mc-border bg-mc-secondary/35 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-mc-text">
                      <span className="font-mono text-mc-accent">{lv.employee.employeeCode}</span>{' '}
                      {lv.employee.fullName}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                        lv.status === LeaveStatus.APPROVED
                          ? 'border-status-success-border bg-status-success-bg text-status-success'
                          : lv.status === LeaveStatus.REJECTED
                            ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                            : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                      }`}
                    >
                      {lv.status}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                    {lv.leaveType} · {lv.startDate.slice(0, 10)} → {lv.endDate.slice(0, 10)} ({lv.totalDays}d)
                  </div>
                  <p className="mt-0.5 text-[11px] text-mc-text-secondary">{lv.reason}</p>
                  {canApproveLeave && lv.status === LeaveStatus.PENDING && (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Button
                        variant="success"
                        size="sm"
                        disabled={busy}
                        onClick={() => props.onDecideLeave(lv.id, 'APPROVED')}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busy}
                        onClick={() => props.onDecideLeave(lv.id, 'REJECTED')}
                      >
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ClayCard>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MOBILE TAB 2: HERO CLOCK-IN / CLOCK-OUT & ATTENDANCE FEED             */}
      {/* ===================================================================== */}
      {tab === 'attendance' && (
        <div key="m-att" className="mc-tab-enter space-y-3.5">
          {/* Native-Feel Field Timekeeping Hero Card */}
          <ClayCard className="p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-mc-accent">
              Field Timekeeping · GPS Ready
            </div>
            <div className="mt-1 text-base font-bold text-mc-text">
              {user.fullName}
            </div>
            <div className="font-mono text-xs text-mc-text-secondary tabular-nums">
              {user.employee?.employeeCode ?? 'Operator'} · {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <Button
                variant="success"
                disabled={busy}
                onClick={() => props.onSelfClock('clock-in')}
                className="min-h-[50px] text-sm font-bold"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Masuk</span>
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => props.onSelfClock('clock-out')}
                className="min-h-[50px] text-sm font-bold"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Pulang</span>
              </Button>
            </div>
          </ClayCard>

          {/* Foreman / SPV+ Mobile Custom Jam Masuk & Keluar Entry */}
          {canWrite && (
            <ClayCard className="p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-mc-text">
                  Input / Koreksi Jam Masuk &amp; Keluar
                </span>
                <button
                  type="button"
                  onClick={() => setShowManualAttForm((v) => !v)}
                  className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold text-mc-accent"
                >
                  {showManualAttForm ? 'Tutup' : '+ Input Manual'}
                </button>
              </div>
              {showManualAttForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!manEmpId) return;
                    let clockInAt: string | undefined;
                    let clockOutAt: string | undefined;
                    if (manDate && manClockIn) {
                      const inDt = new Date(`${manDate}T${manClockIn}:00`);
                      clockInAt = inDt.toISOString();
                      if (manClockOut) {
                        const outDt = new Date(`${manDate}T${manClockOut}:00`);
                        if (outDt <= inDt) outDt.setDate(outDt.getDate() + 1);
                        clockOutAt = outDt.toISOString();
                      }
                    }
                    props
                      .onManualAttendance({
                        employeeId: manEmpId,
                        workDate: manDate,
                        shiftCode: manShiftCode || undefined,
                        clockInAt,
                        clockOutAt,
                        status: manStatus,
                        notes: manNotes || undefined,
                      })
                      .then(() => {
                        setManNotes('');
                        setShowManualAttForm(false);
                      });
                  }}
                  className="mt-3 space-y-2 border-t border-mc-border pt-3"
                >
                  <SelectInput
                    required
                    value={manEmpId}
                    onChange={(e) => setManEmpId(e.target.value)}
                    className="text-xs"
                  >
                    <option value="">Pilih Karyawan*</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.employeeCode} — {e.fullName}
                      </option>
                    ))}
                  </SelectInput>
                  <div className="grid grid-cols-2 gap-2">
                    <TextInput
                      type="date"
                      required
                      value={manDate}
                      onChange={(e) => setManDate(e.target.value)}
                      className="text-xs tabular-nums"
                    />
                    <SelectInput
                      value={manShiftCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setManShiftCode(code);
                        const found = shifts.find((s) => s.code === code);
                        if (found) {
                          setManClockIn(found.startTime);
                          setManClockOut(found.endTime);
                        }
                      }}
                      className="text-xs"
                    >
                      <option value="">Shift (Auto)</option>
                      {shifts.map((s) => (
                        <option key={s.id} value={s.code}>
                          {s.code} ({s.startTime}-{s.endTime})
                        </option>
                      ))}
                    </SelectInput>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="mb-0.5 block text-[10px] font-semibold text-mc-text-secondary">
                        Jam Masuk
                      </span>
                      <TextInput
                        type="time"
                        value={manClockIn}
                        onChange={(e) => setManClockIn(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[10px] font-semibold text-mc-text-secondary">
                        Jam Keluar
                      </span>
                      <TextInput
                        type="time"
                        value={manClockOut}
                        onChange={(e) => setManClockOut(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>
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
                    value={manNotes}
                    onChange={(e) => setManNotes(e.target.value)}
                    placeholder="Catatan koreksi absen (opsional)"
                    className="text-xs"
                  />
                  <Button type="submit" variant="primary" size="sm" disabled={busy} className="w-full">
                    Simpan Koreksi Absen
                  </Button>
                </form>
              )}
            </ClayCard>
          )}

          <div className="space-y-2">
            <div className="px-1 text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
              Riwayat Absensi ({attendance.length})
            </div>
            {attendance.map((a) => (
              <ClayCard key={a.id} className="p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-mc-accent">
                      {a.employee.employeeCode}
                    </span>{' '}
                    <span className="font-semibold text-mc-text">{a.employee.fullName}</span>
                  </div>
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                      a.status === AttendanceStatus.PRESENT
                        ? 'border-status-success-border bg-status-success-bg text-status-success'
                        : a.status === AttendanceStatus.LATE
                          ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                          : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                    }`}
                  >
                    {a.status}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-mc-text-secondary tabular-nums">
                  <span>
                    {a.workDate.slice(0, 10)} · {a.shiftCode || '—'}
                  </span>
                  <span className="font-semibold text-mc-text">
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
                      : 'Aktif'}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-mc-text-secondary tabular-nums">
                  <span>Late: {a.lateMinutes}m</span>
                  <span>
                    Kerja: {(a.verifiedWorkHours ?? a.workedMinutes / 60).toFixed(1)}h
                    {a.overtimeMinutes > 0 ? ` (+${(a.overtimeMinutes / 60).toFixed(1)}h OT)` : ''}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 border-t border-mc-border pt-2">
                  {a.isVerifiedBySpv ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2 py-0.5 text-[10px] font-bold text-status-success">
                      Verified SPV/FM{a.verifiedByName ? ` · ${a.verifiedByName.split(' ')[0]}` : ''}
                    </span>
                  ) : (
                    <span className="text-[10px] text-mc-text-secondary">
                      {t('Belum diverifikasi SPV/FM', 'Pending SPV/FM verification')}
                    </span>
                  )}
                  {canWrite && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        props.onVerifyAttendance({
                          id: a.id,
                          verified: !a.isVerifiedBySpv,
                          verifiedWorkHours: !a.isVerifiedBySpv
                            ? a.workedMinutes > 0
                              ? Math.round((a.workedMinutes / 60) * 2) / 2
                              : 8
                            : null,
                        })
                      }
                      className={`rounded-ctrl px-2.5 py-1 text-[10px] font-bold ${
                        a.isVerifiedBySpv
                          ? 'border border-mc-border text-mc-text-secondary'
                          : 'tactile-btn-primary'
                      }`}
                    >
                      {a.isVerifiedBySpv
                        ? t('Batal Verify', 'Undo')
                        : t('Verifikasi SPV/FM', 'Verify SPV/FM')}
                    </button>
                  )}
                </div>
              </ClayCard>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MOBILE TAB 3: ON-CALL STANDBY WITH ONE-TAP DIAL                       */}
      {/* ===================================================================== */}
      {tab === 'oncall' && (
        <div key="m-oncall" className="mc-tab-enter space-y-3">
          <div className="px-1 text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
            Active On-Call Standby ({onCalls.length})
          </div>
          {onCalls.map((oc) => (
            <ClayCard key={oc.id} className="p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-mc-accent">
                      {oc.employee.employeeCode}
                    </span>
                    <span className="rounded border border-status-info-border bg-status-info-bg px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-info">
                      {oc.priorityLevel}
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-mc-text">
                    {oc.employee.fullName}
                  </div>
                  <div className="mt-0.5 font-medium text-mc-text-secondary">
                    {oc.scopeArea}
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                    {new Date(oc.startAt).toLocaleDateString()} → {new Date(oc.endAt).toLocaleDateString()}
                  </div>
                </div>
                {oc.employee.phone && (
                  <a
                    href={`tel:${oc.employee.phone}`}
                    className="tactile-btn-primary inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-card"
                    aria-label={`Call ${oc.employee.fullName}`}
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                )}
              </div>
            </ClayCard>
          ))}

          <div className="px-1 pt-2 text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
            Riwayat Call-Out ({callouts.length})
          </div>
          {callouts.map((co) => (
            <ClayCard key={co.id} className="p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-mc-text">
                  {co.employee.fullName}
                </span>
                <span className="font-mono text-[10px] text-mc-accent tabular-nums">
                  Resp {co.responseMinutes}m · {co.durationMinutes}m
                </span>
              </div>
              <p className="mt-1 text-mc-text-secondary">{co.summary}</p>
            </ClayCard>
          ))}
        </div>
      )}

      {/* ===================================================================== */}
      {/* MOBILE TAB 4: TRAINING COMPLIANCE CARDS                               */}
      {/* ===================================================================== */}
      {tab === 'training' && trainingMatrix && (
        <div key="m-training" className="mc-tab-enter space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <ClayCard className="p-3">
              <div className="text-[10px] font-bold uppercase text-mc-text-secondary">
                Compliance
              </div>
              <div className="mt-0.5 font-mono text-2xl font-bold text-status-success tabular-nums">
                {trainingMatrix.summary.complianceRatePct}%
              </div>
            </ClayCard>
            <ClayCard className="p-3">
              <div className="text-[10px] font-bold uppercase text-mc-text-secondary">
                Expiring / Expired
              </div>
              <div className="mt-0.5 font-mono text-2xl font-bold text-status-warning tabular-nums">
                {trainingMatrix.summary.expiringSoonCount} /{' '}
                <span className="text-status-critical">
                  {trainingMatrix.summary.expiredCount +
                    trainingMatrix.summary.missingMandatoryCount}
                </span>
              </div>
            </ClayCard>
          </div>

          {trainingMatrix.rows.map((row) => (
            <ClayCard key={row.employeeId} className="p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[11px] font-bold text-mc-accent">
                    {row.employeeCode}
                  </div>
                  <div className="text-sm font-bold text-mc-text">{row.fullName}</div>
                </div>
                <span
                  className={`font-mono text-sm font-bold tabular-nums ${
                    row.compliancePct === 100
                      ? 'text-status-success'
                      : row.compliancePct >= 66
                        ? 'text-status-warning'
                        : 'text-status-critical'
                  }`}
                >
                  {row.compliancePct}%
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {trainingMatrix.catalog.map((cat) => {
                  const rec = row.recordsByTrainingId[cat.id];
                  const cls = !rec
                    ? cat.isMandatory
                      ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                      : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                    : rec.status === 'VALID'
                      ? 'border-status-success-border bg-status-success-bg text-status-success'
                      : rec.status === 'EXPIRING_SOON'
                        ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                        : 'border-status-critical-border bg-status-critical-bg text-status-critical';
                  return (
                    <span
                      key={cat.id}
                      className={`rounded-ctrl border px-2 py-0.5 font-mono text-[10px] font-semibold ${cls}`}
                    >
                      {cat.code}: {!rec ? (cat.isMandatory ? 'MISS' : '—') : rec.status === 'EXPIRING_SOON' ? `${rec.daysUntilExpiry}d` : rec.status}
                    </span>
                  );
                })}
              </div>
            </ClayCard>
          ))}
        </div>
      )}
    </div>
  );
}
