'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CalendarCheck2,
  CalendarClock,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  Paintbrush,
  PhoneCall,
  Plus,
  Printer,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  AttendanceStatus,
  LeaveStatus,
  LeaveType,
  RosterPositionGroup,
  ScheduleCategory,
  TrainingCategory,
} from '@minecolabs/shared';
import { StatCard } from '@/components/data/StatCard';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { InstructionCallout, RosterSkeleton } from '@/components/ui/InstructionCallout';
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import {
  getRosterCellVisual,
  QuickPaintBrush,
  ROSTER_GROUP_META,
  ROSTER_LEGEND_ITEMS,
  SCHEDULE_CATEGORY_META,
  WEEKDAY_OPTIONS,
  WorkforceViewProps,
} from './workforce-helpers';

export default function DesktopWorkforceView(props: WorkforceViewProps) {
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
    tickets,
    selectedPeriodId,
    customFrom,
    customTo,
    categoryFilter,
    onSelectPeriod,
    onApplyCustomRange,
    onQuickHorizon,
    onCategoryFilterChange,
    onOpenCustomCycleModal,
    onOpenShiftModal,
    onOpenPrintView,
    onOpenPeriodPlanner,
    onToggleKimper,
    onQuickPaintCell,
  } = props;

  // Local range inputs
  const [rangeFrom, setRangeFrom] = useState(customFrom);
  const [rangeTo, setRangeTo] = useState(customTo);

  // Matrix Display Mode (Counter 1..60/1..90 vs Shift Code) & Quick-Paint Brush
  const { toast } = useFeedback();
  const { t } = useI18n();
  const [displayMode, setDisplayMode] = useState<'counter' | 'shift'>('counter');
  const [brush, setBrush] = useState<QuickPaintBrush>('INSPECT');

  // Event handling: Escape exits active Quick-Paint brush mode cleanly
  useEffect(() => {
    if (brush === 'INSPECT') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBrush('INSPECT');
        toast({
          tone: 'info',
          title: 'Quick-Paint Dimatikan',
          description: 'Kembali ke mode klik Checklist Dialog.',
          durationMs: 2600,
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [brush, toast]);

  // Assign Roster Profile form (Mining Operational Roster fields)
  const [assignEmpId, setAssignEmpId] = useState('');
  const [assignGroup, setAssignGroup] = useState<RosterPositionGroup>(RosterPositionGroup.NST);
  const [assignPatternId, setAssignPatternId] = useState('');
  const [assignShiftId, setAssignShiftId] = useState('');
  const [assignMaxDays, setAssignMaxDays] = useState('90');
  const [assignRrDays, setAssignRrDays] = useState('14');
  const [assignInitialDay, setAssignInitialDay] = useState('1');
  const [assignFixedOff, setAssignFixedOff] = useState<string>('');
  const [assignUseOtw, setAssignUseOtw] = useState(false);
  const [assignUseOs, setAssignUseOs] = useState(false);

  // Leave form
  const [lvEmpId, setLvEmpId] = useState('');
  const [lvType, setLvType] = useState<LeaveType>(LeaveType.ANNUAL);
  const [lvStart, setLvStart] = useState(new Date().toISOString().slice(0, 10));
  const [lvEnd, setLvEnd] = useState(new Date().toISOString().slice(0, 10));
  const [lvReason, setLvReason] = useState('');

  // Manual attendance form (Foreman / SPV+ custom jam masuk & jam keluar)
  const [manEmpId, setManEmpId] = useState('');
  const [manDate, setManDate] = useState(new Date().toISOString().slice(0, 10));
  const [manShiftCode, setManShiftCode] = useState('');
  const [manClockIn, setManClockIn] = useState('07:00');
  const [manClockOut, setManClockOut] = useState('16:00');
  const [manStatus, setManStatus] = useState<AttendanceStatus>(AttendanceStatus.PRESENT);
  const [manLate, setManLate] = useState('0');
  const [manWorked, setManWorked] = useState('');
  const [manNotes, setManNotes] = useState('');

  // Foreman/SPV Actual Attendance Verification Modal state
  const [verifyTargetId, setVerifyTargetId] = useState<string | null>(null);
  const [verifyHours, setVerifyHours] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const verifyTarget = attendance.find((a) => a.id === verifyTargetId) || null;

  // On-call forms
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

  // Training forms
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

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            Workforce Operations Suite
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            {t(
              'Siklus 60/90 hari (SPV/FM & NST), checklist rotasi per minggu, periode tutup buku custom, jadwal Non-Staff Office, Long Shift pengawasan, absensi, on-call & training matrix.',
              '60/90-day mining cycles (SPV/FM & NST), weekly shift rotation checklist, custom closing book periods, Non-Staff Office schedules, supervisory Long Shift, attendance, on-call & training matrix.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={onOpenPrintView}>
            <Printer className="h-4 w-4 text-mc-accent" aria-hidden="true" />
            <span>Export HD PNG / PDF</span>
          </Button>
          {canWrite && (
            <>
              <Button variant="secondary" size="sm" onClick={onOpenShiftModal}>
                <Clock className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <span>Custom Jam Shift</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpenPeriodPlanner({ tab: 'assign' })}
              >
                <CalendarCheck2 className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <span>Checklist Shift / Tutup Buku</span>
              </Button>
              <Button variant="primary" size="sm" onClick={onOpenCustomCycleModal}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Create Custom Cycle</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Workforce modules"
        className="mb-5 flex flex-wrap gap-2 border-b border-mc-border pb-3"
      >
        {[
          { key: 'roster' as const, label: 'Roster, Tutup Buku & Cycles', icon: CalendarClock },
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
      {/* TAB 1: ROSTER MATRIX, TUTUP BUKU PERIOD & INDIVIDUAL CYCLES           */}
      {/* ===================================================================== */}
      {tab === 'roster' && (
        <div key="tab-roster" className="mc-tab-enter space-y-6">
          {/* Operational Instruction & Safety Rules Guide */}
          <InstructionCallout
            tone="info"
            title={t(
              'Panduan Operasional & Aturan K3 Roster',
              'Roster Operations & K3 Safety Guidelines',
            )}
            summary={t(
              "Klik 'Lihat Panduan' untuk tata cara Counter 1–60/1–90, Fixed OFF, Long Shift (LS) & Sinkron KIMPER",
              "Click 'Show Guide' for Day 1–60/1–90 Counter, Fixed OFF, Long Shift (LS) & KIMPER Sync rules",
            )}
            steps={[
              {
                label: t('Siklus Counter & Reset RR', 'Counter Cycle & RR Reset'),
                detail: t(
                  'SPV/FM berjalan Day 1–60, NST Day 1–90 (termasuk hari NS, LS & OFF mingguan). Sel otomatis berubah oranye H-7 menjelang RR dan reset ke 1 setelah RR/OS.',
                  'SPV/FM runs Day 1–60, NST Day 1–90 (counting NS, LS & weekly OFF days). Cells turn orange 7 days before RR and reset to Day 1 after RR/OS.',
                ),
              },
              {
                label: t('Fixed Weekly OFF & Fatigue Guard', 'Fixed Weekly OFF & Fatigue Guard'),
                detail: t(
                  'Hari OFF mingguan tetap otomatis berlaku di minggu DS maupun NS. Jika NS langsung bertemu DS/LS tanpa jeda OFF, sistem memunculkan pop-up peringatan K3.',
                  'Fixed weekly OFF applies across both DS and NS weeks. Direct NS to DS/LS transitions without an OFF rest day trigger a K3 Fatigue confirmation warning.',
                ),
              },
              {
                label: t('Custom Long Shift (LS) & Quick-Paint', 'Custom Long Shift (LS) & Quick-Paint'),
                detail: t(
                  'Pilih kuas LS/NS/OFF/OTW/RR/OS di atas matriks untuk klik cepat (tekan Esc untuk keluar), atau gunakan Checklist per minggu/hari.',
                  'Select an LS/NS/OFF/OTW/RR/OS brush above the matrix for one-click painting (press Esc to exit), or use the per-week/day Checklist.',
                ),
              },
              {
                label: t('Sinkron KIMPER & Coverage Alert', 'KIMPER Sync & Coverage Alerts'),
                detail: t(
                  'Checkbox KIMPER tersinkron 2 arah ke HSE-KIMPER Training Matrix. Perhatikan sorot merah pada footer jika PENGAWAS = 0 atau KIMPER = 0.',
                  'The KIMPER checkbox syncs 2-way with HSE-KIMPER in the Training Matrix. Watch red alerts in the footer whenever PENGAWAS = 0 or KIMPER = 0.',
                ),
              },
            ]}
          />

          {/* Floating Frosted Glass Active Quick-Paint Mode Indicator */}
          {canWrite && brush !== 'INSPECT' && (
            <div
              role="status"
              className="frosted-dialog mc-toast-in fixed bottom-6 right-6 z-40 flex items-center gap-3 rounded-[14px] border-mc-accent/50 px-4 py-2.5 text-xs"
            >
              <Paintbrush className="h-4 w-4 text-mc-accent" aria-hidden="true" />
              <div>
                <div className="font-bold text-mc-text">
                  Mode Quick-Paint Aktif: <span className="font-mono text-mc-accent">{brush}</span>
                </div>
                <div className="text-[10px] text-mc-text-secondary">
                  Klik sel tanggal untuk langsung ubah · Tekan <kbd className="rounded border border-mc-border px-1 font-mono">Esc</kbd> untuk selesai
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBrush('INSPECT')}
                aria-label="Keluar mode Quick-Paint"
                className="tactile-btn-secondary inline-flex h-7 w-7 items-center justify-center rounded-ctrl text-mc-text-secondary"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {/* Closing Period (Periode Tutup Buku) & Schedule Filter Control Card */}
          <ClayCard className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-mc-text">
                  <CalendarRange className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>Periode Tutup Buku:</span>
                </span>
                <SelectInput
                  value={selectedPeriodId}
                  onChange={(e) => onSelectPeriod(e.target.value)}
                  className="w-auto min-w-[230px] py-1.5 text-xs"
                >
                  <option value="">Custom Range / Rolling View</option>
                  {periods.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.startDate.slice(5, 10)} → {p.endDate.slice(5, 10)})
                    </option>
                  ))}
                </SelectInput>
                <div className="flex items-center gap-1">
                  {[
                    { days: 14, label: '14D' },
                    { days: 30, label: '30D (1 Bln)' },
                    { days: 90, label: '90D (13W)' },
                  ].map((q) => (
                    <button
                      key={q.days}
                      type="button"
                      onClick={() => onQuickHorizon(q.days)}
                      className={`rounded-ctrl px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
                        !selectedPeriodId && roster?.totalDays === q.days
                          ? 'tactile-btn-primary'
                          : 'tactile-btn-secondary'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Date Range Picker */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (rangeFrom && rangeTo) onApplyCustomRange(rangeFrom, rangeTo);
                }}
                className="flex flex-wrap items-center gap-1.5"
              >
                <TextInput
                  type="date"
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  className="w-auto py-1 text-xs tabular-nums"
                />
                <span className="text-xs text-mc-text-secondary">→</span>
                <TextInput
                  type="date"
                  value={rangeTo}
                  onChange={(e) => setRangeTo(e.target.value)}
                  className="w-auto py-1 text-xs tabular-nums"
                />
                <Button type="submit" variant="secondary" size="sm">
                  Terapkan
                </Button>
                {canWrite && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onOpenPeriodPlanner({ tab: 'periods' })}
                    title="Kelola periode tutup buku"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Kelola Periode</span>
                  </Button>
                )}
              </form>
            </div>

            {/* Schedule Category Filter Bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-mc-border pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Jadwal:
                </span>
                {(
                  [
                    { key: 'ALL', label: 'Semua Jadwal' },
                    { key: ScheduleCategory.FIELD_SHIFT, label: 'Field Rotating Shift' },
                    { key: ScheduleCategory.NON_STAFF_OFFICE, label: 'Non-Staff Office' },
                    { key: ScheduleCategory.STAFF_OFFICE, label: 'Staff Office' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onCategoryFilterChange(item.key)}
                    className={`rounded-ctrl px-2.5 py-1 text-[11px] font-semibold transition ${
                      categoryFilter === item.key
                        ? 'tactile-btn-primary'
                        : 'tactile-btn-secondary text-mc-text-secondary'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                {roster
                  ? `Menampilkan ${roster.rows.length} karyawan · ${roster.totalDays} hari (${roster.weeks.length} minggu)`
                  : 'Memuat roster...'}
              </div>
            </div>
          </ClayCard>

          {/* Assign Individual Employee Roster Profile (SPV/FM 60d, NST 90d, Fixed Weekly OFF, OTW/OS) */}
          {canWrite && (
            <Panel className="p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Profil Roster Karyawan (SPV/FM 1–60d · NST 1–90d · Fixed Weekly OFF · OTW/OS)
                </span>
                <span className="text-[11px] text-mc-text-secondary">
                  Hari OFF mingguan tetap berlaku di minggu DS maupun NS (bisa di-override saat mendesak)
                </span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!assignEmpId || !assignPatternId || !assignShiftId) return;
                  props.onAssignRoster({
                    employeeId: assignEmpId,
                    patternId: assignPatternId,
                    shiftTemplateId: assignShiftId,
                    cycleOffsetDays: 0,
                    rosterGroup: assignGroup,
                    maxOnSiteDays: Number(assignMaxDays) || 90,
                    rrDays: Number(assignRrDays) || 14,
                    initialDayCounter: Number(assignInitialDay) || 1,
                    fixedOffWeekdays: assignFixedOff === '' ? [] : [Number(assignFixedOff)],
                    useOtwDay: assignUseOtw,
                    useOsDay: assignUseOs,
                  });
                }}
                className="space-y-2.5"
              >
                <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  <SelectInput
                    required
                    value={assignEmpId}
                    onChange={(e) => {
                      const eid = e.target.value;
                      setAssignEmpId(eid);
                      const existing = roster?.rows.find((r) => r.employeeId === eid);
                      if (existing) {
                        setAssignGroup(existing.rosterGroup);
                        setAssignMaxDays(String(existing.maxOnSiteDays));
                        setAssignRrDays(String(existing.rrDays));
                        setAssignUseOtw(existing.useOtwDay);
                        setAssignUseOs(existing.useOsDay);
                        setAssignFixedOff(
                          existing.fixedOffWeekdays.length > 0
                            ? String(existing.fixedOffWeekdays[0])
                            : '',
                        );
                      }
                    }}
                    className="text-xs lg:col-span-2"
                  >
                    <option value="">Employee*</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.employeeCode} — {e.fullName}
                      </option>
                    ))}
                  </SelectInput>

                  <SelectInput
                    value={assignGroup}
                    onChange={(e) => {
                      const grp = e.target.value as RosterPositionGroup;
                      setAssignGroup(grp);
                      if (grp === RosterPositionGroup.SPV || grp === RosterPositionGroup.FM) {
                        setAssignMaxDays('60');
                        setAssignUseOtw(true);
                      } else if (grp === RosterPositionGroup.NST) {
                        setAssignMaxDays('90');
                        setAssignUseOtw(false);
                      }
                    }}
                    className="text-xs"
                  >
                    <option value={RosterPositionGroup.SPV}>POS: SPV (1–60d)</option>
                    <option value={RosterPositionGroup.FM}>POS: FM (1–60d)</option>
                    <option value={RosterPositionGroup.NST}>POS: NST (1–90d)</option>
                    <option value={RosterPositionGroup.OFFICE}>POS: OFFICE</option>
                  </SelectInput>

                  <SelectInput
                    required
                    value={assignPatternId}
                    onChange={(e) => setAssignPatternId(e.target.value)}
                    className="text-xs"
                  >
                    <option value="">Work / Office Cycle*</option>
                    {patterns.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{SCHEDULE_CATEGORY_META[p.scheduleCategory]?.shortLabel ?? 'Field'}] {p.code} — {p.name}
                      </option>
                    ))}
                  </SelectInput>

                  <SelectInput
                    required
                    value={assignShiftId}
                    onChange={(e) => setAssignShiftId(e.target.value)}
                    className="text-xs"
                  >
                    <option value="">Base Shift*</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} ({s.startTime}-{s.endTime})
                      </option>
                    ))}
                  </SelectInput>

                  <SelectInput
                    value={assignFixedOff}
                    onChange={(e) => setAssignFixedOff(e.target.value)}
                    title="Hari OFF tetap setiap minggu (berlaku saat DS & NS)"
                    className="text-xs"
                  >
                    <option value="">Fixed OFF: Auto/Cycle</option>
                    {WEEKDAY_OPTIONS.map((wd) => (
                      <option key={wd.value} value={String(wd.value)}>
                        OFF Tiap {wd.label}
                      </option>
                    ))}
                  </SelectInput>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <label className="flex items-center gap-1.5 text-mc-text-secondary">
                    <span>Max On-Site:</span>
                    <TextInput
                      type="number"
                      min={14}
                      max={180}
                      value={assignMaxDays}
                      onChange={(e) => setAssignMaxDays(e.target.value)}
                      className="w-16 py-1 font-mono text-xs tabular-nums"
                    />
                    <span>hari</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-mc-text-secondary">
                    <span>RR (Cuti):</span>
                    <TextInput
                      type="number"
                      min={0}
                      max={45}
                      value={assignRrDays}
                      onChange={(e) => setAssignRrDays(e.target.value)}
                      className="w-16 py-1 font-mono text-xs tabular-nums"
                    />
                    <span>hari</span>
                  </label>
                  <label className="flex items-center gap-1.5 text-mc-text-secondary">
                    <span>Carry-Over Day:</span>
                    <TextInput
                      type="number"
                      min={1}
                      max={180}
                      value={assignInitialDay}
                      onChange={(e) => setAssignInitialDay(e.target.value)}
                      title="Mulai di hari on-site ke-berapa (1..90)"
                      className="w-16 py-1 font-mono text-xs tabular-nums"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 font-medium text-mc-text">
                    <input
                      type="checkbox"
                      checked={assignUseOtw}
                      onChange={(e) => setAssignUseOtw(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
                    />
                    <span>OTW</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5 font-medium text-mc-text">
                    <input
                      type="checkbox"
                      checked={assignUseOs}
                      onChange={(e) => setAssignUseOs(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
                    />
                    <span>OS</span>
                  </label>
                  <Button type="submit" variant="primary" size="sm" disabled={busy} className="ml-auto">
                    Simpan Profil Roster
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          {/* Mining Operational Roster Matrix + Quick-Paint + Live Coverage Matrix */}
          <Panel className="overflow-hidden">
            <div className="space-y-2.5 border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-mc-text">
                      {roster?.period
                        ? `Mining Operational Roster — ${roster.period.name}`
                        : `Mining Operational Roster (${roster?.totalDays ?? 14} Hari)`}
                    </h2>
                    {roster && roster.coverageAlertsCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 text-[11px] font-bold text-status-critical">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>{roster.coverageAlertsCount} Coverage Alert</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-mc-text-secondary">
                    Kolom <strong>KIMPER</strong> tersinkron 2 arah ke Training Matrix (<code>HSE-KIMPER</code>). Gunakan <strong>Quick-Paint</strong> atau klik <strong>Checklist</strong> untuk plot DS/NS/LS/OFF/OTW/RR/OS.
                  </p>
                </div>

                {/* Display Mode Toggle */}
                <div className="flex items-center gap-1 rounded-ctrl border border-mc-border bg-mc-surface p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setDisplayMode('counter')}
                    className={`rounded px-2.5 py-1 ${
                      displayMode === 'counter'
                        ? 'tactile-btn-primary'
                        : 'text-mc-text-secondary hover:text-mc-text'
                    }`}
                  >
                    Day Counter (1–90)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('shift')}
                    className={`rounded px-2.5 py-1 ${
                      displayMode === 'shift'
                        ? 'tactile-btn-primary'
                        : 'text-mc-text-secondary hover:text-mc-text'
                    }`}
                  >
                    Shift Code
                  </button>
                </div>
              </div>

              {/* Quick-Paint Brush Bar (Foreman / SPV+) */}
              {canWrite && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-mc-border/70 pt-2.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-mc-text-secondary">
                    <Paintbrush className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                    <span>Mode Klik Sel:</span>
                  </span>
                  {(
                    [
                      { key: 'INSPECT', label: 'Checklist Dialog' },
                      { key: 'WORK', label: 'DS (Day)' },
                      { key: 'NS', label: 'NS (Malam)' },
                      { key: 'LS', label: 'LS (Long Shift)' },
                      { key: 'OFF', label: 'OFF' },
                      { key: 'OTW', label: 'OTW' },
                      { key: 'ROSTER_LEAVE', label: 'RR (Cuti)' },
                      { key: 'OS', label: 'OS' },
                      { key: 'CLEAR', label: '↺ Reset' },
                    ] as Array<{ key: QuickPaintBrush; label: string }>
                  ).map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setBrush(b.key)}
                      className={`rounded-ctrl px-2 py-1 font-mono text-[10px] font-bold transition ${
                        brush === b.key
                          ? 'tactile-btn-primary ring-2 ring-mc-accent/40'
                          : 'tactile-btn-secondary text-mc-text'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {loading || !roster ? (
              <RosterSkeleton />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 text-mc-text-secondary">
                    {/* Tier 1: Week Grouping Row */}
                    <tr className="border-b border-mc-border/70">
                      <th
                        colSpan={3}
                        className="sticky left-0 z-20 min-w-[295px] border-r border-mc-border bg-mc-secondary px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider"
                      >
                        POS · KIMPER · JDE / Employee
                      </th>
                      {roster.weeks.map((wk) => (
                        <th
                          key={wk.weekIndex}
                          colSpan={wk.dates.length}
                          className="border-r border-mc-border/60 bg-mc-secondary/90 px-2 py-1.5 text-center font-mono text-[10px] font-bold text-mc-accent"
                        >
                          {wk.label}
                        </th>
                      ))}
                    </tr>
                    {/* Tier 2: Individual Dates with Yellow Weekend Highlight */}
                    <tr>
                      <th className="sticky left-0 z-20 w-[52px] border-r border-mc-border/70 bg-mc-secondary px-2 py-2 text-center font-bold">
                        POS
                      </th>
                      <th
                        title="Sinkron 2 arah ke Training Matrix (HSE-KIMPER valid)"
                        className="sticky left-[52px] z-20 w-[56px] border-r border-mc-border/70 bg-mc-secondary px-1.5 py-2 text-center font-bold"
                      >
                        KIMPER
                      </th>
                      <th className="sticky left-[108px] z-20 min-w-[190px] border-r border-mc-border bg-mc-secondary px-2.5 py-2 font-semibold">
                        JDE &amp; Name
                      </th>
                      {roster.dates.map((d) => {
                        const dt = new Date(`${d}T00:00:00Z`);
                        const dow = dt.getUTCDay();
                        const isWknd = dow === 0 || dow === 6;
                        return (
                          <th
                            key={d}
                            className={`min-w-[46px] border-r border-mc-border/50 px-1 py-1.5 text-center font-mono tabular-nums ${
                              isWknd
                                ? 'bg-[#FEF08A] text-[#713F12] dark:bg-[#854D0E]/55 dark:text-[#FEF08A]'
                                : ''
                            }`}
                          >
                            <div className="font-bold">{Number(d.slice(8))}</div>
                            <div className="text-[9px] font-medium">
                              {dt.toLocaleDateString('en-US', {
                                weekday: 'short',
                                timeZone: 'UTC',
                              })}
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-mc-border">
                    {roster.rows.map((row, rowIdx) => {
                      const prevRow = rowIdx > 0 ? roster.rows[rowIdx - 1] : null;
                      const prevWasStaff =
                        prevRow &&
                        (prevRow.rosterGroup === RosterPositionGroup.SPV ||
                          prevRow.rosterGroup === RosterPositionGroup.FM);
                      const currIsStaff =
                        row.rosterGroup === RosterPositionGroup.SPV ||
                        row.rosterGroup === RosterPositionGroup.FM;
                      const showGroupDivider = Boolean(prevWasStaff && !currIsStaff);
                      const grpMeta = ROSTER_GROUP_META[row.rosterGroup];

                      return (
                        <tr
                          key={row.employeeId}
                          className={`hover:bg-mc-secondary/25 ${
                            showGroupDivider ? 'border-t-[3px] border-t-mc-text' : ''
                          }`}
                        >
                          {/* POS */}
                          <td className="sticky left-0 z-10 border-r border-mc-border/70 bg-mc-surface px-1.5 py-1.5 text-center">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${grpMeta.badgeClass}`}
                            >
                              {grpMeta.code}
                            </span>
                          </td>

                          {/* KIMPER (2-Way Synced Checkbox with HSE-KIMPER Valid) */}
                          <td className="sticky left-[52px] z-10 border-r border-mc-border/70 bg-mc-surface px-1.5 py-1.5 text-center">
                            <label
                              title={
                                row.hasValidKimper
                                  ? `HSE-KIMPER ${row.kimperStatus}${row.kimperExpiresAt ? ` (exp ${row.kimperExpiresAt.slice(0, 10)})` : ''} — klik untuk ubah`
                                  : row.kimperStatus === 'EXPIRED'
                                    ? 'HSE-KIMPER EXPIRED — centang untuk perpanjang/aktifkan kembali'
                                    : 'Belum punya HSE-KIMPER valid — centang untuk aktifkan & sinkronkan ke Training Matrix'
                              }
                              className={`inline-flex flex-col items-center gap-0.5 ${
                                canWrite ? 'cursor-pointer' : 'cursor-default'
                              }`}
                            >
                              <input
                                type="checkbox"
                                disabled={!canWrite || busy}
                                checked={row.hasValidKimper}
                                onChange={(e) => onToggleKimper(row.employeeId, e.target.checked)}
                                className="h-3.5 w-3.5 accent-[#D946EF]"
                              />
                              <span
                                className={`font-mono text-[9px] font-bold ${
                                  row.hasValidKimper
                                    ? 'text-[#C026D3] dark:text-[#F0ABFC]'
                                    : row.kimperStatus === 'EXPIRED'
                                      ? 'text-status-critical'
                                      : 'text-mc-text-secondary'
                                }`}
                              >
                                {row.hasValidKimper ? 'Y' : row.kimperStatus === 'EXPIRED' ? 'EXP' : 'N'}
                              </span>
                            </label>
                          </td>

                          {/* JDE / Name / Cycle */}
                          <td className="sticky left-[108px] z-10 border-r border-mc-border bg-mc-surface px-2.5 py-1.5">
                            <div className="flex items-start justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono text-[10px] font-bold text-mc-accent tabular-nums">
                                    {row.employeeCode}
                                  </span>
                                  {row.fixedOffWeekdays.length > 0 && (
                                    <span className="rounded bg-mc-secondary px-1 font-mono text-[9px] text-mc-text-secondary">
                                      OFF:{row.fixedOffWeekdays.map((d) => ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][d]).join('/')}
                                    </span>
                                  )}
                                </div>
                                <div className="truncate font-semibold text-mc-text">
                                  {row.fullName}
                                </div>
                                <div className="font-mono text-[9px] text-mc-text-secondary">
                                  {row.patternLabel}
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
                                  title="Checklist assign shift per minggu/hari"
                                  className="tactile-btn-secondary shrink-0 rounded-ctrl px-1.5 py-0.5 text-[9px] font-semibold text-mc-accent"
                                >
                                  Checklist
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Daily Roster Cells */}
                          {row.days.map((cell) => {
                            const visual = getRosterCellVisual(cell, displayMode);
                            return (
                              <td
                                key={cell.date}
                                className="border-r border-mc-border/40 p-0.5 text-center"
                              >
                                <button
                                  type="button"
                                  disabled={!canWrite || busy}
                                  onClick={() => {
                                    if (!canWrite) return;
                                    if (brush === 'INSPECT') {
                                      onOpenPeriodPlanner({
                                        tab: 'assign',
                                        employeeId: row.employeeId,
                                        preselectDate: cell.date,
                                      });
                                    } else {
                                      onQuickPaintCell({
                                        employeeId: row.employeeId,
                                        date: cell.date,
                                        dayType: brush,
                                      });
                                    }
                                  }}
                                  title={`${row.fullName} (${row.rosterGroup}) · ${cell.date} (W${cell.weekIndex}) · ${cell.dayType}${cell.dayCounter ? ` · Day ${cell.dayCounter}/${row.maxOnSiteDays}` : ''}${cell.shiftTime ? ` · ${cell.shiftTime}` : ''}${cell.isFatigueWarning ? ' · ⚠ FATIGUE WARNING: NS langsung ke DS/LS tanpa OFF!' : ''}${cell.isOverride ? ' [Override]' : ''}`}
                                  className={`relative h-[30px] w-full rounded-[4px] border px-0.5 font-mono text-[10px] font-bold tabular-nums transition ${
                                    canWrite ? 'cursor-pointer hover:brightness-95' : 'cursor-default'
                                  } ${visual.classes} ${
                                    cell.isFatigueWarning
                                      ? 'ring-2 ring-status-critical ring-offset-1'
                                      : ''
                                  }`}
                                >
                                  <span>{visual.label}</span>
                                  {cell.isOnCall && (
                                    <span className="absolute bottom-0 right-0.5 text-[7px] font-extrabold text-status-critical">
                                      OC
                                    </span>
                                  )}
                                  {cell.isOverride && (
                                    <span
                                      aria-label="Manual override"
                                      className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-current opacity-80"
                                    />
                                  )}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}

                    {/* ============================================================= */}
                    {/* LIVE COVERAGE & COMPLIANCE FOOTER (DAY SHIFT & NIGHT SHIFT)   */}
                    {/* ============================================================= */}
                    <tr className="border-t-[3px] border-t-mc-border-strong bg-mc-secondary/80 font-mono text-[10px] font-bold">
                      <td
                        colSpan={3}
                        className="sticky left-0 z-10 border-r border-mc-border bg-mc-secondary px-3 py-1.5 text-mc-text"
                      >
                        Day Shift (Total)
                      </td>
                      {roster.coverage.map((cov) => (
                        <td
                          key={`ds-tot-${cov.date}`}
                          className="border-r border-mc-border/50 px-1 py-1 text-center tabular-nums text-mc-text"
                        >
                          {cov.dayShift.total}
                          {cov.dayShift.lsCount > 0 && (
                            <span className="ml-0.5 text-[8px] text-[#D97706]" title="Long Shift Pengawasan aktif">
                              +{cov.dayShift.lsCount}LS
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                    {(
                      [
                        { key: 'spv', label: 'SPV', isKimper: false },
                        { key: 'fm', label: 'FM', isKimper: false },
                        { key: 'nst', label: 'NST', isKimper: false },
                        { key: 'kimper', label: 'KIMPER', isKimper: true },
                      ] as const
                    ).map((metric) => (
                      <tr
                        key={`ds-${metric.key}`}
                        className="bg-mc-surface font-mono text-[10px]"
                      >
                        <td
                          colSpan={3}
                          className={`sticky left-0 z-10 border-r border-mc-border px-3 py-1 font-bold ${
                            metric.isKimper
                              ? 'bg-[#EC4899] text-white'
                              : 'bg-mc-surface text-mc-text-secondary'
                          }`}
                        >
                          {metric.label}
                        </td>
                        {roster.coverage.map((cov) => {
                          const val = cov.dayShift[metric.key];
                          const isZeroAlert = metric.isKimper && cov.dayShift.total > 0 && val === 0;
                          return (
                            <td
                              key={`ds-${metric.key}-${cov.date}`}
                              className={`border-r border-mc-border/40 px-1 py-1 text-center tabular-nums ${
                                isZeroAlert
                                  ? 'bg-[#FECDD3] font-bold text-[#BE123C]'
                                  : 'text-mc-text'
                              }`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}

                    {/* Night Shift Coverage Block */}
                    <tr className="border-t-2 border-t-mc-border-strong bg-mc-secondary/80 font-mono text-[10px] font-bold">
                      <td
                        colSpan={3}
                        className="sticky left-0 z-10 border-r border-mc-border bg-mc-secondary px-3 py-1.5 text-mc-text"
                      >
                        Night Shift (Total)
                      </td>
                      {roster.coverage.map((cov) => {
                        const lowNight = cov.nightShift.total > 0 && cov.nightShift.total <= 2;
                        return (
                          <td
                            key={`ns-tot-${cov.date}`}
                            className={`border-r border-mc-border/50 px-1 py-1 text-center tabular-nums ${
                              lowNight
                                ? 'bg-[#F97316] text-white'
                                : 'text-mc-text'
                            }`}
                          >
                            {cov.nightShift.total}
                          </td>
                        );
                      })}
                    </tr>
                    {(
                      [
                        { key: 'spv', label: 'SPV', kind: 'normal' },
                        { key: 'fm', label: 'FM', kind: 'normal' },
                        { key: 'nst', label: 'NST', kind: 'normal' },
                        { key: 'kimper', label: 'KIMPER', kind: 'kimper' },
                        { key: 'pengawas', label: 'PENGAWAS (SPV+FM)', kind: 'pengawas' },
                      ] as const
                    ).map((metric) => (
                      <tr
                        key={`ns-${metric.key}`}
                        className="bg-mc-surface font-mono text-[10px]"
                      >
                        <td
                          colSpan={3}
                          className={`sticky left-0 z-10 border-r border-mc-border px-3 py-1 font-bold ${
                            metric.kind === 'kimper'
                              ? 'bg-[#EC4899] text-white'
                              : metric.kind === 'pengawas'
                                ? 'bg-mc-secondary/60 text-mc-text'
                                : 'bg-mc-surface text-mc-text-secondary'
                          }`}
                        >
                          {metric.label}
                        </td>
                        {roster.coverage.map((cov) => {
                          const val = cov.nightShift[metric.key];
                          const isAlert =
                            (metric.kind === 'pengawas' || metric.kind === 'kimper') &&
                            cov.nightShift.total > 0 &&
                            val === 0;
                          return (
                            <td
                              key={`ns-${metric.key}-${cov.date}`}
                              className={`border-r border-mc-border/40 px-1 py-1 text-center tabular-nums ${
                                isAlert
                                  ? 'bg-[#FECDD3] font-extrabold text-[#BE123C]'
                                  : 'text-mc-text'
                              }`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Color & Code Legend Bar */}
            <div className="flex flex-wrap items-center gap-2 border-t border-mc-border bg-mc-secondary/35 px-4 py-2.5 text-[10px]">
              <span className="font-bold uppercase tracking-wider text-mc-text-secondary">
                Legend:
              </span>
              {ROSTER_LEGEND_ITEMS.map((item) => (
                <span
                  key={item.code}
                  title={item.desc}
                  className="inline-flex items-center gap-1.5 text-mc-text-secondary"
                >
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${item.swatchClass}`}
                  >
                    {item.code}
                  </span>
                  <span>{item.label}</span>
                </span>
              ))}
            </div>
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
                props
                  .onSubmitLeave({
                    employeeId: lvEmpId || undefined,
                    leaveType: lvType,
                    startDate: lvStart,
                    endDate: lvEnd,
                    reason: lvReason,
                  })
                  .then(() => setLvReason(''));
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
                                onClick={() => props.onDecideLeave(lv.id, 'APPROVED')}
                                className="px-2 py-1 text-[11px]"
                              >
                                Approve
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                disabled={busy}
                                onClick={() => props.onDecideLeave(lv.id, 'REJECTED')}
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
        <div key="tab-attendance" className="mc-tab-enter space-y-6">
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
                  onClick={() => props.onSelfClock('clock-in')}
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Clock In (Masuk)</span>
                </Button>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => props.onSelfClock('clock-out')}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Clock Out (Pulang)</span>
                </Button>
              </div>
            </div>
          </ClayCard>

          {canWrite && (
            <Panel className="p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Foreman / Supervisor Manual Attendance Entry &amp; Custom Jam Masuk / Keluar
                </span>
                <span className="text-[11px] text-mc-text-secondary">
                  Durasi kerja &amp; lembur dihitung otomatis jika kolom menit dikosongkan
                </span>
              </div>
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
                      if (outDt <= inDt) {
                        outDt.setDate(outDt.getDate() + 1);
                      }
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
                      lateMinutes: Number(manLate) || 0,
                      workedMinutes: manWorked ? Number(manWorked) : undefined,
                      notes: manNotes || undefined,
                    })
                    .then(() => setManNotes(''));
                }}
                className="grid gap-2 sm:grid-cols-4 lg:grid-cols-5"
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
                  <option value="">Shift (Auto / Custom)</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.code}>
                      {s.code} ({s.startTime}-{s.endTime})
                    </option>
                  ))}
                </SelectInput>
                <div className="flex items-center gap-1.5">
                  <TextInput
                    type="time"
                    value={manClockIn}
                    onChange={(e) => setManClockIn(e.target.value)}
                    title="Jam Masuk (Clock In)"
                    className="font-mono text-xs tabular-nums"
                  />
                  <span className="text-xs text-mc-text-secondary">→</span>
                  <TextInput
                    type="time"
                    value={manClockOut}
                    onChange={(e) => setManClockOut(e.target.value)}
                    title="Jam Keluar (Clock Out)"
                    className="font-mono text-xs tabular-nums"
                  />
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
                  placeholder="Worked min (auto)"
                  title="Leave blank to auto-calculate from Jam Masuk & Jam Keluar"
                  className="text-xs tabular-nums"
                />
                <TextInput
                  value={manNotes}
                  onChange={(e) => setManNotes(e.target.value)}
                  placeholder="Catatan koreksi absen (opsional)"
                  className="text-xs sm:col-span-2"
                />
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  Simpan Log Absensi
                </Button>
              </form>
            </Panel>
          )}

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
                    <th className="px-4 py-2.5 text-right font-semibold">
                      {t('Verifikasi SPV/FM (Payroll)', 'SPV/FM Verify (Payroll)')}
                    </th>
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
                        {(a.verifiedWorkHours != null
                          ? a.verifiedWorkHours
                          : a.workedMinutes / 60
                        ).toFixed(1)}
                        h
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
                      <td className="whitespace-nowrap px-4 py-2.5 text-right">
                        {a.isVerifiedBySpv ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              title={a.verificationNote || undefined}
                              className="inline-flex items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2 py-0.5 text-[10px] font-bold text-status-success"
                            >
                              <Check className="h-3 w-3" />
                              Verified{a.verifiedByName ? ` · ${a.verifiedByName.split(' ')[0]}` : ''}
                            </span>
                            {canWrite && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  props.onVerifyAttendance({ id: a.id, verified: false })
                                }
                                className="rounded-ctrl border border-mc-border px-1.5 py-0.5 text-[10px] font-semibold text-mc-text-secondary hover:bg-mc-secondary"
                              >
                                {t('Batal', 'Undo')}
                              </button>
                            )}
                          </div>
                        ) : canWrite ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setVerifyTargetId(a.id);
                              setVerifyHours(
                                a.workedMinutes > 0
                                  ? String(Math.round((a.workedMinutes / 60) * 2) / 2)
                                  : '8',
                              );
                              setVerifyNote(a.notes || '');
                            }}
                            className="tactile-btn-primary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 text-[10.5px] font-semibold disabled:opacity-50"
                          >
                            <Check className="h-3 w-3" />
                            <span>{t('Verifikasi SPV/FM', 'Verify SPV/FM')}</span>
                          </button>
                        ) : (
                          <span className="text-[10px] text-mc-text-secondary">
                            {t('Menunggu SPV/FM', 'Pending SPV/FM')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {/* Foreman / SPV Actual Attendance Verification Modal */}
          <GlassModal
            open={Boolean(verifyTarget)}
            onClose={() => setVerifyTargetId(null)}
            maxWidthClass="max-w-md"
            title="Verify Daily Attendance (SPV / Foreman)"
            subtitle={
              verifyTarget
                ? `${verifyTarget.employee.employeeCode} · ${verifyTarget.employee.fullName} · ${verifyTarget.workDate.slice(0, 10)}`
                : undefined
            }
          >
            {verifyTarget && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const hrs = Number(verifyHours);
                  await props.onVerifyAttendance({
                    id: verifyTarget.id,
                    verified: true,
                    verifiedWorkHours: Number.isFinite(hrs) && hrs > 0 ? hrs : null,
                    verificationNote: verifyNote.trim() || null,
                  });
                  setVerifyTargetId(null);
                }}
                className="space-y-3.5 text-xs"
              >
                <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3 font-mono text-[11px]">
                  <div>
                    Roster Shift: <strong>{verifyTarget.shiftCode || '—'}</strong>
                  </div>
                  <div className="mt-1">
                    Clock In/Out:{' '}
                    <strong>
                      {verifyTarget.clockInAt
                        ? new Date(verifyTarget.clockInAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '—'}{' '}
                      →{' '}
                      {verifyTarget.clockOutAt
                        ? new Date(verifyTarget.clockOutAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Active'}
                    </strong>
                  </div>
                </div>

                <div>
                  <FieldLabel>
                    {t(
                      'Jam Kerja Aktual Terverifikasi (termasuk lembur ekstra)',
                      'Verified Actual Work Hours (including extra overtime)',
                    )}
                  </FieldLabel>
                  <TextInput
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="24"
                    required
                    value={verifyHours}
                    onChange={(e) => setVerifyHours(e.target.value)}
                    className="font-mono text-xs tabular-nums"
                  />
                  <div className="mt-1 text-[10.5px] text-mc-text-secondary">
                    {t(
                      'Angka ini langsung disinkronkan sebagai jam kerja aktual pada Slip Gaji & Rekap Payroll.',
                      'This verified duration syncs directly into Payslip & HR Payroll calculations.',
                    )}
                  </div>
                </div>

                <div>
                  <FieldLabel>{t('Catatan Foreman / SPV (Opsional)', 'Supervisor Note (Optional)')}</FieldLabel>
                  <TextInput
                    value={verifyNote}
                    onChange={(e) => setVerifyNote(e.target.value)}
                    placeholder={t('Misal: Lembur tambahan 2 jam standby unit HD785', 'e.g. Verified +2h extra OT for unit breakdown')}
                    className="text-xs"
                  />
                </div>

                <div className="flex justify-end gap-2 border-t border-mc-border pt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setVerifyTargetId(null)}
                  >
                    {t('Batal', 'Cancel')}
                  </Button>
                  <Button type="submit" variant="success" size="sm" disabled={busy}>
                    <Check className="h-3.5 w-3.5" />
                    <span>{t('Verifikasi & Sinkron Payroll', 'Verify & Sync Payroll')}</span>
                  </Button>
                </div>
              </form>
            )}
          </GlassModal>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ON-CALL STANDBY & CALL-OUTS                                    */}
      {/* ===================================================================== */}
      {tab === 'oncall' && (
        <div key="tab-oncall" className="mc-tab-enter grid gap-6 lg:grid-cols-2">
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
                  props
                    .onCreateOnCall({
                      employeeId: ocEmpId,
                      startAt: new Date(ocStart).toISOString(),
                      endAt: new Date(ocEnd).toISOString(),
                      scopeArea: ocScope,
                      priorityLevel: ocPriority,
                    })
                    .then(() => setOcScope(''));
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
                      onClick={() => props.onDeleteOnCall(oc.id)}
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
                  props
                    .onCreateCallout({
                      employeeId: coEmpId,
                      ticketId: coTicketId || undefined,
                      responseMinutes: Number(coRespMin) || 0,
                      durationMinutes: Number(coDurMin) || 0,
                      summary: coSummary,
                    })
                    .then(() => setCoSummary(''));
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
        <div key="tab-training" className="mc-tab-enter space-y-6">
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
              <Panel className="p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Record Employee Training / Certificate
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!recEmpId || !recTrainId) return;
                    props
                      .onRecordTraining({
                        employeeId: recEmpId,
                        trainingId: recTrainId,
                        completedAt: recCompletedAt,
                        certificateNo: recCertNo || undefined,
                        provider: recProvider || undefined,
                        score: Number(recScore) || undefined,
                      })
                      .then(() => setRecCertNo(''));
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

              <Panel className="p-4">
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Add Training Program to Catalog
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    props
                      .onCreateTrainingCatalog({
                        code: trCode,
                        name: trName,
                        category: trCat,
                        validityMonths: Number(trValidMonths) || 12,
                        isMandatory: trMandatory,
                      })
                      .then(() => {
                        setTrCode('');
                        setTrName('');
                      });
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
    </div>
  );
}
