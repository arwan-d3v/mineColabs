'use client';

import { FormEvent, useMemo, useState } from 'react';
import { Clock, Moon, Pencil, Plus, Sun, Trash2 } from 'lucide-react';
import { ShiftTemplateDto } from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, TextInput } from '@/components/ui/FormControls';
import { GlassModal } from '@/components/ui/Surface';

export interface CreateShiftPayload {
  code: string;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  isOvernight: boolean;
}

export interface UpdateShiftPayload {
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  isOvernight: boolean;
}

interface ShiftTemplateModalProps {
  open: boolean;
  onClose: () => void;
  shifts: ShiftTemplateDto[];
  busy: boolean;
  onCreateShift: (payload: CreateShiftPayload) => Promise<void>;
  onUpdateShift: (id: string, payload: UpdateShiftPayload) => Promise<void>;
  onDeactivateShift: (id: string) => Promise<void>;
}

function computeNetHours(startTime: string, endTime: string, breakMinutes: number, isOvernight: boolean): string {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(eh)) return '—';
  const startM = sh * 60 + (sm || 0);
  let endM = eh * 60 + (em || 0);
  if (isOvernight || endM <= startM) {
    endM += 24 * 60;
  }
  const gross = Math.max(0, endM - startM);
  const net = Math.max(0, gross - (breakMinutes || 0));
  return `${(net / 60).toFixed(1)} jam bersih (total ${(gross / 60).toFixed(1)}j − ${breakMinutes || 0}m istirahat)`;
}

export function ShiftTemplateModal({
  open,
  onClose,
  shifts,
  busy,
  onCreateShift,
  onUpdateShift,
  onDeactivateShift,
}: ShiftTemplateModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('16:00');
  const [breakMinutes, setBreakMinutes] = useState('60');
  const [isOvernight, setIsOvernight] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setName('');
    setStartTime('07:00');
    setEndTime('16:00');
    setBreakMinutes('60');
    setIsOvernight(false);
  };

  const handleTimeChange = (nextStart: string, nextEnd: string) => {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    const [sh, sm] = nextStart.split(':').map(Number);
    const [eh, em] = nextEnd.split(':').map(Number);
    if (Number.isFinite(sh) && Number.isFinite(eh)) {
      setIsOvernight(eh * 60 + (em || 0) <= sh * 60 + (sm || 0));
    }
  };

  const startEditing = (s: ShiftTemplateDto) => {
    setEditingId(s.id);
    setCode(s.code);
    setName(s.name);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setBreakMinutes(String(s.breakMinutes));
    setIsOvernight(s.isOvernight);
  };

  const netPreview = useMemo(
    () => computeNetHours(startTime, endTime, Number(breakMinutes) || 0, isOvernight),
    [startTime, endTime, breakMinutes, isOvernight],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (editingId) {
      await onUpdateShift(editingId, {
        name,
        startTime,
        endTime,
        breakMinutes: Number(breakMinutes) || 0,
        isOvernight,
      });
    } else {
      await onCreateShift({
        code,
        name,
        startTime,
        endTime,
        breakMinutes: Number(breakMinutes) || 0,
        isOvernight,
      });
    }
    resetForm();
  };

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title="Custom Jam Masuk & Jam Keluar (Shift Templates)"
      subtitle="Akses khusus Foreman / Supervisor ke atas — tambah atau ubah jam kerja shift & jadwal office untuk roster dan absensi"
    >
      <div className="space-y-4">
        {/* Create / Edit Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-card border border-mc-border bg-mc-surface p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-mc-text">
              {editingId ? (
                <>
                  <Pencil className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  <span>Edit Shift: {code}</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  <span>Buat Custom Jam Masuk &amp; Jam Keluar Baru</span>
                </>
              )}
            </span>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-[11px] font-semibold text-mc-text-secondary hover:text-mc-text"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="st-code">Kode Shift*</FieldLabel>
              <TextInput
                id="st-code"
                required
                disabled={Boolean(editingId)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="SHIFT_PAGI_12H"
                className="font-mono text-xs disabled:opacity-60"
              />
            </div>
            <div>
              <FieldLabel htmlFor="st-name">Nama Shift*</FieldLabel>
              <TextInput
                id="st-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Shift Pagi 12 Jam (06:00–18:00)"
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="st-in">Jam Masuk*</FieldLabel>
              <TextInput
                id="st-in"
                type="time"
                required
                value={startTime}
                onChange={(e) => handleTimeChange(e.target.value, endTime)}
                className="font-mono text-xs tabular-nums"
              />
            </div>
            <div>
              <FieldLabel htmlFor="st-out">Jam Keluar*</FieldLabel>
              <TextInput
                id="st-out"
                type="time"
                required
                value={endTime}
                onChange={(e) => handleTimeChange(startTime, e.target.value)}
                className="font-mono text-xs tabular-nums"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <FieldLabel htmlFor="st-break">Istirahat (menit)</FieldLabel>
              <TextInput
                id="st-break"
                type="number"
                min={0}
                max={240}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(e.target.value)}
                className="font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/45 px-3 py-2 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-medium text-mc-text">
              <input
                type="checkbox"
                checked={isOvernight}
                onChange={(e) => setIsOvernight(e.target.checked)}
                className="h-4 w-4 accent-[var(--mc-accent)]"
              />
              <span>Shift Lintas Malam (Overnight)</span>
            </label>
            <span className="font-mono text-[11px] font-semibold text-mc-accent tabular-nums">
              {netPreview}
            </span>
          </div>

          <div className="flex justify-end gap-2">
            {editingId && (
              <Button type="button" variant="secondary" size="sm" onClick={resetForm}>
                Batal
              </Button>
            )}
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              {editingId ? 'Simpan Perubahan Jam Shift' : 'Simpan Custom Shift'}
            </Button>
          </div>
        </form>

        {/* Active Shift Templates List */}
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
            Daftar Shift Aktif ({shifts.length})
          </div>
          <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {shifts.map((s) => (
              <div
                key={s.id}
                className={`flex items-center justify-between gap-2 rounded-card border px-3 py-2.5 text-xs ${
                  editingId === s.id
                    ? 'border-mc-accent bg-mc-accent-soft'
                    : 'border-mc-border bg-mc-surface'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-mc-accent">{s.code}</span>
                    <span className="truncate font-semibold text-mc-text">{s.name}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold ${
                        s.isOvernight
                          ? 'border-[#6366F1]/40 bg-[#6366F1]/14 text-[#4338CA] dark:text-[#C7D2FE]'
                          : 'border-status-info-border bg-status-info-bg text-status-info'
                      }`}
                    >
                      {s.isOvernight ? (
                        <Moon className="h-2.5 w-2.5" aria-hidden="true" />
                      ) : (
                        <Sun className="h-2.5 w-2.5" aria-hidden="true" />
                      )}
                      {s.isOvernight ? 'OVERNIGHT' : 'DAY'}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                    <Clock className="h-3 w-3 text-mc-accent" aria-hidden="true" />
                    <span>
                      Masuk <strong className="text-mc-text">{s.startTime}</strong> → Keluar{' '}
                      <strong className="text-mc-text">{s.endTime}</strong>
                    </span>
                    <span>· Istirahat {s.breakMinutes}m</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditing(s)}
                    title="Edit jam masuk / jam keluar"
                    className="tactile-btn-secondary inline-flex h-8 items-center gap-1 rounded-ctrl px-2 text-[11px] font-semibold text-mc-text"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onDeactivateShift(s.id)}
                    title="Nonaktifkan shift"
                    aria-label={`Deactivate ${s.code}`}
                    className="rounded-ctrl p-1.5 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </GlassModal>
  );
}
