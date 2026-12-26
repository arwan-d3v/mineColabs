'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, CalendarPlus, CheckSquare, Lock, RotateCcw, Unlock } from 'lucide-react';
import {
  EmployeeDto,
  RosterCalendarResponseDto,
  RosterPeriodDto,
  ShiftTemplateDto,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { GlassModal } from '@/components/ui/Surface';
import { getRosterCellVisual } from './workforce-helpers';

interface PeriodPlannerModalProps {
  open: boolean;
  onClose: () => void;
  initialTab: 'assign' | 'periods';
  initialEmployeeId?: string;
  initialPreselectDate?: string;
  employees: EmployeeDto[];
  shifts: ShiftTemplateDto[];
  periods: RosterPeriodDto[];
  roster: RosterCalendarResponseDto | null;
  selectedPeriodId: string;
  busy: boolean;
  canClosePeriod?: boolean;
  canReopenPeriod?: boolean;
  onSelectPeriod: (periodId: string) => void;
  onTogglePeriodClosed?: (period: RosterPeriodDto, nextClosed: boolean) => Promise<void>;
  onCreatePeriod: (payload: {
    code: string;
    name: string;
    startDate: string;
    endDate: string;
    cutoffDay: number;
    isDefault: boolean;
    notes?: string;
  }) => Promise<void>;
  onBulkAssignOverrides: (payload: {
    employeeId: string;
    dates: string[];
    dayType?: 'WORK' | 'NS' | 'LS' | 'OFF' | 'OTW' | 'ROSTER_LEAVE' | 'OS';
    shiftTemplateId?: string | null;
    respectFixedOff?: boolean;
    clear?: boolean;
    notes?: string;
  }) => Promise<void>;
}

export function PeriodPlannerModal({
  open,
  onClose,
  initialTab,
  initialEmployeeId,
  initialPreselectDate,
  employees,
  shifts,
  periods,
  roster,
  selectedPeriodId,
  busy,
  canClosePeriod = false,
  canReopenPeriod = false,
  onSelectPeriod,
  onTogglePeriodClosed,
  onCreatePeriod,
  onBulkAssignOverrides,
}: PeriodPlannerModalProps) {
  const [mode, setMode] = useState<'assign' | 'periods'>(initialTab);

  // Assign Shift per Week / Day state
  const [empId, setEmpId] = useState(initialEmployeeId || '');
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [targetAction, setTargetAction] = useState<string>('');
  const [respectFixedOff, setRespectFixedOff] = useState<boolean>(true);
  const [overrideNotes, setOverrideNotes] = useState('');

  // Create Closing Period (Periode Tutup Buku) state
  const [periodCode, setPeriodCode] = useState('');
  const [periodName, setPeriodName] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [cutoffDay, setCutoffDay] = useState('20');
  const [isDefault, setIsDefault] = useState(false);
  const [periodNotes, setPeriodNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(initialTab);
    if (initialEmployeeId) {
      setEmpId(initialEmployeeId);
    } else if (!empId && employees.length > 0) {
      setEmpId(employees[0].id);
    }
    if (initialPreselectDate) {
      setSelectedDates([initialPreselectDate]);
    } else {
      setSelectedDates([]);
    }
    if (!targetAction && shifts.length > 0) {
      setTargetAction(shifts[0].id);
    }
  }, [open, initialTab, initialEmployeeId, initialPreselectDate, employees, shifts, empId, targetAction]);

  const activeEmployeeRow = useMemo(
    () => roster?.rows.find((r) => r.employeeId === empId) ?? null,
    [roster, empId],
  );

  const cellByDate = useMemo(() => {
    const map = new Map<string, NonNullable<typeof activeEmployeeRow>['days'][number]>();
    activeEmployeeRow?.days.forEach((d) => map.set(d.date, d));
    return map;
  }, [activeEmployeeRow]);

  const toggleDate = (date: string) => {
    setSelectedDates((prev) =>
      prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date],
    );
  };

  const toggleWeekDates = (weekDates: string[]) => {
    const allChecked = weekDates.every((d) => selectedDates.includes(d));
    if (allChecked) {
      setSelectedDates((prev) => prev.filter((d) => !weekDates.includes(d)));
    } else {
      setSelectedDates((prev) => Array.from(new Set([...prev, ...weekDates])));
    }
  };

  const applyClosingPreset = (
    preset: 'TB_16_15' | 'TB_21_20' | 'TB_26_25' | 'CAL_MONTH' | 'CYCLE_90D',
  ) => {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    if (preset === 'TB_16_15') {
      const s = new Date(Date.UTC(y, m - 1, 16));
      const e = new Date(Date.UTC(y, m, 15));
      setPeriodCode(`TB-${y}${String(m + 1).padStart(2, '0')}-1615`);
      setPeriodName(`Tutup Buku ${e.toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' })} (16–15)`);
      setPeriodStart(fmt(s));
      setPeriodEnd(fmt(e));
      setCutoffDay('15');
    } else if (preset === 'TB_21_20') {
      const s = new Date(Date.UTC(y, m - 1, 21));
      const e = new Date(Date.UTC(y, m, 20));
      setPeriodCode(`TB-${y}${String(m + 1).padStart(2, '0')}-2120`);
      setPeriodName(`Tutup Buku ${e.toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' })} (21–20)`);
      setPeriodStart(fmt(s));
      setPeriodEnd(fmt(e));
      setCutoffDay('20');
    } else if (preset === 'TB_26_25') {
      const s = new Date(Date.UTC(y, m - 1, 26));
      const e = new Date(Date.UTC(y, m, 25));
      setPeriodCode(`TB-${y}${String(m + 1).padStart(2, '0')}-2625`);
      setPeriodName(`Tutup Buku ${e.toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' })} (26–25)`);
      setPeriodStart(fmt(s));
      setPeriodEnd(fmt(e));
      setCutoffDay('25');
    } else if (preset === 'CAL_MONTH') {
      const s = new Date(Date.UTC(y, m, 1));
      const e = new Date(Date.UTC(y, m + 1, 0));
      setPeriodCode(`CAL-${y}${String(m + 1).padStart(2, '0')}`);
      setPeriodName(`Bulan Kalender ${s.toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`);
      setPeriodStart(fmt(s));
      setPeriodEnd(fmt(e));
      setCutoffDay(String(e.getUTCDate()));
    } else {
      const s = new Date(Date.UTC(y, m, 1));
      const e = new Date(s.getTime() + 89 * 86400_000);
      setPeriodCode(`ROT90-${y}${String(m + 1).padStart(2, '0')}`);
      setPeriodName(`Periode Rotasi 90 Hari (${fmt(s)} s/d ${fmt(e)})`);
      setPeriodStart(fmt(s));
      setPeriodEnd(fmt(e));
      setCutoffDay('30');
    }
  };

  const handleApplyOverrides = async () => {
    if (!empId || selectedDates.length === 0) return;

    if (targetAction === '__CLEAR__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        clear: true,
      });
      setSelectedDates([]);
      return;
    }

    if (targetAction === '__OFF__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        dayType: 'OFF',
        shiftTemplateId: null,
        notes: overrideNotes || undefined,
      });
      setSelectedDates([]);
      return;
    }

    if (targetAction === '__NS__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        dayType: 'NS',
        shiftTemplateId: null,
        respectFixedOff,
        notes: overrideNotes || undefined,
      });
      setSelectedDates([]);
      return;
    }

    if (targetAction === '__LS__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        dayType: 'LS',
        shiftTemplateId: null,
        notes: overrideNotes || 'Custom Long Shift Pengawasan',
      });
      setSelectedDates([]);
      return;
    }

    if (targetAction === '__OTW__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        dayType: 'OTW',
        shiftTemplateId: null,
        notes: overrideNotes || undefined,
      });
      setSelectedDates([]);
      return;
    }

    if (targetAction === '__OS__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        dayType: 'OS',
        shiftTemplateId: null,
        notes: overrideNotes || undefined,
      });
      setSelectedDates([]);
      return;
    }

    if (targetAction === '__ROSTER_LEAVE__') {
      await onBulkAssignOverrides({
        employeeId: empId,
        dates: selectedDates,
        dayType: 'ROSTER_LEAVE',
        shiftTemplateId: null,
        notes: overrideNotes || undefined,
      });
      setSelectedDates([]);
      return;
    }

    const chosenShift = shifts.find((s) => s.id === targetAction);
    const derivedType = chosenShift?.isOvernight
      ? 'NS'
      : chosenShift?.code === 'LONG_SHIFT'
        ? 'LS'
        : 'WORK';

    await onBulkAssignOverrides({
      employeeId: empId,
      dates: selectedDates,
      dayType: derivedType,
      shiftTemplateId: targetAction,
      respectFixedOff: derivedType === 'WORK' || derivedType === 'NS' ? respectFixedOff : false,
      notes: overrideNotes || undefined,
    });
    setSelectedDates([]);
  };

  const handleCreatePeriodSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!periodCode || !periodName || !periodStart || !periodEnd) return;
    await onCreatePeriod({
      code: periodCode,
      name: periodName,
      startDate: periodStart,
      endDate: periodEnd,
      cutoffDay: Number(cutoffDay) || 20,
      isDefault,
      notes: periodNotes || undefined,
    });
    setPeriodCode('');
    setPeriodName('');
    setPeriodNotes('');
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      title="Periode Tutup Buku & Checklist Shift per Minggu/Hari"
      subtitle="Pilih minggu atau hari tertentu dalam periode tutup buku untuk assign Shift Pagi, Shift Malam, Non-Staff Office, atau Off/Cuti"
    >
      {/* Internal Mode Tabs */}
      <div className="mb-4 flex gap-2 border-b border-mc-border pb-3">
        <button
          type="button"
          onClick={() => setMode('assign')}
          className={`inline-flex items-center gap-1.5 rounded-ctrl px-3 py-1.5 text-xs font-semibold ${
            mode === 'assign' ? 'tactile-btn-primary' : 'tactile-btn-secondary'
          }`}
        >
          <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Checklist Shift per Minggu / Hari</span>
        </button>
        <button
          type="button"
          onClick={() => setMode('periods')}
          className={`inline-flex items-center gap-1.5 rounded-ctrl px-3 py-1.5 text-xs font-semibold ${
            mode === 'periods' ? 'tactile-btn-primary' : 'tactile-btn-secondary'
          }`}
        >
          <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Periode Tutup Buku ({periods.length})</span>
        </button>
      </div>

      {/* ================================================================ */}
      {/* TAB A: PER-WEEK & PER-DAY SHIFT CHECKLIST ASSIGNER               */}
      {/* ================================================================ */}
      {mode === 'assign' && (
        <div className="space-y-4">
          {roster?.period?.isClosed && (
            <div className="flex items-start gap-2.5 rounded-card border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 text-xs text-status-warning">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <span className="font-bold">Periode Tutup Buku Dikunci ({roster.period.code}):</span>{' '}
                Perubahan shift, absensi, dan callout pada rentang {roster.from} s/d {roster.to} dinonaktifkan agar data Payroll tetap konsisten. Hubungi Admin HR untuk membuka kunci periode jika diperlukan revisi.
              </div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="pp-emp">Pilih Karyawan*</FieldLabel>
              <SelectInput
                id="pp-emp"
                value={empId}
                onChange={(e) => {
                  setEmpId(e.target.value);
                  setSelectedDates([]);
                }}
                className="text-xs"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.employeeCode} — {e.fullName}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel>Periode Aktif Saat Ini</FieldLabel>
              <div className="rounded-ctrl border border-mc-border bg-mc-secondary/45 px-3 py-2 font-mono text-xs text-mc-text tabular-nums">
                {roster
                  ? `${roster.from} → ${roster.to} (${roster.totalDays} hari · ${roster.weeks.length} minggu)`
                  : 'Loading...'}
              </div>
            </div>
          </div>

          {/* Quick Selection Helpers */}
          {roster && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/35 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedDates(roster.dates)}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  Pilih Semua ({roster.dates.length}d)
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDates([])}
                  className="tactile-btn-secondary rounded-ctrl px-2 py-1 text-[11px] font-semibold"
                >
                  Reset Pilihan
                </button>
              </div>
              <span className="font-mono text-[11px] font-bold text-mc-accent tabular-nums">
                {selectedDates.length} hari tercentang
              </span>
            </div>
          )}

          {/* Week-by-Week Checklist Cards */}
          <div className="max-h-[42vh] space-y-2.5 overflow-y-auto pr-1">
            {roster?.weeks.map((wk) => {
              const allWeekChecked = wk.dates.every((d) => selectedDates.includes(d));
              const someWeekChecked =
                !allWeekChecked && wk.dates.some((d) => selectedDates.includes(d));

              return (
                <div
                  key={wk.weekIndex}
                  className={`rounded-card border p-3 transition ${
                    allWeekChecked
                      ? 'border-mc-accent bg-mc-accent-soft/60'
                      : 'border-mc-border bg-mc-surface'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-mc-text">
                      <input
                        type="checkbox"
                        checked={allWeekChecked}
                        ref={(el) => {
                          if (el) el.indeterminate = someWeekChecked;
                        }}
                        onChange={() => toggleWeekDates(wk.dates)}
                        className="h-4 w-4 accent-[var(--mc-accent)]"
                      />
                      <span>
                        Minggu {wk.weekIndex}{' '}
                        <span className="font-mono font-normal text-mc-text-secondary">
                          ({wk.startDate.slice(5)} – {wk.endDate.slice(5)})
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => toggleWeekDates(wk.dates)}
                      className="inline-flex items-center gap-1 rounded-ctrl px-2 py-0.5 text-[10px] font-semibold text-mc-accent hover:bg-mc-accent-soft"
                    >
                      <CheckSquare className="h-3 w-3" aria-hidden="true" />
                      <span>{allWeekChecked ? 'Batal Minggu' : 'Centang 1 Minggu'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
                    {wk.dates.map((dateStr) => {
                      const checked = selectedDates.includes(dateStr);
                      const cell = cellByDate.get(dateStr);
                      const visual = cell ? getRosterCellVisual(cell) : null;
                      const dayName = new Date(`${dateStr}T00:00:00Z`).toLocaleDateString(
                        'id-ID',
                        { weekday: 'short', timeZone: 'UTC' },
                      );

                      return (
                        <button
                          key={dateStr}
                          type="button"
                          onClick={() => toggleDate(dateStr)}
                          className={`relative flex flex-col items-center rounded-ctrl border px-1.5 py-1.5 text-center transition ${
                            checked
                              ? 'border-mc-accent bg-mc-accent-soft ring-1 ring-mc-accent'
                              : 'border-mc-border bg-mc-secondary/25 hover:border-mc-border-strong'
                          }`}
                        >
                          <span className="text-[10px] font-medium text-mc-text-secondary">
                            {dayName}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-mc-text tabular-nums">
                            {dateStr.slice(8)}/{dateStr.slice(5, 7)}
                          </span>
                          {visual && (
                            <span
                              className={`mt-1 w-full truncate rounded border px-1 py-0.5 font-mono text-[9px] font-bold ${visual.classes}`}
                            >
                              {visual.label}
                            </span>
                          )}
                          {cell?.isOverride && (
                            <span
                              title="Manual override active"
                              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-mc-accent"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Target Shift Assignment Bar */}
          <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-3">
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="pp-target">Assign Shift / Status</FieldLabel>
                <SelectInput
                  id="pp-target"
                  value={targetAction}
                  onChange={(e) => setTargetAction(e.target.value)}
                  className="text-xs"
                >
                  <optgroup label="Kode Roster Tambang">
                    <option value="__NS__">NS — Night Shift (Shift Malam)</option>
                    <option value="__LS__">LS — Custom Long Shift Pengawasan (SPV / FM)</option>
                    <option value="__OFF__">OFF — Hari Libur / Rest Transisi</option>
                    <option value="__OTW__">OTW — On The Way (Perjalanan Pulang)</option>
                    <option value="__ROSTER_LEAVE__">RR — Rest &amp; Recreation (Cuti Roster)</option>
                    <option value="__OS__">OS — On Site (Kedatangan / Induksi)</option>
                  </optgroup>
                  <optgroup label="Template Shift Spesifik (DS / Office / Custom)">
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} ({s.startTime}–{s.endTime})
                      </option>
                    ))}
                  </optgroup>
                  <option value="__CLEAR__">↺ Reset ke Siklus Default</option>
                </SelectInput>
              </div>
              <div>
                <FieldLabel htmlFor="pp-note">Catatan Override (Opsional)</FieldLabel>
                <TextInput
                  id="pp-note"
                  value={overrideNotes}
                  onChange={(e) => setOverrideNotes(e.target.value)}
                  placeholder="Mis. Rolling 2W Malam tutup buku"
                  className="text-xs"
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  variant={targetAction === '__CLEAR__' ? 'secondary' : 'primary'}
                  size="sm"
                  disabled={busy || !empId || selectedDates.length === 0 || Boolean(roster?.period?.isClosed)}
                  onClick={handleApplyOverrides}
                  className="w-full"
                >
                  {targetAction === '__CLEAR__' ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reset ({selectedDates.length}d)</span>
                    </>
                  ) : (
                    <span>Simpan ke {selectedDates.length} Hari Terpilih</span>
                  )}
                </Button>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-mc-border/70 pt-2 text-[11px]">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-mc-text">
                <input
                  type="checkbox"
                  checked={respectFixedOff}
                  onChange={(e) => setRespectFixedOff(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
                />
                <span>
                  Tetap hormati <strong>Fixed Weekly OFF</strong> karyawan saat assign DS / NS
                </span>
              </label>
              {activeEmployeeRow && activeEmployeeRow.fixedOffWeekdays.length > 0 && (
                <span className="font-mono text-[10px] text-mc-accent">
                  Fixed OFF aktif: {activeEmployeeRow.fixedOffWeekdays.map((d) => ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'][d]).join(', ')}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB B: MANAGE CLOSING PERIODS (PERIODE TUTUP BUKU)               */}
      {/* ================================================================ */}
      {mode === 'periods' && (
        <div className="space-y-4">
          {/* Quick Presets */}
          <div className="rounded-card border border-mc-border bg-mc-secondary/35 p-3">
            <div className="mb-2 text-xs font-semibold text-mc-text">
              Template Cepat Periode Tutup Buku (Customisable)
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyClosingPreset('TB_16_15')}
                className="tactile-btn-primary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold"
              >
                Tutup Buku Tgl 16–15 (Standar)
              </button>
              <button
                type="button"
                onClick={() => applyClosingPreset('TB_21_20')}
                className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold"
              >
                Tutup Buku Tgl 21–20
              </button>
              <button
                type="button"
                onClick={() => applyClosingPreset('TB_26_25')}
                className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold"
              >
                Tutup Buku Tgl 26–25 (1 Bln)
              </button>
              <button
                type="button"
                onClick={() => applyClosingPreset('CAL_MONTH')}
                className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold"
              >
                1 Bulan Kalender
              </button>
              <button
                type="button"
                onClick={() => applyClosingPreset('CYCLE_90D')}
                className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold"
              >
                Periode 90 Hari (13 Minggu)
              </button>
            </div>
          </div>

          {/* Create Custom Closing Period Form */}
          <form onSubmit={handleCreatePeriodSubmit} className="space-y-3 rounded-card border border-mc-border bg-mc-surface p-3.5">
            <div className="text-xs font-bold text-mc-text">
              Buat Periode Tutup Buku / Custom Period Baru
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="np-code">Period Code*</FieldLabel>
                <TextInput
                  id="np-code"
                  required
                  value={periodCode}
                  onChange={(e) => setPeriodCode(e.target.value)}
                  placeholder="TB-2026-12"
                  className="font-mono text-xs"
                />
              </div>
              <div>
                <FieldLabel htmlFor="np-name">Nama Periode*</FieldLabel>
                <TextInput
                  id="np-name"
                  required
                  value={periodName}
                  onChange={(e) => setPeriodName(e.target.value)}
                  placeholder="Tutup Buku Des 2026 (21 Nov – 20 Des)"
                  className="text-xs"
                />
              </div>
              <div>
                <FieldLabel htmlFor="np-start">Tanggal Mulai*</FieldLabel>
                <TextInput
                  id="np-start"
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="text-xs tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="np-end">Tanggal Tutup Buku (Akhir)*</FieldLabel>
                <TextInput
                  id="np-end"
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="np-cut">Cutoff Day (Tgl)</FieldLabel>
                <TextInput
                  id="np-cut"
                  type="number"
                  min={1}
                  max={31}
                  value={cutoffDay}
                  onChange={(e) => setCutoffDay(e.target.value)}
                  className="text-xs tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="np-notes">Catatan</FieldLabel>
                <TextInput
                  id="np-notes"
                  value={periodNotes}
                  onChange={(e) => setPeriodNotes(e.target.value)}
                  placeholder="Mis. Payroll & absensi tutup buku bulanan"
                  className="text-xs"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-mc-text">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="h-4 w-4 accent-[var(--mc-accent)]"
                />
                <span>Jadikan periode default aktif</span>
              </label>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                Simpan Periode
              </Button>
            </div>
          </form>

          {/* Existing Saved Periods */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              Daftar Periode Tersimpan
            </div>
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {periods.map((p) => {
                const active = selectedPeriodId === p.id;
                const canToggleThis = p.isClosed ? canReopenPeriod : canClosePeriod;
                return (
                  <div
                    key={p.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-card border px-3 py-2.5 text-xs ${
                      active
                        ? 'border-mc-accent bg-mc-accent-soft'
                        : 'border-mc-border bg-mc-surface'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-mc-accent">{p.code}</span>
                        <span className="truncate font-semibold text-mc-text">{p.name}</span>
                        {p.isDefault && (
                          <span className="rounded-ctrl border border-status-success-border bg-status-success-bg px-1.5 py-0.5 text-[10px] font-semibold text-status-success">
                            DEFAULT
                          </span>
                        )}
                        {p.isClosed && (
                          <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-warning-border bg-status-warning-bg px-1.5 py-0.5 text-[10px] font-bold text-status-warning">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            CLOSED
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                        {p.startDate.slice(0, 10)} → {p.endDate.slice(0, 10)} · Cutoff tgl {p.cutoffDay}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onTogglePeriodClosed && canToggleThis && (
                        <Button
                          type="button"
                          variant={p.isClosed ? 'secondary' : 'danger'}
                          size="sm"
                          disabled={busy}
                          onClick={() => onTogglePeriodClosed(p, !p.isClosed)}
                          title={
                            p.isClosed
                              ? 'Buka kunci periode tutup buku (Admin HR / Super Admin)'
                              : 'Kunci periode tutup buku agar roster & absensi tidak berubah'
                          }
                        >
                          {p.isClosed ? (
                            <>
                              <Unlock className="h-3 w-3" aria-hidden="true" />
                              <span>Buka Kunci</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              <span>Tutup Buku</span>
                            </>
                          )}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant={active ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={() => {
                          onSelectPeriod(p.id);
                          setMode('assign');
                        }}
                      >
                        {active ? 'Aktif' : 'Buka'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </GlassModal>
  );
}
