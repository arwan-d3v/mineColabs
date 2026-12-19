'use client';

import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Plus, Send, ShieldCheck, Trash2 } from 'lucide-react';
import {
  CompensationChangeRequestDto,
  CompensationLineItemDto,
  CompensationProfileDto,
  PtkpStatus,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { useI18n } from '@/lib/i18n-context';

const PTKP_OPTIONS: Array<{ value: PtkpStatus; label: string }> = [
  { value: 'TK/0', label: 'TK/0 — Tidak Kawin, 0 Tanggungan (TER A)' },
  { value: 'TK/1', label: 'TK/1 — Tidak Kawin, 1 Tanggungan (TER A)' },
  { value: 'K/0', label: 'K/0 — Kawin, 0 Tanggungan (TER A)' },
  { value: 'TK/2', label: 'TK/2 — Tidak Kawin, 2 Tanggungan (TER B)' },
  { value: 'TK/3', label: 'TK/3 — Tidak Kawin, 3 Tanggungan (TER B)' },
  { value: 'K/1', label: 'K/1 — Kawin, 1 Tanggungan (TER B)' },
  { value: 'K/2', label: 'K/2 — Kawin, 2 Tanggungan (TER B)' },
  { value: 'K/3', label: 'K/3 — Kawin, 3 Tanggungan (TER C)' },
];

export type CompensationProfilePayload = Omit<
  CompensationProfileDto,
  'id' | 'employeeId' | 'isHrVerified' | 'verifiedById' | 'verifiedAt'
> & {
  reason?: string;
  verify?: boolean;
};

interface CompensationProfileFormProps {
  profile: CompensationProfileDto;
  mode?: 'employee' | 'hr';
  pendingChangeRequest?: CompensationChangeRequestDto | null;
  busy?: boolean;
  onSave: (payload: CompensationProfilePayload) => Promise<void>;
  onCancel?: () => void;
  onJumpToSimulator?: () => void;
}

export function CompensationProfileForm({
  profile,
  mode = 'employee',
  pendingChangeRequest = null,
  busy = false,
  onSave,
  onCancel,
  onJumpToSimulator,
}: CompensationProfileFormProps) {
  const { t } = useI18n();

  // If employee already has a pending change request on a verified profile, prefill proposed values
  const seed =
    mode === 'employee' && pendingChangeRequest?.proposedData
      ? { ...profile, ...pendingChangeRequest.proposedData }
      : profile;

  const [gradeLabel, setGradeLabel] = useState(seed.gradeLabel);
  const [contractType, setContractType] = useState(seed.contractType);
  const [pohLocation, setPohLocation] = useState(seed.pohLocation);
  const [workLocation, setWorkLocation] = useState(seed.workLocation);
  const [ptkpStatus, setPtkpStatus] = useState<PtkpStatus>(seed.ptkpStatus);
  const [isCampProvided, setIsCampProvided] = useState(seed.isCampProvided);

  const [basicSalary, setBasicSalary] = useState(String(seed.basicSalary));
  const [accomFixedRate, setAccomFixedRate] = useState(String(seed.accomFixedRate));
  const [accomFixedDays, setAccomFixedDays] = useState(String(seed.accomFixedDays));
  const [accomDailyRate, setAccomDailyRate] = useState(String(seed.accomDailyRate));
  const [accomZeroAlpaRate, setAccomZeroAlpaRate] = useState(String(seed.accomZeroAlpaRate));
  const [fieldDailyRate, setFieldDailyRate] = useState(String(seed.fieldDailyRate));
  const [fieldNoAbsenceRate, setFieldNoAbsenceRate] = useState(String(seed.fieldNoAbsenceRate));
  const [nightShiftRate, setNightShiftRate] = useState(String(seed.nightShiftRate));

  const [includeFixedInOtBase, setIncludeFixedInOtBase] = useState(seed.includeFixedInOtBase);
  const [includeFixedInBpjsBase, setIncludeFixedInBpjsBase] = useState(seed.includeFixedInBpjsBase);
  const [workPatternDays, setWorkPatternDays] = useState(String(seed.workPatternDays));
  const [defaultShiftHours, setDefaultShiftHours] = useState(String(seed.defaultShiftHours));

  const [jkkRatePct, setJkkRatePct] = useState(String(seed.jkkRatePct));
  const [jkmRatePct, setJkmRatePct] = useState(String(seed.jkmRatePct));
  const [bpjsKesEmpPct, setBpjsKesEmpPct] = useState(String(seed.bpjsKesEmpPct));
  const [bpjsKesCompPct, setBpjsKesCompPct] = useState(String(seed.bpjsKesCompPct));
  const [bpjsKesCap, setBpjsKesCap] = useState(String(seed.bpjsKesCap));
  const [jhtEmpPct, setJhtEmpPct] = useState(String(seed.jhtEmpPct));
  const [jpEmpPct, setJpEmpPct] = useState(String(seed.jpEmpPct));
  const [jpCap, setJpCap] = useState(String(seed.jpCap));
  const [naturaTaxEstimate, setNaturaTaxEstimate] = useState(String(seed.naturaTaxEstimate));

  const [bankName, setBankName] = useState(seed.bankName || '');
  const [bankAccountNo, setBankAccountNo] = useState(seed.bankAccountNo || '');
  const [notes, setNotes] = useState(seed.notes || '');
  const [reason, setReason] = useState(pendingChangeRequest?.reason || '');
  const [verifyOnSave, setVerifyOnSave] = useState<boolean>(
    mode === 'hr' ? true : profile.isHrVerified,
  );
  const [customAllowances, setCustomAllowances] = useState<CompensationLineItemDto[]>(
    seed.customAllowances || [],
  );
  const [customDeductions, setCustomDeductions] = useState<CompensationLineItemDto[]>(
    seed.customDeductions || [],
  );

  useEffect(() => {
    const src =
      mode === 'employee' && pendingChangeRequest?.proposedData
        ? { ...profile, ...pendingChangeRequest.proposedData }
        : profile;
    setGradeLabel(src.gradeLabel);
    setContractType(src.contractType);
    setPohLocation(src.pohLocation);
    setWorkLocation(src.workLocation);
    setPtkpStatus(src.ptkpStatus);
    setIsCampProvided(src.isCampProvided);
    setBasicSalary(String(src.basicSalary));
    setAccomFixedRate(String(src.accomFixedRate));
    setAccomFixedDays(String(src.accomFixedDays));
    setAccomDailyRate(String(src.accomDailyRate));
    setAccomZeroAlpaRate(String(src.accomZeroAlpaRate));
    setFieldDailyRate(String(src.fieldDailyRate));
    setFieldNoAbsenceRate(String(src.fieldNoAbsenceRate));
    setNightShiftRate(String(src.nightShiftRate));
    setIncludeFixedInOtBase(src.includeFixedInOtBase);
    setIncludeFixedInBpjsBase(src.includeFixedInBpjsBase);
    setWorkPatternDays(String(src.workPatternDays));
    setDefaultShiftHours(String(src.defaultShiftHours));
    setJkkRatePct(String(src.jkkRatePct));
    setJkmRatePct(String(src.jkmRatePct));
    setBpjsKesEmpPct(String(src.bpjsKesEmpPct));
    setBpjsKesCompPct(String(src.bpjsKesCompPct));
    setBpjsKesCap(String(src.bpjsKesCap));
    setJhtEmpPct(String(src.jhtEmpPct));
    setJpEmpPct(String(src.jpEmpPct));
    setJpCap(String(src.jpCap));
    setNaturaTaxEstimate(String(src.naturaTaxEstimate));
    setBankName(src.bankName || '');
    setBankAccountNo(src.bankAccountNo || '');
    setNotes(src.notes || '');
    setReason(pendingChangeRequest?.reason || '');
    setVerifyOnSave(mode === 'hr' ? true : profile.isHrVerified);
    setCustomAllowances(src.customAllowances || []);
    setCustomDeductions(src.customDeductions || []);
  }, [profile, mode, pendingChangeRequest]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave({
      gradeLabel: gradeLabel.trim(),
      contractType: contractType.trim(),
      pohLocation: pohLocation.trim(),
      workLocation: workLocation.trim(),
      ptkpStatus,
      isCampProvided,
      basicSalary: Number(basicSalary) || 0,
      accomFixedRate: Number(accomFixedRate) || 0,
      accomFixedDays: Number(accomFixedDays) || 0,
      accomDailyRate: Number(accomDailyRate) || 0,
      accomZeroAlpaRate: Number(accomZeroAlpaRate) || 0,
      fieldDailyRate: Number(fieldDailyRate) || 0,
      fieldNoAbsenceRate: Number(fieldNoAbsenceRate) || 0,
      nightShiftRate: Number(nightShiftRate) || 0,
      includeFixedInOtBase,
      includeFixedInBpjsBase,
      workPatternDays: Number(workPatternDays) || 6,
      defaultShiftHours: Number(defaultShiftHours) || 12.5,
      jkkRatePct: Number(jkkRatePct) || 0,
      jkmRatePct: Number(jkmRatePct) || 0,
      bpjsKesEmpPct: Number(bpjsKesEmpPct) || 0,
      bpjsKesCompPct: Number(bpjsKesCompPct) || 0,
      bpjsKesCap: Number(bpjsKesCap) || 12000000,
      jhtEmpPct: Number(jhtEmpPct) || 0,
      jpEmpPct: Number(jpEmpPct) || 0,
      jpCap: Number(jpCap) || 10547400,
      naturaTaxEstimate: Number(naturaTaxEstimate) || 0,
      bankName: bankName.trim(),
      bankAccountNo: bankAccountNo.trim(),
      notes: notes.trim(),
      customAllowances: customAllowances.filter((x) => x.label.trim()),
      customDeductions: customDeductions.filter((x) => x.label.trim()),
      ...(mode === 'employee' && reason.trim() ? { reason: reason.trim() } : {}),
      ...(mode === 'hr' ? { verify: verifyOnSave } : {}),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Contextual Flow Guidance Banner */}
      {mode === 'employee' && profile.isHrVerified && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <div className="font-bold">
                {t(
                  'Profil Resmi Terverifikasi HR — Mode Pengajuan Perubahan',
                  'HR Verified Official Profile — Change Request Mode',
                )}
              </div>
              <div className="mt-0.5 text-[11px] opacity-90">
                {t(
                  'Anda tetap dapat mengisi perubahan di bawah dan mengirimkannya ke Admin HR untuk diverifikasi. Slip gaji resmi tetap menggunakan angka terverifikasi sampai Admin HR menyetujui pengajuan Anda.',
                  'You can still edit fields below and submit a Change Request for HR Admin approval. Your official payslip stays protected until HR approves.',
                )}
              </div>
            </div>
          </div>
          {onJumpToSimulator && (
            <Button type="button" variant="secondary" size="sm" onClick={onJumpToSimulator}>
              {t('Buka Simulator', 'Open Simulator')}
            </Button>
          )}
        </div>
      )}

      {mode === 'employee' && !profile.isHrVerified && (
        <div className="flex items-start gap-2 rounded-card border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 text-xs text-status-warning">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <div className="font-bold">
              {t(
                'Status Self Input — Menunggu Verifikasi Admin HR',
                'Self Input Status — Awaiting HR Admin Verification',
              )}
            </div>
            <div className="mt-0.5 text-[11px] opacity-90">
              {t(
                'Silakan lengkapi sesuai Offering Letter / Slip Gaji Anda. Saat disimpan, estimasi slip Anda langsung terhitung dan otomatis masuk ke antrean verifikasi Admin HR.',
                'Fill in your Offering Letter / Payslip rates. Saving updates your personal estimate immediately and queues it for HR Admin verification.',
              )}
            </div>
          </div>
        </div>
      )}

      {/* Section 1: Contract, Grade & PTKP */}
      <div className="rounded-card border border-mc-border bg-mc-surface p-4">
        <div className="mb-3 text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
          1. {t('Identitas Kontrak, Golongan & PTKP', 'Contract, Grade & Tax Status (PTKP)')}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <FieldLabel>{t('Golongan / Grade', 'Grade')}</FieldLabel>
            <TextInput
              value={gradeLabel}
              onChange={(e) => setGradeLabel(e.target.value)}
              className="text-xs"
            />
          </div>
          <div>
            <FieldLabel>{t('Status Kontrak', 'Contract Type')}</FieldLabel>
            <TextInput
              value={contractType}
              onChange={(e) => setContractType(e.target.value)}
              className="text-xs"
            />
          </div>
          <div>
            <FieldLabel>{t('Status PTKP (PPh 21 TER)', 'PTKP Status (PPh 21 TER)')}</FieldLabel>
            <SelectInput
              value={ptkpStatus}
              onChange={(e) => setPtkpStatus(e.target.value as PtkpStatus)}
              className="text-xs"
            >
              {PTKP_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </SelectInput>
          </div>
          <div>
            <FieldLabel>POH ({t('Tempat Penerimaan', 'Point of Hire')})</FieldLabel>
            <TextInput
              value={pohLocation}
              onChange={(e) => setPohLocation(e.target.value)}
              className="text-xs"
            />
          </div>
          <div>
            <FieldLabel>{t('Lokasi Kerja', 'Work Location')}</FieldLabel>
            <TextInput
              value={workLocation}
              onChange={(e) => setWorkLocation(e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="flex items-end pb-1.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-mc-text">
              <input
                type="checkbox"
                checked={isCampProvided}
                onChange={(e) => setIsCampProvided(e.target.checked)}
                className="h-4 w-4 accent-[var(--mc-accent)]"
              />
              <span>
                {t(
                  'Disediakan Camp (Akomodasi Tetap Rp 0)',
                  'Camp Provided (Fixed Accommodation Rp 0)',
                )}
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* Section 2: Basic Salary & Allowance Rates */}
      <div className="rounded-card border border-mc-border bg-mc-surface p-4">
        <div className="mb-3 text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
          2. {t('Gaji Pokok & Tarif Tunjangan (IDR)', 'Basic Salary & Allowance Rates (IDR)')}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <FieldLabel>{t('Gaji Pokok / Bulan', 'Basic Salary / Month')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={basicSalary}
              onChange={(e) => setBasicSalary(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Akomodasi Tetap / Hari', 'Fixed Accom / Day')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              disabled={isCampProvided}
              value={accomFixedRate}
              onChange={(e) => setAccomFixedRate(e.target.value)}
              className="font-mono text-xs tabular-nums disabled:opacity-50"
            />
          </div>
          <div>
            <FieldLabel>{t('Hari Ketentuan Akomodasi', 'Fixed Accom Base Days')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              max={31}
              disabled={isCampProvided}
              value={accomFixedDays}
              onChange={(e) => setAccomFixedDays(e.target.value)}
              className="font-mono text-xs tabular-nums disabled:opacity-50"
            />
          </div>
          <div>
            <FieldLabel>{t('Akomodasi Harian / Masuk', 'Daily Accom / Workday')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={accomDailyRate}
              onChange={(e) => setAccomDailyRate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Bonus Akomodasi (0 Alpa)', 'Zero-Alpa Accom Bonus')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={accomZeroAlpaRate}
              onChange={(e) => setAccomZeroAlpaRate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Tunj. Lapangan Dasar / Hari', 'Field Allowance / Day')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={fieldDailyRate}
              onChange={(e) => setFieldDailyRate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Bonus Lapangan (0 A/S/I)', 'Full Attendance Field Bonus')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={fieldNoAbsenceRate}
              onChange={(e) => setFieldNoAbsenceRate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Tunjangan Malam / NS', 'Night Shift Allowance / NS')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={nightShiftRate}
              onChange={(e) => setNightShiftRate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
        </div>

        {/* Optional Checkboxes for OT Base & BPJS Base */}
        <div className="mt-3.5 grid gap-2.5 rounded-ctrl border border-mc-border bg-mc-secondary/40 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-mc-text">
            <input
              type="checkbox"
              checked={includeFixedInOtBase}
              onChange={(e) => setIncludeFixedInOtBase(e.target.checked)}
              className="h-4 w-4 accent-[var(--mc-accent)]"
            />
            <span>
              {t('Sertakan Akomodasi Tetap di Dasar OT (/173)', 'Include Fixed Accom in OT Base (/173)')}
            </span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-mc-text">
            <input
              type="checkbox"
              checked={includeFixedInBpjsBase}
              onChange={(e) => setIncludeFixedInBpjsBase(e.target.checked)}
              className="h-4 w-4 accent-[var(--mc-accent)]"
            />
            <span>
              {t('Sertakan Akomodasi Tetap di Dasar BPJS', 'Include Fixed Accom in BPJS Base')}
            </span>
          </label>
          <div className="flex items-center gap-2 text-xs">
            <span className="shrink-0 text-mc-text-secondary">{t('Pola Kerja:', 'Workweek:')}</span>
            <SelectInput
              value={workPatternDays}
              onChange={(e) => setWorkPatternDays(e.target.value)}
              className="py-1 text-xs"
            >
              <option value="6">6 {t('Hari Kerja (Hari ke-6 = L)', 'Workdays (6th day = L)')}</option>
              <option value="5">5 {t('Hari Kerja (Sen–Jum)', 'Workdays (Mon–Fri)')}</option>
            </SelectInput>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="shrink-0 text-mc-text-secondary">{t('Jam Shift:', 'Shift Hrs:')}</span>
            <TextInput
              type="number"
              step="0.5"
              min={6}
              max={16}
              value={defaultShiftHours}
              onChange={(e) => setDefaultShiftHours(e.target.value)}
              className="w-20 py-1 font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Normative BPJS, Natura & Bank */}
      <div className="rounded-card border border-mc-border bg-mc-surface p-4">
        <div className="mb-3 text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
          3. {t('BPJS Normatif, Pajak Natura & Rekening', 'Normative BPJS, Natura Tax & Bank')}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <FieldLabel>JKK % ({t('Tambang 1.74%', 'Mining 1.74%')})</FieldLabel>
            <TextInput
              type="number"
              step="0.01"
              min={0}
              value={jkkRatePct}
              onChange={(e) => setJkkRatePct(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>JKM % (0.30%)</FieldLabel>
            <TextInput
              type="number"
              step="0.01"
              min={0}
              value={jkmRatePct}
              onChange={(e) => setJkmRatePct(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>JHT {t('Karyawan', 'Emp')} % (2%)</FieldLabel>
            <TextInput
              type="number"
              step="0.1"
              min={0}
              value={jhtEmpPct}
              onChange={(e) => setJhtEmpPct(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>BPJS Kes {t('Karyawan', 'Emp')} % (1%)</FieldLabel>
            <TextInput
              type="number"
              step="0.1"
              min={0}
              value={bpjsKesEmpPct}
              onChange={(e) => setBpjsKesEmpPct(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>BPJS JP {t('Karyawan', 'Emp')} % (1%)</FieldLabel>
            <TextInput
              type="number"
              step="0.1"
              min={0}
              value={jpEmpPct}
              onChange={(e) => setJpEmpPct(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Tunj./Pajak Natura (Opsional)', 'Natura Tax Pass-Through')}</FieldLabel>
            <TextInput
              type="number"
              min={0}
              value={naturaTaxEstimate}
              onChange={(e) => setNaturaTaxEstimate(e.target.value)}
              className="font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <FieldLabel>{t('Nama Bank', 'Bank Name')}</FieldLabel>
            <TextInput
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="BANK BNI / MANDIRI / BRI"
              className="text-xs"
            />
          </div>
          <div>
            <FieldLabel>{t('No. Rekening', 'Bank Account No.')}</FieldLabel>
            <TextInput
              value={bankAccountNo}
              onChange={(e) => setBankAccountNo(e.target.value)}
              placeholder="1210282932"
              className="font-mono text-xs tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Section 4: Custom Adjustments / Allowances & Custom Deductions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-card border border-mc-border bg-mc-surface p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
              {t('Tunjangan / Adjustment Lain (+ / −)', 'Custom Allowances / Adjustments')}
            </span>
            <button
              type="button"
              onClick={() =>
                setCustomAllowances((prev) => [...prev, { label: '', amount: 0 }])
              }
              className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[10px] font-semibold text-mc-accent"
            >
              <Plus className="h-3 w-3" />
              <span>{t('Tambah Baris', 'Add Row')}</span>
            </button>
          </div>
          {customAllowances.length === 0 ? (
            <div className="text-[11px] text-mc-text-secondary">
              {t('Belum ada tunjangan/adjustment tambahan (mis. Insentif, Adj Site, Adj OVT).', 'No custom allowances added yet.')}
            </div>
          ) : (
            <div className="space-y-2">
              {customAllowances.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <TextInput
                    value={item.label}
                    onChange={(e) =>
                      setCustomAllowances((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                      )
                    }
                    placeholder="Insentif / Adj Site"
                    className="flex-1 text-xs"
                  />
                  <TextInput
                    type="number"
                    value={String(item.amount)}
                    onChange={(e) =>
                      setCustomAllowances((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, amount: Number(e.target.value) || 0 } : x,
                        ),
                      )
                    }
                    className="w-28 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCustomAllowances((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-ctrl p-1.5 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-card border border-mc-border bg-mc-surface p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
              {t('Potongan Custom Lain', 'Custom Deductions')}
            </span>
            <button
              type="button"
              onClick={() =>
                setCustomDeductions((prev) => [...prev, { label: '', amount: 0 }])
              }
              className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[10px] font-semibold text-mc-accent"
            >
              <Plus className="h-3 w-3" />
              <span>{t('Tambah Potongan', 'Add Deduction')}</span>
            </button>
          </div>
          {customDeductions.length === 0 ? (
            <div className="text-[11px] text-mc-text-secondary">
              {t('Belum ada potongan tambahan (mis. Koperasi, Kasbon, Pinjaman).', 'No custom deductions added yet.')}
            </div>
          ) : (
            <div className="space-y-2">
              {customDeductions.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <TextInput
                    value={item.label}
                    onChange={(e) =>
                      setCustomDeductions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                      )
                    }
                    placeholder="Koperasi / Kasbon"
                    className="flex-1 text-xs"
                  />
                  <TextInput
                    type="number"
                    min={0}
                    value={String(item.amount)}
                    onChange={(e) =>
                      setCustomDeductions((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, amount: Number(e.target.value) || 0 } : x,
                        ),
                      )
                    }
                    className="w-28 font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setCustomDeductions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="rounded-ctrl p-1.5 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Section 5: Employee Reason OR HR Direct Verification Toggle */}
      {mode === 'employee' ? (
        <div className="rounded-card border border-mc-border bg-mc-surface p-4">
          <FieldLabel>
            {t(
              'Catatan / Alasan Pengajuan untuk Admin HR (Opsional)',
              'Change Request Reason / Notes for HR Admin (Optional)',
            )}
          </FieldLabel>
          <TextInput
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t(
              'Contoh: Perubahan PTKP menjadi K/1, update nomor rekening BNI, atau penyesuaian Offering Letter',
              'e.g. Updated PTKP to K/1, bank account change, or offering letter adjustment',
            )}
            className="text-xs"
          />
        </div>
      ) : (
        <div className="rounded-card border border-status-success-border bg-status-success-bg/50 px-4 py-3">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs">
            <input
              type="checkbox"
              checked={verifyOnSave}
              onChange={(e) => setVerifyOnSave(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--mc-accent)]"
            />
            <div>
              <div className="font-bold text-mc-text">
                {t(
                  'Sekaligus Verifikasi & Kunci sebagai Data Resmi HR (HR Verified)',
                  'Immediately Verify & Lock as Official HR Data (HR Verified)',
                )}
              </div>
              <div className="mt-0.5 text-[11px] text-mc-text-secondary">
                {t(
                  'Jika dicentang, perubahan langsung berstatus resmi "HR Verified" dan menyelesaikan pengajuan perubahan karyawan yang sedang menunggu.',
                  'When checked, changes immediately become official "HR Verified" and resolve any pending change request from this employee.',
                )}
              </div>
            </div>
          </label>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-mc-border pt-3">
        {onCancel && (
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
            {t('Batal', 'Cancel')}
          </Button>
        )}
        <Button type="submit" variant="primary" size="sm" disabled={busy}>
          {mode === 'employee' ? (
            <>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {profile.isHrVerified
                  ? t('Ajukan Perubahan ke HR', 'Submit Change Request to HR')
                  : t('Simpan & Ajukan Verifikasi HR', 'Save & Submit for HR Verification')}
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {verifyOnSave
                  ? t('Simpan & Verifikasi HR', 'Save & Verify (HR)')
                  : t('Simpan Profil Kompensasi', 'Save Compensation Profile')}
              </span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
