'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calculator,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Lock,
  Printer,
  Receipt,
  RefreshCw,
  Settings2,
  ShieldCheck,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  calculatePayrollTotals,
  CompensationSelfUpdateResultDto,
  computeDailyOvertimeBreakdown,
  formatIdr,
  PayrollDataMode,
  PayrollStatementDto,
  PERMISSIONS,
  PtkpStatus,
  RosterPeriodDto,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import {
  CompensationProfileForm,
  CompensationProfilePayload,
} from '@/components/payroll/CompensationProfileForm';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { InstructionCallout } from '@/components/ui/InstructionCallout';
import { ClayCard, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

type CompTab = 'payslip' | 'simulator' | 'profile';

export default function MyCompensationPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const { runWithProgress, confirm, toast } = useFeedback();
  const router = useRouter();

  const canAccess = hasPermission(PERMISSIONS.PAYROLL_SELF);

  const [tab, setTab] = useState<CompTab>('payslip');
  const [periods, setPeriods] = useState<RosterPeriodDto[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [dataMode, setDataMode] = useState<PayrollDataMode>('hybrid');
  const [includeThr, setIncludeThr] = useState(false);
  const [statement, setStatement] = useState<PayrollStatementDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // What-If Simulator State (initialized from actual statement)
  const [simBasic, setSimBasic] = useState('4269700');
  const [simDayCount, setSimDayCount] = useState('16');
  const [simNightCount, setSimNightCount] = useState('4');
  const [simDayOtCount, setSimDayOtCount] = useState('3');
  const [simNightOtCount, setSimNightOtCount] = useState('2');
  const [simShiftHours, setSimShiftHours] = useState('12.5');
  const [simAlpa, setSimAlpa] = useState('0');
  const [simSick, setSimSick] = useState('0');
  const [simPermit, setSimPermit] = useState('0');
  const [simCamp, setSimCamp] = useState(false);
  const [simPtkp, setSimPtkp] = useState<PtkpStatus>('K/1');
  const [simIncludeOtFixed, setSimIncludeOtFixed] = useState(false);
  const [simIncludeBpjsFixed, setSimIncludeBpjsFixed] = useState(false);
  const [simThr, setSimThr] = useState(false);
  const [simNatura, setSimNatura] = useState('0');

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canAccess) router.replace('/public');
    }
  }, [isLoading, user, canAccess, router]);

  const loadData = useCallback(
    async (periodIdArg?: string, thrArg?: boolean, modeArg?: PayrollDataMode) => {
      setError(null);
      setLoading(true);
      try {
        const pid = periodIdArg !== undefined ? periodIdArg : selectedPeriodId;
        const thr = thrArg !== undefined ? thrArg : includeThr;
        const mode = modeArg !== undefined ? modeArg : dataMode;
        const qs = new URLSearchParams();
        if (pid) qs.set('periodId', pid);
        if (thr) qs.set('includeThr', 'true');
        qs.set('dataMode', mode);

        const [stmt, perList] = await runWithProgress(
          t('Menyinkronkan roster, clock-in/out & slip gaji…', 'Syncing roster, clock-in/out & payslip…'),
          async (setStep) => {
            setStep(45);
            return Promise.all([
              apiFetch<PayrollStatementDto>(`/payroll/me/statement?${qs.toString()}`),
              apiFetch<RosterPeriodDto[]>('/workforce/periods').catch(() => [] as RosterPeriodDto[]),
            ]);
          },
        );
        setStatement(stmt);
        setPeriods(perList);

        // Seed simulator defaults live from actual synced statement (including exact shift duration!)
        const activeRows = stmt.dailyRows.filter((r) => r.workHours > 0);
        const dayReg = stmt.dailyRows.filter((r) => r.kind === 'DAY' && r.workHours > 0).length;
        const nightReg = stmt.dailyRows.filter((r) => r.kind === 'NIGHT' && r.workHours > 0).length;
        const dayOt = stmt.dailyRows.filter((r) => r.kind === 'DAY_OVERTIME' && r.workHours > 0).length;
        const nightOt = stmt.dailyRows.filter((r) => r.kind === 'NIGHT_OVERTIME' && r.workHours > 0).length;
        const avgShiftHrs =
          activeRows.length > 0
            ? Math.round(
                (activeRows.reduce((acc, r) => acc + r.workHours, 0) / activeRows.length) * 2,
              ) / 2
            : stmt.profile.defaultShiftHours || 8;

        setSimBasic(String(stmt.profile.basicSalary));
        setSimDayCount(String(dayReg));
        setSimNightCount(String(nightReg));
        setSimDayOtCount(String(dayOt));
        setSimNightOtCount(String(nightOt));
        setSimShiftHours(String(avgShiftHrs));
        setSimAlpa(String(stmt.attendanceSummary.absentDays));
        setSimSick(String(stmt.attendanceSummary.swpDays + stmt.attendanceSummary.swopDays));
        setSimPermit(String(stmt.attendanceSummary.pwpDays + stmt.attendanceSummary.pwopDays));
        setSimCamp(stmt.profile.isCampProvided);
        setSimPtkp(stmt.profile.ptkpStatus);
        setSimIncludeOtFixed(stmt.profile.includeFixedInOtBase);
        setSimIncludeBpjsFixed(stmt.profile.includeFixedInBpjsBase);
        setSimNatura(String(stmt.profile.naturaTaxEstimate || 0));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load compensation data';
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [selectedPeriodId, includeThr, dataMode, runWithProgress, t],
  );

  useEffect(() => {
    if (user && canAccess) loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, canAccess]);

  const handleSaveProfile = async (payload: CompensationProfilePayload) => {
    if (!statement) return;
    const isVerified = statement.profile.isHrVerified;
    const ok = await confirm({
      tone: isVerified ? 'info' : 'warning',
      title: isVerified
        ? t('Ajukan Perubahan Profil ke Admin HR?', 'Submit Profile Change Request to HR?')
        : t('Simpan & Ajukan Verifikasi Admin HR?', 'Save & Submit for HR Verification?'),
      description: isVerified
        ? t(
            'Profil resmi Anda sudah diverifikasi HR. Perubahan yang Anda ajukan akan dikirim ke antrean Admin HR untuk disetujui tanpa mengubah slip resmi terlebih dahulu.',
            'Your official profile is HR-verified. Your changes will be queued for HR Admin approval while keeping your current official slip intact.',
          )
        : t(
            'Data akan langsung dipakai untuk estimasi slip gaji Anda sekaligus masuk ke antrean verifikasi Admin HR.',
            'Your data will update your personal estimate immediately and enter the HR Admin verification queue.',
          ),
      details: [
        `${t('Gaji Pokok', 'Basic Salary')}: ${formatIdr(payload.basicSalary)}`,
        `PTKP: ${payload.ptkpStatus} · ${payload.isCampProvided ? 'Camp' : 'Non-Camp'}`,
        payload.bankName
          ? `${t('Rekening', 'Bank')}: ${payload.bankName} ${payload.bankAccountNo || ''}`
          : `${t('Rekening', 'Bank')}: -`,
        ...(payload.reason ? [`${t('Alasan', 'Reason')}: ${payload.reason}`] : []),
      ],
      confirmLabel: isVerified
        ? t('Ya, Kirim Pengajuan ke HR', 'Yes, Submit to HR')
        : t('Ya, Simpan & Ajukan', 'Yes, Save & Submit'),
    });
    if (!ok) return;

    setBusy(true);
    try {
      const result = await runWithProgress(
        isVerified
          ? t('Mengirim pengajuan perubahan ke Admin HR…', 'Submitting change request to HR Admin…')
          : t('Menyimpan profil & mengajukan verifikasi HR…', 'Saving profile & queuing HR verification…'),
        async (setStep) => {
          setStep(50);
          return apiFetch<CompensationSelfUpdateResultDto>('/payroll/me/profile', {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
        },
      );
      toast({
        tone: 'success',
        title:
          result.mode === 'CHANGE_REQUEST'
            ? t('Pengajuan Perubahan Terkirim ke HR', 'Change Request Submitted to HR')
            : t('Profil Tersimpan & Diajukan ke HR', 'Profile Saved & Queued for HR'),
        description:
          result.mode === 'CHANGE_REQUEST'
            ? t(
                'Menunggu verifikasi Admin HR. Anda dapat memantau statusnya di halaman ini.',
                'Awaiting HR Admin approval. Track status right here.',
              )
            : t(
                'Perhitungan gaji kotor, lembur & netto diperbarui dan menunggu verifikasi Admin HR.',
                'Payslip calculations updated and queued for HR Admin verification.',
              ),
      });
      await loadData();
      if (result.mode === 'DIRECT_SAVED') {
        setTab('payslip');
      }
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Mengirim Perubahan', 'Submission Failed'),
        description: err instanceof Error ? err.message : 'Operation failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPendingRequest = async () => {
    const req = statement?.pendingChangeRequest;
    if (!req) return;
    const ok = await confirm({
      tone: 'warning',
      title: t('Batalkan Pengajuan Perubahan?', 'Cancel Change Request?'),
      description: t(
        'Pengajuan perubahan data kompensasi yang sedang menunggu review HR akan dibatalkan.',
        'Your pending compensation change request will be cancelled.',
      ),
      confirmLabel: t('Ya, Batalkan Pengajuan', 'Yes, Cancel Request'),
    });
    if (!ok) return;

    setBusy(true);
    try {
      await runWithProgress(
        t('Membatalkan pengajuan perubahan…', 'Cancelling change request…'),
        async (setStep) => {
          setStep(60);
          await apiFetch(`/payroll/me/change-requests/${req.id}`, {
            method: 'DELETE',
          });
        },
      );
      toast({
        tone: 'info',
        title: t('Pengajuan Dibatalkan', 'Request Cancelled'),
      });
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Membatalkan', 'Cancel Failed'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  // Real-time client-side What-If Simulator using the EXACT SAME shared engine!
  const simulation = useMemo(() => {
    if (!statement) return null;
    const simProfile = {
      ...statement.profile,
      basicSalary: Math.max(0, Number(simBasic) || 0),
      isCampProvided: simCamp,
      ptkpStatus: simPtkp,
      includeFixedInOtBase: simIncludeOtFixed,
      includeFixedInBpjsBase: simIncludeBpjsFixed,
      naturaTaxEstimate: Math.max(0, Number(simNatura) || 0),
      defaultShiftHours: Math.max(6, Number(simShiftHours) || 12.5),
    };

    const accomFixedFull = simProfile.isCampProvided
      ? 0
      : simProfile.accomFixedRate * simProfile.accomFixedDays;
    const otBase = simProfile.includeFixedInOtBase
      ? simProfile.basicSalary + accomFixedFull
      : simProfile.basicSalary;
    const hourly = otBase / 173;

    const dCnt = Math.max(0, Number(simDayCount) || 0);
    const nCnt = Math.max(0, Number(simNightCount) || 0);
    const dOtCnt = Math.max(0, Number(simDayOtCount) || 0);
    const nOtCnt = Math.max(0, Number(simNightOtCount) || 0);
    const hrs = simProfile.defaultShiftHours;

    const dayBreak = computeDailyOvertimeBreakdown('DAY', hrs, hourly);
    const nightBreak = computeDailyOvertimeBreakdown('NIGHT', hrs, hourly);
    const dayOtBreak = computeDailyOvertimeBreakdown('DAY_OVERTIME', hrs, hourly);
    const nightOtBreak = computeDailyOvertimeBreakdown('NIGHT_OVERTIME', hrs, hourly);

    const totalOtHours =
      dCnt * dayBreak.overtimeHours +
      nCnt * nightBreak.overtimeHours +
      dOtCnt * dayOtBreak.overtimeHours +
      nOtCnt * nightOtBreak.overtimeHours;
    const totalCalcHours =
      dCnt * dayBreak.calcHours +
      nCnt * nightBreak.calcHours +
      dOtCnt * dayOtBreak.calcHours +
      nOtCnt * nightOtBreak.calcHours;
    const overtimeTotal =
      dCnt * dayBreak.amount +
      nCnt * nightBreak.amount +
      dOtCnt * dayOtBreak.amount +
      nOtCnt * nightOtBreak.amount;

    const attSummary = {
      workDays: dCnt + nCnt + dOtCnt + nOtCnt,
      nightDays: nCnt + nOtCnt,
      overtimeHours: Math.round(totalOtHours * 100) / 100,
      calcHoursTotal: Math.round(totalCalcHours * 100) / 100,
      absentDays: Math.max(0, Number(simAlpa) || 0),
      swpDays: Math.max(0, Number(simSick) || 0),
      swopDays: 0,
      pwpDays: Math.max(0, Number(simPermit) || 0),
      pwopDays: 0,
      offDays: 5,
      rrDays: 0,
      publicHolidayDays: 0,
    };

    const result = calculatePayrollTotals({
      profile: simProfile,
      attendanceSummary: attSummary,
      overtimeTotal,
      includeThr: simThr,
      tenureMonths: 12,
    });

    return {
      attSummary,
      dayBreak,
      nightBreak,
      dayOtBreak,
      nightOtBreak,
      ...result,
    };
  }, [
    statement,
    simBasic,
    simDayCount,
    simNightCount,
    simDayOtCount,
    simNightOtCount,
    simShiftHours,
    simAlpa,
    simSick,
    simPermit,
    simCamp,
    simPtkp,
    simIncludeOtFixed,
    simIncludeBpjsFixed,
    simThr,
    simNatura,
  ]);

  const openPrintPayslip = () => {
    const qs = new URLSearchParams({ mode: 'self', dataMode });
    if (selectedPeriodId) qs.set('periodId', selectedPeriodId);
    if (includeThr) qs.set('includeThr', 'true');
    window.open(`/compensation/print?${qs.toString()}`, '_blank', 'noopener,noreferrer');
  };

  if (isLoading || !user || !canAccess) return null;

  return (
    <AppShell breadcrumb="My Compensation">
      {/* Header (Title in EN, sub-content bilingual ID default / EN) */}
      <div
        className={`mb-5 flex flex-col justify-between gap-3 ${
          isMobileLayout ? '' : 'lg:flex-row lg:items-end'
        }`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1
              className={`font-bold leading-tight tracking-tight text-mc-text ${
                isMobileLayout ? 'text-xl' : 'text-[28px]'
              }`}
            >
              My Compensation &amp; Payslip Simulator
            </h1>
            <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-info-border bg-status-info-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-info">
              <Lock className="h-3 w-3" aria-hidden="true" />
              PRIVATE
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary sm:text-sm">
            {t(
              'Halaman pribadi estimasi gaji kotor, lembur harian (PP 35/2021), tunjangan lapangan/akomodasi/malam, potongan BPJS & PPh 21 TER, serta simulator pembanding periode tutup buku 16–15.',
              'Private personal estimator for gross pay, daily overtime (PP 35/2021), field/accommodation/night allowances, BPJS & PPh 21 TER deductions, and 16–15 cutoff What-If simulator.',
            )}
          </p>
        </div>

        <div
          className={
            isMobileLayout
              ? 'grid w-full grid-cols-2 gap-2'
              : 'flex flex-wrap items-center gap-2'
          }
        >
          <SelectInput
            value={selectedPeriodId}
            onChange={(e) => {
              setSelectedPeriodId(e.target.value);
              loadData(e.target.value, includeThr);
            }}
            aria-label="Closing period"
            className={`py-1.5 text-xs ${isMobileLayout ? 'col-span-2 w-full' : 'w-56'}`}
          >
            <option value="">{t('Tutup Buku Default (Tgl 16 – 15)', 'Default Cutoff (16 – 15)')}</option>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.startDate.slice(5, 10)} → {p.endDate.slice(5, 10)})
              </option>
            ))}
          </SelectInput>

          <SelectInput
            aria-label="Payroll data source mode"
            value={dataMode}
            onChange={(e) => {
              const next = e.target.value as PayrollDataMode;
              setDataMode(next);
              loadData(selectedPeriodId, includeThr, next);
            }}
            className="text-xs"
          >
            <option value="hybrid">
              {t('Smart: Actual Clock/SPV + Forecast Roster', 'Smart: Actual + Roster Forecast')}
            </option>
            <option value="forecast">
              {t('Forecast View (Proyeksi Roster Penuh)', 'Forecast View (Full Roster)')}
            </option>
            <option value="actual_verified">
              {t('Actual & Verified Only (Clock-In / SPV)', 'Actual & Verified Only')}
            </option>
          </SelectInput>

          <label className="tactile-btn-secondary inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-ctrl px-2.5 py-1.5 text-xs font-semibold text-mc-text">
            <input
              type="checkbox"
              checked={includeThr}
              onChange={(e) => {
                setIncludeThr(e.target.checked);
                loadData(selectedPeriodId, e.target.checked, dataMode);
              }}
              className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
            />
            <span>+ THR</span>
          </label>

          <Button
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={() => loadData(selectedPeriodId, includeThr, dataMode)}
            title={t('Sinkron ulang live dari Roster, Absensi & On-Call', 'Live re-sync from Roster, Attendance & On-Call')}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{t('Sync', 'Sync')}</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            disabled={!statement}
            onClick={openPrintPayslip}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export PNG / PDF</span>
          </Button>
        </div>
      </div>

      {/* Immutable Frozen Payroll Snapshot Notice */}
      {statement?.snapshot && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-card border border-status-success-border bg-status-success-bg px-3.5 py-2.5 text-xs text-status-success">
          <div className="flex items-center gap-2 font-semibold">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {t(
                `Slip Gaji Resmi Terarsip (Frozen Snapshot) — dibekukan HR pada ${new Date(statement.snapshot.frozenAt).toLocaleString('id-ID')}. Angka periode ini bersifat permanen.`,
                `Official Archived Payslip (Frozen Snapshot) — frozen by HR on ${new Date(statement.snapshot.frozenAt).toLocaleString('en-US')}. Period figures are immutable.`,
              )}
            </span>
          </div>
        </div>
      )}

      {/* Live Roster + Clock + SPV Verification Sync Summary Strip */}
      {statement && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card border border-mc-border bg-mc-surface/85 px-3.5 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-mc-text">
              {t('Sumber Data Live:', 'Live Data Sync:')}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-success">
              SPV Verified: {statement.sourceCounts.verifiedDays}h
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-status-info-border bg-status-info-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-info">
              Actual Clock: {statement.sourceCounts.actualDays}h
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-mc-text-secondary">
              Forecast Roster: {statement.sourceCounts.forecastDays}h
            </span>
            {statement.sourceCounts.onCallHoursTotal > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-status-warning-border bg-status-warning-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-warning">
                On-Call: +{statement.sourceCounts.onCallHoursTotal}j ({statement.sourceCounts.onCallDays}h)
              </span>
            )}
          </div>
          <div className="font-mono text-[10px] text-mc-text-secondary">
            {dataMode === 'forecast'
              ? t('Mode Proyeksi Roster Penuh', 'Full Roster Projection Mode')
              : dataMode === 'actual_verified'
                ? t('Hanya Hari Aktual / Terverifikasi SPV', 'Actual / SPV Verified Days Only')
                : t('Otomatis: Verified SPV → Actual Clock → Forecast Roster', 'Auto: Verified SPV → Actual Clock → Forecast')}
          </div>
        </div>
      )}

      {/* Section Tabs (Menus in EN) */}
      <div
        role="tablist"
        aria-label="Compensation sections"
        className={`mb-5 ${
          isMobileLayout
            ? 'glass-surface grid grid-cols-3 gap-1 rounded-[12px] p-1'
            : 'flex flex-wrap gap-2 border-b border-mc-border pb-3'
        }`}
      >
        {[
          { key: 'payslip' as const, label: 'Payslip & Breakdown', short: 'Payslip', icon: Receipt },
          { key: 'simulator' as const, label: 'What-If Simulator', short: 'Simulator', icon: Calculator },
          { key: 'profile' as const, label: 'Compensation Profile', short: 'Profile', icon: Settings2 },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-ctrl font-semibold transition ${
                isMobileLayout ? 'min-h-[38px] px-2 py-1 text-[11px]' : 'px-3.5 py-2 text-xs'
              } ${
                active
                  ? 'tactile-btn-primary'
                  : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{isMobileLayout ? item.short : item.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-card border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}

      {loading || !statement ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <ClayCard key={i} className="space-y-2 p-4">
              <div className="mc-shimmer h-3 w-24 rounded" />
              <div className="mc-shimmer h-7 w-28 rounded" />
              <div className="mc-shimmer h-3 w-20 rounded" />
            </ClayCard>
          ))}
        </div>
      ) : (
        <>
          {/* ================================================================= */}
          {/* TAB 1: PAYSLIP & DAILY OVERTIME BREAKDOWN                         */}
          {/* ================================================================= */}
          {tab === 'payslip' && (
            <div key="comp-payslip" className="mc-tab-enter space-y-5">
              {/* Top 4 Claymorphic Stat Cards */}
              <div
                className={`grid ${
                  isMobileLayout
                    ? 'grid-cols-2 gap-2.5'
                    : 'grid-cols-2 gap-4 lg:grid-cols-4'
                }`}
              >
                <StatCard
                  label="Total Gross"
                  value={formatIdr(statement.earnings.totalGross)}
                  sublabel={`${t('Gaji Pokok', 'Basic')}: ${formatIdr(statement.earnings.basicSalary)}`}
                  icon={Wallet}
                  tone="info"
                />
                <StatCard
                  label="Overtime Pay"
                  value={formatIdr(statement.earnings.overtimeTotal)}
                  sublabel={`${statement.attendanceSummary.overtimeHours}j OT · ${statement.attendanceSummary.calcHoursTotal} idx`}
                  icon={Clock}
                  tone="success"
                />
                <StatCard
                  label="Total Deductions"
                  value={formatIdr(statement.deductions.totalDeductions)}
                  sublabel={`PPh 21 TER ${statement.deductions.pph21TerCategory} (${statement.deductions.pph21TerRatePct}%)`}
                  icon={FileSpreadsheet}
                  tone="warning"
                />
                <StatCard
                  label="Est. Net Salary (THP)"
                  value={formatIdr(statement.netSalary)}
                  sublabel={`${statement.period.from} → ${statement.period.to}`}
                  icon={TrendingUp}
                  tone="success"
                />
              </div>

              {/* Status & Bonus Eligibility Strip */}
              <ClayCard className="p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-mc-accent">
                      {statement.employee.employeeCode}
                    </span>
                    <span className="font-bold text-mc-text">{statement.employee.fullName}</span>
                    <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-mc-text-secondary">
                      {statement.profile.gradeLabel} · PTKP {statement.profile.ptkpStatus}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 text-[10px] font-bold ${
                        statement.profile.isHrVerified
                          ? 'border-status-success-border bg-status-success-bg text-status-success'
                          : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                      }`}
                    >
                      {statement.profile.isHrVerified ? (
                        <>
                          <ShieldCheck className="h-3 w-3" />
                          <span>{t('Terverifikasi & Dikunci HR', 'HR Verified & Locked')}</span>
                        </>
                      ) : (
                        <span>{t('Input Mandiri (Belum Dikunci HR)', 'Self-Entered (Editable)')}</span>
                      )}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <span
                      className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 ${
                        statement.bonusEligibility.accomZeroAlpaEligible
                          ? 'border-status-success-border bg-status-success-bg text-status-success'
                          : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                      }`}
                    >
                      {statement.bonusEligibility.accomZeroAlpaEligible ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      <span>
                        {t('Bonus Akomodasi +5rb (0 Alpa)', 'Zero-Alpa Accom +5k')}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-0.5 ${
                        statement.bonusEligibility.fieldZeroAbsenceEligible
                          ? 'border-status-success-border bg-status-success-bg text-status-success'
                          : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                      }`}
                    >
                      {statement.bonusEligibility.fieldZeroAbsenceEligible ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      <span>
                        {t('Bonus Lapangan +5rb (0 A/S/I)', 'Full Attendance Field +5k')}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Attendance Summary Counters (matching payslip middle bar) */}
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-mc-border pt-2.5 font-mono text-[11px] tabular-nums sm:grid-cols-6">
                  <div>
                    <span className="text-mc-text-secondary">{t('Hari Kerja', 'Work Days')}:</span>{' '}
                    <strong className="text-mc-text">{statement.attendanceSummary.workDays}</strong>
                  </div>
                  <div>
                    <span className="text-mc-text-secondary">{t('Kerja Malam', 'Night NS')}:</span>{' '}
                    <strong className="text-mc-text">{statement.attendanceSummary.nightDays}</strong>
                  </div>
                  <div>
                    <span className="text-mc-text-secondary">{t('Jam Lembur', 'OT Hrs')}:</span>{' '}
                    <strong className="text-mc-accent">{statement.attendanceSummary.overtimeHours}j</strong>
                  </div>
                  <div>
                    <span className="text-mc-text-secondary">OFF / R&amp;R:</span>{' '}
                    <strong className="text-mc-text">
                      {statement.attendanceSummary.offDays} / {statement.attendanceSummary.rrDays}
                    </strong>
                  </div>
                  <div>
                    <span className="text-mc-text-secondary">{t('Absen (Alpa)', 'Absent')}:</span>{' '}
                    <strong className={statement.attendanceSummary.absentDays > 0 ? 'text-status-critical' : 'text-mc-text'}>
                      {statement.attendanceSummary.absentDays}
                    </strong>
                  </div>
                  <div>
                    <span className="text-mc-text-secondary">SWP / PWP:</span>{' '}
                    <strong className="text-mc-text">
                      {statement.attendanceSummary.swpDays} / {statement.attendanceSummary.pwpDays}
                    </strong>
                  </div>
                </div>
              </ClayCard>

              {/* 2-Column Pendapatan (Earnings) vs Potongan (Deductions) Statement */}
              <div className={`grid gap-4 ${isMobileLayout ? 'grid-cols-1' : 'lg:grid-cols-2'}`}>
                <Panel className="overflow-hidden">
                  <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-mc-text">
                    {t('Pendapatan (Earnings)', 'Earnings')}
                  </div>
                  <div className="divide-y divide-mc-border/60 px-4 py-1 text-xs">
                    {[
                      { label: t('Gaji Pokok', 'Basic Salary'), val: statement.earnings.basicSalary },
                      ...(statement.earnings.accomFixed > 0
                        ? [
                            {
                              label: `${t('Tunjangan Akomodasi Tetap', 'Fixed Accommodation')} (${statement.profile.accomFixedDays}d)`,
                              val: statement.earnings.accomFixed,
                            },
                          ]
                        : []),
                      {
                        label: `${t('Accom Tambahan', 'Daily Accommodation')} (${statement.attendanceSummary.workDays}d${statement.bonusEligibility.accomZeroAlpaEligible ? ' + 0 Alpa' : ''})`,
                        val: statement.earnings.accomDaily + statement.earnings.accomZeroAlpaBonus,
                      },
                      {
                        label: `${t('Kompensasi U. Lap (Tunj. Lapangan)', 'Field Allowance')} (${statement.attendanceSummary.workDays}d${statement.bonusEligibility.fieldZeroAbsenceEligible ? ' + Disiplin' : ''})`,
                        val: statement.earnings.fieldTotal,
                      },
                      {
                        label: `${t('Tunj. Kerja Malam (NS)', 'Night Shift Allowance')} (${statement.attendanceSummary.nightDays} NS)`,
                        val: statement.earnings.nightShiftTotal,
                      },
                      {
                        label: `Overtime (${statement.attendanceSummary.calcHoursTotal} Calc Hrs × ${formatIdr(statement.hourlyOtRate)})`,
                        val: statement.earnings.overtimeTotal,
                      },
                      {
                        label: `Jmstek ${(statement.profile.jkkRatePct + statement.profile.jkmRatePct).toFixed(2)}% (JKK+JKM)`,
                        val: statement.earnings.jmstekCompanyPassThrough,
                      },
                      {
                        label: `BPJS Kes Perusahaan (${statement.profile.bpjsKesCompPct}% Natura)`,
                        val: statement.earnings.bpjsKesCompanyNatura,
                      },
                      ...(statement.earnings.naturaTaxAllowance > 0
                        ? [{ label: 'Tunj. Pajak Natura', val: statement.earnings.naturaTaxAllowance }]
                        : []),
                      ...(statement.earnings.thrAmount > 0
                        ? [{ label: 'Tunjangan Hari Raya (THR)', val: statement.earnings.thrAmount }]
                        : []),
                      ...statement.earnings.customAllowances.map((c) => ({
                        label: c.label,
                        val: c.amount,
                      })),
                    ].map((row, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 py-2">
                        <span className="text-mc-text-secondary">{row.label}</span>
                        <span className="font-mono font-semibold text-mc-text tabular-nums">
                          {formatIdr(row.val, 2)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between border-t border-mc-border bg-mc-secondary/50 px-4 py-2.5 text-xs font-bold">
                    <span className="text-mc-text">{t('Total Pendapatan (Gross)', 'Total Gross Earnings')}</span>
                    <span className="font-mono text-sm text-mc-accent tabular-nums">
                      {formatIdr(statement.earnings.totalGross, 2)}
                    </span>
                  </div>
                </Panel>

                <Panel className="flex flex-col overflow-hidden">
                  <div className="border-b border-mc-border bg-mc-secondary/45 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-mc-text">
                    {t('Potongan (Deductions)', 'Deductions')}
                  </div>
                  <div className="flex-1 divide-y divide-mc-border/60 px-4 py-1 text-xs">
                    {[
                      {
                        label: `BPJS Kesehatan Perusahaan (${statement.profile.bpjsKesCompPct}%)`,
                        val: statement.deductions.bpjsKesCompanyOffset,
                      },
                      {
                        label: `Jamsostek / JHT ${statement.profile.jhtEmpPct}%`,
                        val: statement.deductions.jhtEmployee,
                      },
                      {
                        label: `Jmstek ${(statement.profile.jkkRatePct + statement.profile.jkmRatePct).toFixed(2)}% (Offset)`,
                        val: statement.deductions.jmstekCompanyOffset,
                      },
                      {
                        label: `BPJS ${statement.profile.bpjsKesEmpPct}% Kesehatan`,
                        val: statement.deductions.bpjsKesEmployee,
                      },
                      {
                        label: `BPJS ${statement.profile.jpEmpPct}% JP`,
                        val: statement.deductions.jpEmployee,
                      },
                      {
                        label: `Pajak Penghasilan PPh 21 (TER ${statement.deductions.pph21TerCategory} · ${statement.deductions.pph21TerRatePct}%)`,
                        val: statement.deductions.pph21Amount,
                      },
                      ...(statement.deductions.naturaTaxOffset > 0
                        ? [{ label: 'Pajak Natura (Offset)', val: statement.deductions.naturaTaxOffset }]
                        : []),
                      ...statement.deductions.customDeductions.map((c) => ({
                        label: c.label,
                        val: c.amount,
                      })),
                      {
                        label: t('Pembulatan (ke Rp 100)', 'Rounding (to Rp 100)'),
                        val: statement.deductions.roundingAdjustment,
                      },
                    ].map((row, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 py-2">
                        <span className="text-mc-text-secondary">{row.label}</span>
                        <span className="font-mono font-semibold text-mc-text tabular-nums">
                          {formatIdr(row.val, 2)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1 border-t border-mc-border bg-mc-secondary/50 px-4 py-2.5 text-xs font-bold">
                    <div className="flex items-center justify-between">
                      <span className="text-mc-text-secondary">{t('Total Potongan', 'Total Deductions')}</span>
                      <span className="font-mono text-status-warning tabular-nums">
                        {formatIdr(statement.deductions.totalDeductions, 2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-mc-border/60 pt-1.5 text-sm">
                      <span className="text-mc-text">{t('Estimasi Gaji Bersih (Netto)', 'Estimated Net Salary')}</span>
                      <span className="font-mono font-extrabold text-status-success tabular-nums">
                        {formatIdr(statement.netSalary)}
                      </span>
                    </div>
                  </div>
                </Panel>
              </div>

              {/* Daily Timesheet & Overtime Breakdown (matching payslip top table!) */}
              <Panel className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
                  <h2 className="text-sm font-bold text-mc-text">
                    Daily Timesheet &amp; Overtime Calculation ({statement.period.from} → {statement.period.to})
                  </h2>
                  <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                    {t('Upah Sejam', 'Hourly Rate')}: {formatIdr(statement.hourlyOtRate, 2)} ·{' '}
                    {t('Total Calc Hours', 'Total Calc Hrs')}: <strong>{statement.attendanceSummary.calcHoursTotal}</strong>
                  </span>
                </div>

                {isMobileLayout ? (
                  <div className="divide-y divide-mc-border p-2.5">
                    {statement.dailyRows.map((r) => (
                      <div key={r.date} className="flex items-center justify-between gap-2 py-2 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-mc-text tabular-nums">{r.date}</span>
                            <span
                              className={`rounded border px-1.5 py-0.2 font-mono text-[9px] font-bold ${
                                r.statusCode === 'L'
                                  ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                                  : r.statusCode === 'K'
                                    ? 'border-status-info-border bg-status-info-bg text-status-info'
                                    : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                              }`}
                            >
                              {r.statusCode}
                            </span>
                            <span className="truncate text-[11px] text-mc-text-secondary">{r.remark}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                            {r.inTime}–{r.outTime} · {r.workHours}j · OT {r.overtimeHours}j → {r.calcHours} idx
                          </div>
                        </div>
                        <div className="shrink-0 font-mono text-xs font-bold text-mc-text tabular-nums">
                          {r.amount > 0 ? formatIdr(r.amount) : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-mono text-[11px] tabular-nums">
                      <thead className="border-b border-mc-border bg-mc-secondary/70 text-[10px] uppercase text-mc-text-secondary">
                        <tr>
                          <th className="px-3 py-2">Date</th>
                          <th className="px-2 py-2 text-center">St</th>
                          <th className="px-2 py-2 text-center">In – Out</th>
                          <th className="px-2 py-2 text-right">Jam Kerja</th>
                          <th className="px-2 py-2 text-right">Lembur</th>
                          <th className="px-2 py-2 text-right">1.5</th>
                          <th className="px-2 py-2 text-right">2</th>
                          <th className="px-2 py-2 text-right">3</th>
                          <th className="px-2 py-2 text-right">4</th>
                          <th className="px-2 py-2 text-right">Calc Hrs</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                          <th className="px-2 py-2 text-center">Sumber</th>
                          <th className="px-3 py-2">Keterangan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-mc-border">
                        {statement.dailyRows.map((r) => (
                          <tr
                            key={r.date}
                            className={`hover:bg-mc-secondary/30 ${
                              r.statusCode === 'L' ? 'bg-status-warning-bg/35' : ''
                            }`}
                          >
                            <td className="px-3 py-1.5 font-semibold text-mc-text">{r.date}</td>
                            <td className="px-2 py-1.5 text-center font-bold text-mc-accent">
                              {r.statusCode}
                            </td>
                            <td className="px-2 py-1.5 text-center text-mc-text-secondary">
                              {r.inTime}–{r.outTime}
                            </td>
                            <td className="px-2 py-1.5 text-right text-mc-text">{r.workHours.toFixed(2)}</td>
                            <td className="px-2 py-1.5 text-right text-mc-text">{r.overtimeHours.toFixed(2)}</td>
                            <td className="px-2 py-1.5 text-right text-mc-text-secondary">{r.idx15.toFixed(2)}</td>
                            <td className="px-2 py-1.5 text-right text-mc-text-secondary">{r.idx20.toFixed(2)}</td>
                            <td className="px-2 py-1.5 text-right text-mc-text-secondary">{r.idx30.toFixed(2)}</td>
                            <td className="px-2 py-1.5 text-right text-mc-text-secondary">{r.idx40.toFixed(2)}</td>
                            <td className="px-2 py-1.5 text-right font-bold text-mc-accent">
                              {r.calcHours.toFixed(2)}
                            </td>
                            <td className="px-3 py-1.5 text-right font-bold text-mc-text">
                              {r.amount > 0 ? formatIdr(r.amount) : '0'}
                            </td>
                            <td className="px-2 py-1.5 text-center font-sans">
                              {r.dataSource === 'VERIFIED' ? (
                                <span
                                  title={r.verifiedByName ? `Verified by ${r.verifiedByName}` : undefined}
                                  className="inline-block rounded-full border border-status-success-border bg-status-success-bg px-1.5 py-0.5 text-[9px] font-bold text-status-success"
                                >
                                  VERIFIED
                                </span>
                              ) : r.dataSource === 'ACTUAL' ? (
                                <span className="inline-block rounded-full border border-status-info-border bg-status-info-bg px-1.5 py-0.5 text-[9px] font-bold text-status-info">
                                  ACTUAL
                                </span>
                              ) : (
                                <span className="inline-block rounded-full border border-mc-border bg-mc-secondary px-1.5 py-0.5 text-[9px] font-semibold text-mc-text-secondary">
                                  FORECAST
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-1.5 font-sans text-mc-text-secondary">{r.remark}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: INTERACTIVE WHAT-IF SIMULATOR & SIDE-BY-SIDE COMPARATOR    */}
          {/* ================================================================= */}
          {tab === 'simulator' && simulation && (
            <div key="comp-sim" className="mc-tab-enter space-y-5">
              <InstructionCallout
                tone="info"
                title={t('Mode Simulasi Pembanding (What-If)', 'What-If Comparison Simulator')}
                summary={t(
                  'Ubah parameter di bawah untuk membandingkan estimasi simulasi vs data aktual tanpa mengubah database.',
                  'Adjust inputs below to compare simulated vs actual payroll without altering database records.',
                )}
                collapsible={false}
              />

              <div className={`grid gap-5 ${isMobileLayout ? 'grid-cols-1' : 'lg:grid-cols-12'}`}>
                {/* Simulator Controls */}
                <Panel className="space-y-4 p-4 lg:col-span-6">
                  <div className="text-xs font-bold uppercase tracking-wider text-mc-text-secondary">
                    {t('Parameter Simulasi Periode 16–15', '16–15 Period Simulation Inputs')}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel>{t('Gaji Pokok (IDR)', 'Basic Salary (IDR)')}</FieldLabel>
                      <TextInput
                        type="number"
                        value={simBasic}
                        onChange={(e) => setSimBasic(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>Status PTKP (TER)</FieldLabel>
                      <SelectInput
                        value={simPtkp}
                        onChange={(e) => setSimPtkp(e.target.value as PtkpStatus)}
                        className="text-xs"
                      >
                        {(['TK/0', 'TK/1', 'K/0', 'TK/2', 'TK/3', 'K/1', 'K/2', 'K/3'] as PtkpStatus[]).map(
                          (p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ),
                        )}
                      </SelectInput>
                    </div>
                    <div>
                      <FieldLabel>Day Regular (8.50 idx)</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        max={31}
                        value={simDayCount}
                        onChange={(e) => setSimDayCount(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>Night Regular (10.50 idx)</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        max={31}
                        value={simNightCount}
                        onChange={(e) => setSimNightCount(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>Day Overtime / L (33.00 idx)</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        max={15}
                        value={simDayOtCount}
                        onChange={(e) => setSimDayOtCount(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>Night Overtime / L (35.00 idx)</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        max={15}
                        value={simNightOtCount}
                        onChange={(e) => setSimNightOtCount(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>{t('Jam Kerja / Shift', 'Hours / Shift')}</FieldLabel>
                      <TextInput
                        type="number"
                        step="0.5"
                        min={8}
                        max={16}
                        value={simShiftHours}
                        onChange={(e) => setSimShiftHours(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>{t('Pajak Natura (Opsional)', 'Natura Tax (Opt)')}</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        value={simNatura}
                        onChange={(e) => setSimNatura(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <FieldLabel>Alpa</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        value={simAlpa}
                        onChange={(e) => setSimAlpa(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>{t('Sakit', 'Sick')}</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        value={simSick}
                        onChange={(e) => setSimSick(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel>{t('Izin', 'Permit')}</FieldLabel>
                      <TextInput
                        type="number"
                        min={0}
                        value={simPermit}
                        onChange={(e) => setSimPermit(e.target.value)}
                        className="font-mono text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-2 rounded-ctrl border border-mc-border bg-mc-secondary/40 p-3 text-xs">
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-mc-text">
                      <input
                        type="checkbox"
                        checked={simCamp}
                        onChange={(e) => setSimCamp(e.target.checked)}
                        className="h-4 w-4 accent-[var(--mc-accent)]"
                      />
                      <span>{t('Camp Disediakan (Akomodasi Tetap Rp 0)', 'Camp Provided (Fixed Accom Rp 0)')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-mc-text">
                      <input
                        type="checkbox"
                        checked={simIncludeOtFixed}
                        onChange={(e) => setSimIncludeOtFixed(e.target.checked)}
                        className="h-4 w-4 accent-[var(--mc-accent)]"
                      />
                      <span>{t('Sertakan Akomodasi Tetap di Dasar OT (/173)', 'Include Fixed Accom in OT Base (/173)')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-mc-text">
                      <input
                        type="checkbox"
                        checked={simIncludeBpjsFixed}
                        onChange={(e) => setSimIncludeBpjsFixed(e.target.checked)}
                        className="h-4 w-4 accent-[var(--mc-accent)]"
                      />
                      <span>{t('Sertakan Akomodasi Tetap di Dasar BPJS', 'Include Fixed Accom in BPJS Base')}</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 font-medium text-mc-text">
                      <input
                        type="checkbox"
                        checked={simThr}
                        onChange={(e) => setSimThr(e.target.checked)}
                        className="h-4 w-4 accent-[var(--mc-accent)]"
                      />
                      <span>{t('Sertakan Simulasi THR (1× Gaji Pokok)', 'Include THR Simulation (1× Basic)')}</span>
                    </label>
                  </div>
                </Panel>

                {/* Live Side-by-Side Comparison Card */}
                <ClayCard className="flex flex-col justify-between p-4 lg:col-span-6">
                  <div>
                    <div className="mb-3 flex items-center justify-between border-b border-mc-border pb-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-mc-text">
                        {t('Perbandingan: Aktual vs Simulasi', 'Comparison: Actual vs Simulated')}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-mc-accent">
                        {simulation.attSummary.workDays}d · {simulation.attSummary.calcHoursTotal} idx
                      </span>
                    </div>

                    <div className="divide-y divide-mc-border/60 text-xs">
                      {[
                        {
                          label: t('Gaji Pokok', 'Basic Salary'),
                          actual: statement.earnings.basicSalary,
                          sim: simulation.earnings.basicSalary,
                        },
                        {
                          label: t('Tunjangan Akomodasi', 'Accommodation'),
                          actual: statement.earnings.accomTotal,
                          sim: simulation.earnings.accomTotal,
                        },
                        {
                          label: t('Tunjangan Lapangan', 'Field Allowance'),
                          actual: statement.earnings.fieldTotal,
                          sim: simulation.earnings.fieldTotal,
                        },
                        {
                          label: t('Tunjangan Malam (NS)', 'Night Allowance'),
                          actual: statement.earnings.nightShiftTotal,
                          sim: simulation.earnings.nightShiftTotal,
                        },
                        {
                          label: 'Overtime (PP 35/2021)',
                          actual: statement.earnings.overtimeTotal,
                          sim: simulation.earnings.overtimeTotal,
                        },
                        {
                          label: t('Total Gaji Kotor (Gross)', 'Total Gross'),
                          actual: statement.earnings.totalGross,
                          sim: simulation.earnings.totalGross,
                          bold: true,
                        },
                        {
                          label: `PPh 21 (TER ${simulation.deductions.pph21TerCategory} ${simulation.deductions.pph21TerRatePct}%)`,
                          actual: statement.deductions.pph21Amount,
                          sim: simulation.deductions.pph21Amount,
                        },
                        {
                          label: t('Total Potongan', 'Total Deductions'),
                          actual: statement.deductions.totalDeductions,
                          sim: simulation.deductions.totalDeductions,
                        },
                      ].map((row) => {
                        const delta = Math.round(row.sim - row.actual);
                        return (
                          <div
                            key={row.label}
                            className={`grid grid-cols-12 items-center gap-1 py-2 ${
                              row.bold ? 'font-bold text-mc-text' : 'text-mc-text-secondary'
                            }`}
                          >
                            <div className="col-span-5 truncate">{row.label}</div>
                            <div className="col-span-3 text-right font-mono text-[11px] tabular-nums">
                              {formatIdr(row.actual)}
                            </div>
                            <div className="col-span-4 text-right font-mono text-[11px] font-semibold text-mc-text tabular-nums">
                              <div>{formatIdr(row.sim)}</div>
                              {delta !== 0 && (
                                <div
                                  className={`text-[9px] font-bold ${
                                    delta > 0 ? 'text-status-success' : 'text-status-critical'
                                  }`}
                                >
                                  {delta > 0 ? '+' : ''}
                                  {formatIdr(delta)}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Final Net Delta Hero Box */}
                  <div className="mt-4 rounded-card border border-status-success-border bg-status-success-bg p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-status-success">
                        {t('Estimasi Gaji Netto (Simulasi)', 'Simulated Net Salary (THP)')}
                      </span>
                      <span className="font-mono text-lg font-extrabold text-status-success tabular-nums">
                        {formatIdr(simulation.netSalary)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-mc-text-secondary tabular-nums">
                      <span>{t('Aktual', 'Actual')}: {formatIdr(statement.netSalary)}</span>
                      <span className="font-bold text-mc-text">
                        {t('Selisih', 'Delta')}:{' '}
                        {simulation.netSalary - statement.netSalary >= 0 ? '+' : ''}
                        {formatIdr(simulation.netSalary - statement.netSalary)}
                      </span>
                    </div>
                  </div>
                </ClayCard>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: EDITABLE COMPENSATION PROFILE & CHANGE REQUESTS            */}
          {/* ================================================================= */}
          {tab === 'profile' && (
            <div key="comp-profile" className="mc-tab-enter space-y-4">
              {/* Pending Change Request Status Card */}
              {statement.pendingChangeRequest && (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-status-warning-border bg-status-warning-bg px-4 py-3 text-xs text-status-warning">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 font-bold">
                      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {t(
                          'Pengajuan Perubahan Sedang Menunggu Verifikasi Admin HR',
                          'Change Request Pending HR Admin Verification',
                        )}
                      </span>
                    </div>
                    <div className="text-[11px] opacity-90">
                      {t('Dikirim:', 'Submitted:')}{' '}
                      {new Date(statement.pendingChangeRequest.createdAt).toLocaleString('id-ID')}
                      {statement.pendingChangeRequest.reason
                        ? ` · ${t('Catatan:', 'Reason:')} "${statement.pendingChangeRequest.reason}"`
                        : ''}
                    </div>
                    <div className="font-mono text-[11px] font-semibold">
                      {t('Usulan Gaji Pokok:', 'Proposed Basic:')}{' '}
                      {formatIdr(
                        statement.pendingChangeRequest.proposedData.basicSalary ??
                          statement.profile.basicSalary,
                      )}{' '}
                      · PTKP:{' '}
                      {statement.pendingChangeRequest.proposedData.ptkpStatus ??
                        statement.profile.ptkpStatus}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={handleCancelPendingRequest}
                  >
                    {t('Batalkan Pengajuan', 'Cancel Request')}
                  </Button>
                </div>
              )}

              {/* Last Rejected Notice */}
              {!statement.pendingChangeRequest &&
                statement.lastChangeRequest?.status === 'REJECTED' && (
                  <div className="flex items-start gap-2.5 rounded-card border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs text-status-critical">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="font-bold">
                        {t(
                          'Pengajuan Perubahan Sebelumnya Ditolak oleh Admin HR',
                          'Previous Change Request Was Rejected by HR Admin',
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px]">
                        {statement.lastChangeRequest.reviewNote ||
                          t('Silakan perbaiki data lalu ajukan ulang.', 'Please revise and resubmit.')}
                        {statement.lastChangeRequest.reviewedByName
                          ? ` — ${statement.lastChangeRequest.reviewedByName}`
                          : ''}
                      </div>
                    </div>
                  </div>
                )}

              <CompensationProfileForm
                profile={statement.profile}
                mode="employee"
                pendingChangeRequest={statement.pendingChangeRequest ?? null}
                busy={busy}
                onSave={handleSaveProfile}
                onJumpToSimulator={() => setTab('simulator')}
              />
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
