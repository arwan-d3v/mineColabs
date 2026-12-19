'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CalendarRange, CheckSquare, Clock, Plus, Sparkles } from 'lucide-react';
import {
  ScheduleCategory,
  ShiftTemplateDto,
  WeeklyShiftSlotDto,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { GlassModal } from '@/components/ui/Surface';
import type { CreateShiftPayload } from './ShiftTemplateModal';
import {
  getShortShiftLabel,
  getShiftSlotTone,
  WEEKDAY_OPTIONS,
} from './workforce-helpers';

interface CustomCycleModalProps {
  open: boolean;
  onClose: () => void;
  shifts: ShiftTemplateDto[];
  busy: boolean;
  onCreateShift?: (payload: CreateShiftPayload) => Promise<ShiftTemplateDto | void>;
  onSubmit: (payload: {
    code: string;
    name: string;
    scheduleCategory: ScheduleCategory;
    periodDays: number;
    workDays: number;
    offDays: number;
    leaveCycleWorkDays: number;
    leaveCycleOffDays: number;
    weeklyShiftPlan?: WeeklyShiftSlotDto[];
    officeWorkWeekdays?: number[];
    isCustom: boolean;
    description?: string;
  }) => Promise<void>;
}

const PERIOD_PRESETS = [
  { days: 14, label: '14 Hari (2W)' },
  { days: 28, label: '28 Hari (4W)' },
  { days: 30, label: '30 Hari (1 Bln)' },
  { days: 42, label: '42 Hari (6W)' },
  { days: 60, label: '60 Hari (9W)' },
  { days: 90, label: '90 Hari (13W)' },
];

function buildDefaultWeeks(count: number, defaultShiftCode: string): WeeklyShiftSlotDto[] {
  return Array.from({ length: count }, (_, idx) => ({
    weekIndex: idx + 1,
    dayType: 'WORK',
    shiftCode: defaultShiftCode,
  }));
}

export function CustomCycleModal({
  open,
  onClose,
  shifts,
  busy,
  onCreateShift,
  onSubmit,
}: CustomCycleModalProps) {
  const [scheduleCategory, setScheduleCategory] = useState<ScheduleCategory>(
    ScheduleCategory.FIELD_SHIFT,
  );
  const [patCode, setPatCode] = useState('');
  const [patName, setPatName] = useState('');
  const [periodDays, setPeriodDays] = useState('90');
  const [patWorkDays, setPatWorkDays] = useState('6');
  const [patOffDays, setPatOffDays] = useState('1');
  const [patLeaveWork, setPatLeaveWork] = useState('0');
  const [patLeaveOff, setPatLeaveOff] = useState('0');
  const [patDesc, setPatDesc] = useState('');

  // Office / Non-Staff Office active weekdays checklist
  const [officeWeekdays, setOfficeWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  // Per-week shift checklist (for 90-day / custom period e.g. 2W Pagi, 2W Malam)
  const [enableWeeklyChecklist, setEnableWeeklyChecklist] = useState(true);
  const [weeklySlots, setWeeklySlots] = useState<WeeklyShiftSlotDto[]>(() =>
    buildDefaultWeeks(13, 'SHIFT_PAGI'),
  );
  const [checkedWeeks, setCheckedWeeks] = useState<number[]>([]);
  const [bulkActionKey, setBulkActionKey] = useState<string>('SHIFT_PAGI');

  // Inline Quick-Add Custom Shift (Jam Masuk & Jam Keluar) inside modal
  const [showQuickShift, setShowQuickShift] = useState(false);
  const [qsCode, setQsCode] = useState('');
  const [qsName, setQsName] = useState('');
  const [qsStart, setQsStart] = useState('06:00');
  const [qsEnd, setQsEnd] = useState('18:00');
  const [qsBreak, setQsBreak] = useState('60');
  const [qsOvernight, setQsOvernight] = useState(false);

  const handleQuickShiftTime = (nextStart: string, nextEnd: string) => {
    setQsStart(nextStart);
    setQsEnd(nextEnd);
    const [sh, sm] = nextStart.split(':').map(Number);
    const [eh, em] = nextEnd.split(':').map(Number);
    if (Number.isFinite(sh) && Number.isFinite(eh)) {
      setQsOvernight(eh * 60 + (em || 0) <= sh * 60 + (sm || 0));
    }
  };

  const handleSaveQuickShift = async () => {
    if (!onCreateShift || !qsCode.trim() || !qsName.trim()) return;
    const created = await onCreateShift({
      code: qsCode,
      name: qsName,
      startTime: qsStart,
      endTime: qsEnd,
      breakMinutes: Number(qsBreak) || 0,
      isOvernight: qsOvernight,
    });
    if (created && created.code) {
      setBulkActionKey(created.code);
    }
    setQsCode('');
    setQsName('');
    setShowQuickShift(false);
  };

  const numWeeks = useMemo(() => {
    const parsed = Math.max(7, Math.min(180, Number(periodDays) || 30));
    return Math.max(1, Math.ceil(parsed / 7));
  }, [periodDays]);

  // Resize weeklySlots cleanly when periodDays changes
  useEffect(() => {
    setWeeklySlots((prev) => {
      if (prev.length === numWeeks) return prev;
      if (prev.length > numWeeks) return prev.slice(0, numWeeks);
      const fallbackShift =
        scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
          ? 'NON_STAFF_OFFICE'
          : scheduleCategory === ScheduleCategory.STAFF_OFFICE
            ? 'NON_SHIFT'
            : 'SHIFT_PAGI';
      const next = [...prev];
      for (let i = prev.length; i < numWeeks; i++) {
        next.push({
          weekIndex: i + 1,
          dayType: 'WORK',
          shiftCode: fallbackShift,
        });
      }
      return next;
    });
    setCheckedWeeks((prev) => prev.filter((w) => w <= numWeeks));
  }, [numWeeks, scheduleCategory]);

  const handleCategoryChange = (cat: ScheduleCategory) => {
    setScheduleCategory(cat);
    if (cat === ScheduleCategory.STAFF_OFFICE) {
      setOfficeWeekdays([1, 2, 3, 4, 5]);
      setPatWorkDays('5');
      setPatOffDays('2');
      setPeriodDays('30');
      setEnableWeeklyChecklist(false);
    } else if (cat === ScheduleCategory.NON_STAFF_OFFICE) {
      setOfficeWeekdays([1, 2, 3, 4, 5, 6]);
      setPatWorkDays('6');
      setPatOffDays('1');
      setPeriodDays('30');
      setEnableWeeklyChecklist(false);
    } else {
      setPatWorkDays('6');
      setPatOffDays('1');
      setPeriodDays('90');
      setEnableWeeklyChecklist(true);
    }
  };

  const applyRotationPreset = (
    preset: '2W_PM' | '1W_PM' | '2W_PSM' | 'ALL_PAGI' | 'ALL_MALAM' | 'LAST_2W_LEAVE',
  ) => {
    setEnableWeeklyChecklist(true);
    setWeeklySlots((prev) =>
      prev.map((slot, idx) => {
        if (preset === '2W_PM') {
          const isPagi = Math.floor(idx / 2) % 2 === 0;
          return {
            ...slot,
            dayType: 'WORK',
            shiftCode: isPagi ? 'SHIFT_PAGI' : 'SHIFT_MALAM',
          };
        }
        if (preset === '1W_PM') {
          return {
            ...slot,
            dayType: 'WORK',
            shiftCode: idx % 2 === 0 ? 'SHIFT_PAGI' : 'SHIFT_MALAM',
          };
        }
        if (preset === '2W_PSM') {
          const block = Math.floor(idx / 2) % 3;
          const code =
            block === 0 ? 'SHIFT_PAGI' : block === 1 ? 'SHIFT_SIANG' : 'SHIFT_MALAM';
          return { ...slot, dayType: 'WORK', shiftCode: code };
        }
        if (preset === 'ALL_PAGI') {
          return { ...slot, dayType: 'WORK', shiftCode: 'SHIFT_PAGI' };
        }
        if (preset === 'ALL_MALAM') {
          return { ...slot, dayType: 'WORK', shiftCode: 'SHIFT_MALAM' };
        }
        // Mark last 2 weeks as Roster Leave
        if (idx >= prev.length - 2) {
          return { ...slot, dayType: 'ROSTER_LEAVE', shiftCode: null };
        }
        return slot;
      }),
    );
  };

  const toggleWeekCheck = (weekIndex: number) => {
    setCheckedWeeks((prev) =>
      prev.includes(weekIndex)
        ? prev.filter((w) => w !== weekIndex)
        : [...prev, weekIndex].sort((a, b) => a - b),
    );
  };

  const applyBulkToCheckedWeeks = () => {
    if (checkedWeeks.length === 0) return;
    setWeeklySlots((prev) =>
      prev.map((slot) => {
        if (!checkedWeeks.includes(slot.weekIndex)) return slot;
        if (bulkActionKey === '__OFF__') {
          return { ...slot, dayType: 'OFF', shiftCode: null };
        }
        if (bulkActionKey === '__ROSTER_LEAVE__') {
          return { ...slot, dayType: 'ROSTER_LEAVE', shiftCode: null };
        }
        return { ...slot, dayType: 'WORK', shiftCode: bulkActionKey };
      }),
    );
    setCheckedWeeks([]);
  };

  const updateSingleWeek = (weekIndex: number, value: string) => {
    setWeeklySlots((prev) =>
      prev.map((slot) => {
        if (slot.weekIndex !== weekIndex) return slot;
        if (value === '__OFF__') return { ...slot, dayType: 'OFF', shiftCode: null };
        if (value === '__ROSTER_LEAVE__') {
          return { ...slot, dayType: 'ROSTER_LEAVE', shiftCode: null };
        }
        return { ...slot, dayType: 'WORK', shiftCode: value };
      }),
    );
  };

  const toggleOfficeWeekday = (dayVal: number) => {
    setOfficeWeekdays((prev) => {
      const next = prev.includes(dayVal)
        ? prev.filter((d) => d !== dayVal)
        : [...prev, dayVal];
      return next.length > 0 ? next.sort((a, b) => a - b) : prev;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsedPeriod = Math.max(7, Math.min(180, Number(periodDays) || 30));
    await onSubmit({
      code: patCode,
      name: patName,
      scheduleCategory,
      periodDays: parsedPeriod,
      workDays:
        scheduleCategory === ScheduleCategory.FIELD_SHIFT
          ? Number(patWorkDays) || 5
          : officeWeekdays.length,
      offDays:
        scheduleCategory === ScheduleCategory.FIELD_SHIFT
          ? Number(patOffDays) || 0
          : Math.max(0, 7 - officeWeekdays.length),
      leaveCycleWorkDays: Number(patLeaveWork) || 0,
      leaveCycleOffDays: Number(patLeaveOff) || 0,
      weeklyShiftPlan: enableWeeklyChecklist ? weeklySlots : undefined,
      officeWorkWeekdays:
        scheduleCategory === ScheduleCategory.FIELD_SHIFT ? undefined : officeWeekdays,
      isCustom: true,
      description: patDesc || undefined,
    });
    setPatCode('');
    setPatName('');
    setPatDesc('');
    setCheckedWeeks([]);
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      title="Create Custom Work, Rotation & Office Cycle"
      subtitle="Atur siklus kerja 90 hari / custom period dengan checklist shift per minggu (mis. 2W Pagi / 2W Malam), cuti roster, atau Non-Staff Office schedule"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Step 1: Schedule Category */}
        <div>
          <FieldLabel>Schedule Type / Kategori Jadwal*</FieldLabel>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              {
                cat: ScheduleCategory.FIELD_SHIFT,
                title: 'Field Rotating Shift',
                desc: 'Pola 5:2, 6:1, 90D rotasi Pagi/Malam',
              },
              {
                cat: ScheduleCategory.NON_STAFF_OFFICE,
                title: 'Non-Staff Office',
                desc: 'Jadwal kantor Non-Staff (Sen–Sab / custom)',
              },
              {
                cat: ScheduleCategory.STAFF_OFFICE,
                title: 'Staff Office',
                desc: 'Jadwal kantor Staff (Sen–Jum non-shift)',
              },
            ].map((item) => {
              const selected = scheduleCategory === item.cat;
              return (
                <button
                  key={item.cat}
                  type="button"
                  onClick={() => handleCategoryChange(item.cat)}
                  className={`rounded-card border p-3 text-left transition ${
                    selected
                      ? 'tactile-nav-active border-mc-accent'
                      : 'clay-chip hover:border-mc-accent/50'
                  }`}
                >
                  <div className="text-xs font-bold text-mc-text">{item.title}</div>
                  <div className="mt-0.5 text-[11px] text-mc-text-secondary">
                    {item.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Code & Name */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="cp-code">Pattern Code*</FieldLabel>
            <TextInput
              id="cp-code"
              required
              value={patCode}
              onChange={(e) => setPatCode(e.target.value)}
              placeholder={
                scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
                  ? 'NS-OFFICE-6D'
                  : 'CUSTOM-90D-2WPM'
              }
              className="font-mono text-xs"
            />
          </div>
          <div>
            <FieldLabel htmlFor="cp-name">Pattern Name*</FieldLabel>
            <TextInput
              id="cp-name"
              required
              value={patName}
              onChange={(e) => setPatName(e.target.value)}
              placeholder={
                scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
                  ? 'Non-Staff Office Sen–Sab'
                  : '90D Rotasi 2W Pagi / 2W Malam'
              }
              className="text-xs"
            />
          </div>
        </div>

        {/* Period Horizon (supports 90 days or custom) */}
        <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-mc-text">
              <CalendarRange className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
              <span>Cycle Period Horizon (Durasi Periode)</span>
            </div>
            <span className="font-mono text-[11px] font-semibold text-mc-accent tabular-nums">
              {Number(periodDays) || 30} hari ≈ {numWeeks} minggu
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PERIOD_PRESETS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setPeriodDays(String(p.days))}
                className={`rounded-ctrl px-2.5 py-1 text-[11px] font-semibold ${
                  Number(periodDays) === p.days
                    ? 'tactile-btn-primary'
                    : 'tactile-btn-secondary'
                }`}
              >
                {p.label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1.5">
              <span className="text-[11px] text-mc-text-secondary">Custom:</span>
              <TextInput
                type="number"
                min={7}
                max={180}
                value={periodDays}
                onChange={(e) => setPeriodDays(e.target.value)}
                className="w-20 py-1 text-xs tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Office Weekday Checklist vs Field Work:Off Ratio */}
        {scheduleCategory !== ScheduleCategory.FIELD_SHIFT ? (
          <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-mc-text">
                Hari Kerja Aktif ({scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE ? 'Non-Staff Office' : 'Staff Office'})
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setOfficeWeekdays([1, 2, 3, 4, 5])}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-0.5 text-[10px] font-semibold"
                >
                  Sen–Jum (5d)
                </button>
                <button
                  type="button"
                  onClick={() => setOfficeWeekdays([1, 2, 3, 4, 5, 6])}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-0.5 text-[10px] font-semibold"
                >
                  Sen–Sab (6d)
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_OPTIONS.map((wd) => {
                const active = officeWeekdays.includes(wd.value);
                return (
                  <label
                    key={wd.value}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-ctrl border py-2 text-xs font-semibold transition ${
                      active
                        ? 'border-mc-accent bg-mc-accent-soft text-mc-accent'
                        : 'border-mc-border bg-mc-surface text-mc-text-secondary'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleOfficeWeekday(wd.value)}
                      className="sr-only"
                    />
                    <span>{wd.short}</span>
                    <span className="mt-0.5 text-[9px] font-normal">
                      {active ? 'WORK' : 'OFF'}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel htmlFor="cp-wd">Work Days*</FieldLabel>
              <TextInput
                id="cp-wd"
                type="number"
                min={1}
                max={90}
                required
                value={patWorkDays}
                onChange={(e) => setPatWorkDays(e.target.value)}
                className="text-xs tabular-nums"
              />
            </div>
            <div>
              <FieldLabel htmlFor="cp-od">Off Days*</FieldLabel>
              <TextInput
                id="cp-od"
                type="number"
                min={0}
                max={60}
                required
                value={patOffDays}
                onChange={(e) => setPatOffDays(e.target.value)}
                className="text-xs tabular-nums"
              />
            </div>
            <div>
              <FieldLabel htmlFor="cp-lw">Roster On-Site (opt)</FieldLabel>
              <TextInput
                id="cp-lw"
                type="number"
                min={0}
                max={180}
                value={patLeaveWork}
                onChange={(e) => setPatLeaveWork(e.target.value)}
                placeholder="e.g. 42 or 76"
                className="text-xs tabular-nums"
              />
            </div>
            <div>
              <FieldLabel htmlFor="cp-lo">Roster Leave (opt)</FieldLabel>
              <TextInput
                id="cp-lo"
                type="number"
                min={0}
                max={90}
                value={patLeaveOff}
                onChange={(e) => setPatLeaveOff(e.target.value)}
                placeholder="e.g. 14"
                className="text-xs tabular-nums"
              />
            </div>
          </div>
        )}

        {/* Per-Week Shift Checklist Builder */}
        <div className="rounded-card border border-mc-border bg-mc-surface p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-mc-text">
              <input
                type="checkbox"
                checked={enableWeeklyChecklist}
                onChange={(e) => setEnableWeeklyChecklist(e.target.checked)}
                className="h-4 w-4 accent-[var(--mc-accent)]"
              />
              <span>Aktifkan Checklist Rotasi Shift per Minggu ({numWeeks} Minggu)</span>
            </label>
            <span className="text-[11px] text-mc-text-secondary">
              Contoh: 2 minggu Pagi, 2 minggu Malam dalam 90 hari
            </span>
          </div>

          {enableWeeklyChecklist && (
            <div className="mt-3 space-y-3">
              {/* Quick Rotation Generators */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-mc-text-secondary">
                  <Sparkles className="h-3 w-3 text-mc-accent" aria-hidden="true" />
                  Preset:
                </span>
                <button
                  type="button"
                  onClick={() => applyRotationPreset('2W_PM')}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  2W Pagi / 2W Malam
                </button>
                <button
                  type="button"
                  onClick={() => applyRotationPreset('1W_PM')}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  1W Pagi / 1W Malam
                </button>
                <button
                  type="button"
                  onClick={() => applyRotationPreset('2W_PSM')}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  2W Pagi / Siang / Malam
                </button>
                <button
                  type="button"
                  onClick={() => applyRotationPreset('ALL_PAGI')}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  All Pagi
                </button>
                <button
                  type="button"
                  onClick={() => applyRotationPreset('LAST_2W_LEAVE')}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  +2W Cuti Akhir
                </button>
              </div>

              {/* Bulk Multi-Week Checklist Action Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/45 p-2">
                <button
                  type="button"
                  onClick={() =>
                    setCheckedWeeks(
                      checkedWeeks.length === numWeeks
                        ? []
                        : weeklySlots.map((w) => w.weekIndex),
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-ctrl border border-mc-border bg-mc-surface px-2 py-1 text-[11px] font-semibold text-mc-text"
                >
                  <CheckSquare className="h-3 w-3 text-mc-accent" aria-hidden="true" />
                  <span>
                    {checkedWeeks.length === numWeeks ? 'Uncheck All' : 'Check All'}
                  </span>
                </button>
                <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                  {checkedWeeks.length} minggu dipilih
                </span>
                <div className="ml-auto flex flex-wrap items-center gap-1.5">
                  <SelectInput
                    value={bulkActionKey}
                    onChange={(e) => setBulkActionKey(e.target.value)}
                    className="w-auto py-1 text-xs"
                  >
                    {shifts.map((s) => (
                      <option key={s.id} value={s.code}>
                        {s.code} ({s.startTime}-{s.endTime})
                      </option>
                    ))}
                    <option value="__ROSTER_LEAVE__">ROSTER LEAVE (Cuti Field)</option>
                    <option value="__OFF__">OFF (Libur Penuh)</option>
                  </SelectInput>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={checkedWeeks.length === 0}
                    onClick={applyBulkToCheckedWeeks}
                  >
                    Apply ke Checklist
                  </Button>
                  {onCreateShift && (
                    <button
                      type="button"
                      onClick={() => setShowQuickShift((v) => !v)}
                      className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-semibold text-mc-accent"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Custom Jam Shift</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Quick-Add Custom Jam Masuk & Jam Keluar */}
              {onCreateShift && showQuickShift && (
                <div className="space-y-2.5 rounded-card border border-mc-accent/45 bg-mc-accent-soft/45 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-mc-text">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                      <span>Tambah Custom Jam Masuk &amp; Jam Keluar (Foreman / SPV+)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowQuickShift(false)}
                      className="text-[11px] font-semibold text-mc-text-secondary hover:text-mc-text"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <TextInput
                      value={qsCode}
                      onChange={(e) => setQsCode(e.target.value)}
                      placeholder="Kode Shift* (mis. SHIFT_PAGI_12H)"
                      className="font-mono text-xs"
                    />
                    <TextInput
                      value={qsName}
                      onChange={(e) => setQsName(e.target.value)}
                      placeholder="Nama Shift* (mis. Pagi 12 Jam)"
                      className="text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <span className="mb-0.5 block text-[10px] font-semibold text-mc-text-secondary">
                        Jam Masuk*
                      </span>
                      <TextInput
                        type="time"
                        value={qsStart}
                        onChange={(e) => handleQuickShiftTime(e.target.value, qsEnd)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[10px] font-semibold text-mc-text-secondary">
                        Jam Keluar*
                      </span>
                      <TextInput
                        type="time"
                        value={qsEnd}
                        onChange={(e) => handleQuickShiftTime(qsStart, e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="mb-0.5 block text-[10px] font-semibold text-mc-text-secondary">
                        Istirahat (m)
                      </span>
                      <TextInput
                        type="number"
                        min={0}
                        max={240}
                        value={qsBreak}
                        onChange={(e) => setQsBreak(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={busy || !qsCode.trim() || !qsName.trim()}
                        onClick={handleSaveQuickShift}
                        className="w-full"
                      >
                        Simpan Shift
                      </Button>
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-mc-text">
                    <input
                      type="checkbox"
                      checked={qsOvernight}
                      onChange={(e) => setQsOvernight(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
                    />
                    <span>Lintas Malam (Overnight — mis. 19:00 → 07:00)</span>
                  </label>
                </div>
              )}

              {/* Per-Week Checklist Grid */}
              <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {weeklySlots.map((slot) => {
                  const isChecked = checkedWeeks.includes(slot.weekIndex);
                  const startDay = (slot.weekIndex - 1) * 7 + 1;
                  const endDay = Math.min(slot.weekIndex * 7, Number(periodDays) || 90);
                  const currentVal =
                    slot.dayType === 'ROSTER_LEAVE'
                      ? '__ROSTER_LEAVE__'
                      : slot.dayType === 'OFF'
                        ? '__OFF__'
                        : slot.shiftCode || 'SHIFT_PAGI';

                  return (
                    <div
                      key={slot.weekIndex}
                      className={`flex items-center gap-2 rounded-ctrl border px-2.5 py-1.5 text-xs transition ${
                        isChecked
                          ? 'border-mc-accent bg-mc-accent-soft'
                          : 'border-mc-border bg-mc-secondary/25'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleWeekCheck(slot.weekIndex)}
                        aria-label={`Select Week ${slot.weekIndex}`}
                        className="h-4 w-4 shrink-0 accent-[var(--mc-accent)]"
                      />
                      <div className="min-w-[82px]">
                        <div className="font-mono text-[11px] font-bold text-mc-text tabular-nums">
                          Week {slot.weekIndex}
                        </div>
                        <div className="font-mono text-[10px] text-mc-text-secondary tabular-nums">
                          Day {startDay}–{endDay}
                        </div>
                      </div>
                      <SelectInput
                        value={currentVal}
                        onChange={(e) => updateSingleWeek(slot.weekIndex, e.target.value)}
                        className="flex-1 py-1 text-[11px]"
                      >
                        {shifts.map((s) => (
                          <option key={s.id} value={s.code}>
                            {getShortShiftLabel(s.code)} · {s.startTime}-{s.endTime}
                          </option>
                        ))}
                        <option value="__ROSTER_LEAVE__">R-LEAVE (Cuti Roster)</option>
                        <option value="__OFF__">OFF (Libur)</option>
                      </SelectInput>
                    </div>
                  );
                })}
              </div>

              {/* Live Visual Timeline Bar */}
              <div>
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-mc-text-secondary">
                  Preview Timeline ({numWeeks} Minggu)
                </div>
                <div className="flex gap-1 overflow-x-auto pb-1">
                  {weeklySlots.map((slot) => (
                    <div
                      key={slot.weekIndex}
                      className={`min-w-[46px] flex-1 rounded-ctrl border px-1 py-1 text-center font-mono text-[9px] font-bold ${getShiftSlotTone(
                        slot.dayType,
                        slot.shiftCode,
                      )}`}
                    >
                      <div>W{slot.weekIndex}</div>
                      <div className="truncate font-normal">
                        {slot.dayType === 'ROSTER_LEAVE'
                          ? 'R-LV'
                          : slot.dayType === 'OFF'
                            ? 'OFF'
                            : getShortShiftLabel(slot.shiftCode)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="cp-desc">Description / Catatan</FieldLabel>
          <TextInput
            id="cp-desc"
            value={patDesc}
            onChange={(e) => setPatDesc(e.target.value)}
            placeholder="Catatan rotasi kru, jam kerja, atau aturan tutup buku..."
            className="text-xs"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-mc-border pt-4">
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={busy}>
            Save Custom Cycle
          </Button>
        </div>
      </form>
    </GlassModal>
  );
}
