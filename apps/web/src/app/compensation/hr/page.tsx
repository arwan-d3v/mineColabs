'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileText,
  GitPullRequest,
  Lock,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  Unlock,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  CompensationChangeRequestDto,
  CompensationProfileDto,
  DepartmentDto,
  escapeCsvCell,
  formatIdr,
  HrPayrollSummaryDto,
  HrPayrollSummaryRowDto,
  PayrollDataMode,
  PayrollStatementDto,
  PERMISSIONS,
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
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

interface DiffItem {
  label: string;
  before: string;
  after: string;
  changed: boolean;
}

function buildProfileDiff(
  current: CompensationProfileDto | undefined,
  proposed: Partial<CompensationProfileDto>,
): DiffItem[] {
  if (!current) return [];
  const fields: Array<{
    key: keyof CompensationProfileDto;
    label: string;
    fmt?: (v: unknown) => string;
  }> = [
    { key: 'basicSalary', label: 'Gaji Pokok / Bulan', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'gradeLabel', label: 'Golongan / Grade' },
    { key: 'contractType', label: 'Status Kontrak' },
    { key: 'ptkpStatus', label: 'Status PTKP' },
    { key: 'isCampProvided', label: 'Fasilitas Camp', fmt: (v) => (v ? 'Camp (Rp 0 Tetap)' : 'Non-Camp') },
    { key: 'accomFixedRate', label: 'Akomodasi Tetap / Hari', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'accomFixedDays', label: 'Hari Ketentuan Akomodasi', fmt: (v) => `${v ?? 0} hari` },
    { key: 'accomDailyRate', label: 'Akomodasi Harian / Masuk', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'accomZeroAlpaRate', label: 'Bonus Akomodasi (0 Alpa)', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'fieldDailyRate', label: 'Tunj. Lapangan / Hari', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'fieldNoAbsenceRate', label: 'Bonus Lapangan (0 A/S/I)', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'nightShiftRate', label: 'Tunjangan Malam / NS', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'includeFixedInOtBase', label: 'Akomodasi Tetap di Dasar OT', fmt: (v) => (v ? 'Ya' : 'Tidak') },
    { key: 'includeFixedInBpjsBase', label: 'Akomodasi Tetap di Dasar BPJS', fmt: (v) => (v ? 'Ya' : 'Tidak') },
    { key: 'workPatternDays', label: 'Pola Hari Kerja', fmt: (v) => `${v} Hari/Minggu` },
    { key: 'defaultShiftHours', label: 'Durasi Shift Default', fmt: (v) => `${v} Jam` },
    { key: 'naturaTaxEstimate', label: 'Tunj./Pajak Natura', fmt: (v) => formatIdr(Number(v) || 0) },
    { key: 'bankName', label: 'Nama Bank', fmt: (v) => String(v || '-') },
    { key: 'bankAccountNo', label: 'No. Rekening', fmt: (v) => String(v || '-') },
    { key: 'pohLocation', label: 'POH' },
    { key: 'workLocation', label: 'Lokasi Kerja' },
  ];

  const out: DiffItem[] = [];
  for (const f of fields) {
    if (proposed[f.key] === undefined) continue;
    const beforeRaw = current[f.key];
    const afterRaw = proposed[f.key];
    const before = f.fmt ? f.fmt(beforeRaw) : String(beforeRaw ?? '-');
    const after = f.fmt ? f.fmt(afterRaw) : String(afterRaw ?? '-');
    out.push({
      label: f.label,
      before,
      after,
      changed: before !== after,
    });
  }
  return out;
}

export default function HrPayrollSummaryPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const { runWithProgress, confirm, toast } = useFeedback();
  const router = useRouter();

  const canAdmin = hasPermission(PERMISSIONS.PAYROLL_ADMIN);
  const canSelf = hasPermission(PERMISSIONS.PAYROLL_SELF);

  const [activeTab, setActiveTab] = useState<'summary' | 'requests'>('summary');
  const [summary, setSummary] = useState<HrPayrollSummaryDto | null>(null);
  const [changeRequests, setChangeRequests] = useState<CompensationChangeRequestDto[]>([]);
  const [periods, setPeriods] = useState<RosterPeriodDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);

  const [selectedPeriodId, setSelectedPeriodId] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [dataMode, setDataMode] = useState<PayrollDataMode>('hybrid');
  const [includeThr, setIncludeThr] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'VERIFIED' | 'SELF' | 'PENDING'>('ALL');

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // HR Direct Edit Modal state
  const [editingStmt, setEditingStmt] = useState<PayrollStatementDto | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // HR Change Request Review Diff Modal state
  const [reviewingReq, setReviewingReq] = useState<CompensationChangeRequestDto | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canAdmin) router.replace(canSelf ? '/compensation' : '/');
    }
  }, [isLoading, user, canAdmin, canSelf, router]);

  const loadData = useCallback(
    async (
      periodIdArg?: string,
      deptIdArg?: string,
      thrArg?: boolean,
      modeArg?: PayrollDataMode,
    ) => {
      setError(null);
      setLoading(true);
      try {
        const pid = periodIdArg !== undefined ? periodIdArg : selectedPeriodId;
        const did = deptIdArg !== undefined ? deptIdArg : selectedDeptId;
        const thr = thrArg !== undefined ? thrArg : includeThr;
        const mode = modeArg !== undefined ? modeArg : dataMode;

        const qs = new URLSearchParams();
        if (pid) qs.set('periodId', pid);
        if (did) qs.set('departmentId', did);
        if (thr) qs.set('includeThr', 'true');
        qs.set('dataMode', mode);

        const [sumData, reqList, perList, deptList] = await runWithProgress(
          t('Menyusun rekap payroll & antrean verifikasi HR…', 'Loading HR payroll summary & approval queue…'),
          async (setStep) => {
            setStep(40);
            return Promise.all([
              apiFetch<HrPayrollSummaryDto>(`/payroll/hr/summary?${qs.toString()}`),
              apiFetch<CompensationChangeRequestDto[]>('/payroll/hr/change-requests?status=PENDING').catch(
                () => [] as CompensationChangeRequestDto[],
              ),
              apiFetch<RosterPeriodDto[]>('/workforce/periods').catch(() => [] as RosterPeriodDto[]),
              apiFetch<DepartmentDto[]>('/org/departments').catch(() => [] as DepartmentDto[]),
            ]);
          },
        );
        setSummary(sumData);
        setChangeRequests(reqList);
        setPeriods(perList);
        setDepartments(deptList);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load HR payroll summary';
        setError(msg);
        toast({
          tone: 'danger',
          title: t('Gagal memuat HR Payroll Summary', 'Failed to load HR Payroll Summary'),
          description: msg,
        });
      } finally {
        setLoading(false);
      }
    },
    [selectedPeriodId, selectedDeptId, includeThr, dataMode, runWithProgress, t, toast],
  );

  useEffect(() => {
    if (user && canAdmin) {
      loadData();
    }
  }, [user, canAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredRows = useMemo(() => {
    if (!summary) return [];
    const q = searchTerm.trim().toLowerCase();
    return summary.rows.filter((r) => {
      if (statusFilter === 'VERIFIED' && !r.isHrVerified) return false;
      if (statusFilter === 'SELF' && r.isHrVerified) return false;
      if (statusFilter === 'PENDING' && !r.hasPendingChangeRequest) return false;
      if (!q) return true;
      return (
        r.employeeCode.toLowerCase().includes(q) ||
        r.fullName.toLowerCase().includes(q) ||
        (r.departmentName || '').toLowerCase().includes(q) ||
        (r.positionTitle || '').toLowerCase().includes(q) ||
        r.gradeLabel.toLowerCase().includes(q) ||
        r.ptkpStatus.toLowerCase().includes(q)
      );
    });
  }, [summary, searchTerm, statusFilter]);

  const pendingReqByEmployee = useMemo(() => {
    const map = new Map<string, CompensationChangeRequestDto>();
    for (const r of changeRequests) {
      if (!map.has(r.employeeId)) map.set(r.employeeId, r);
    }
    return map;
  }, [changeRequests]);

  const handleOpenEdit = async (row: HrPayrollSummaryRowDto) => {
    setBusyId(row.employeeId);
    try {
      const qs = new URLSearchParams();
      if (selectedPeriodId) qs.set('periodId', selectedPeriodId);
      if (includeThr) qs.set('includeThr', 'true');
      const stmt = await runWithProgress(
        t(`Memuat profil kompensasi ${row.fullName}…`, `Loading ${row.fullName}'s profile…`),
        async (setStep) => {
          setStep(50);
          return apiFetch<PayrollStatementDto>(
            `/payroll/hr/employee/${row.employeeId}/statement?${qs.toString()}`,
          );
        },
      );
      setEditingStmt(stmt);
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal memuat profil', 'Failed to load profile'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveEmployeeProfile = async (payload: CompensationProfilePayload) => {
    if (!editingStmt) return;
    const willVerify = Boolean(payload.verify);

    // Frosted Glass Confirm Pop-Up cleanly stacked ABOVE the GlassModal (z-[95] > z-50)
    const ok = await confirm({
      tone: willVerify ? 'success' : 'info',
      title: willVerify
        ? t('Simpan & Verifikasi Resmi HR?', 'Save & Mark as HR Verified?')
        : t('Simpan Perubahan Profil Karyawan?', 'Save Employee Profile Changes?'),
      description: willVerify
        ? t(
            `Perubahan profil ${editingStmt.employee.fullName} (${editingStmt.employee.employeeCode}) akan langsung diterapkan dan dikunci sebagai data resmi "HR Verified".`,
            `${editingStmt.employee.fullName}'s (${editingStmt.employee.employeeCode}) profile changes will be applied immediately and locked as official "HR Verified".`,
          )
        : t(
            `Perubahan profil ${editingStmt.employee.fullName} (${editingStmt.employee.employeeCode}) akan disimpan oleh Admin HR tanpa mengunci status verifikasi.`,
            `${editingStmt.employee.fullName}'s (${editingStmt.employee.employeeCode}) profile changes will be saved by HR Admin without locking verification.`,
          ),
      details: [
        `${t('Gaji Pokok', 'Basic Salary')}: ${formatIdr(payload.basicSalary)}`,
        `Grade: ${payload.gradeLabel} · PTKP: ${payload.ptkpStatus}`,
        `${t('Fasilitas', 'Facility')}: ${payload.isCampProvided ? 'Camp (Rp 0 Tetap)' : `Non-Camp (${formatIdr(payload.accomFixedRate)} × ${payload.accomFixedDays}h)`}`,
        `${t('Status HR', 'HR Status')}: ${willVerify ? 'HR Verified (Terkunci)' : 'Self Input (Belum Dikunci)'}`,
      ],
      confirmLabel: willVerify
        ? t('Ya, Simpan & Verifikasi', 'Yes, Save & Verify')
        : t('Ya, Simpan Perubahan', 'Yes, Save Changes'),
    });
    if (!ok) return;

    const targetName = editingStmt.employee.fullName;
    const targetId = editingStmt.employee.id;
    setSavingProfile(true);
    try {
      await runWithProgress(
        willVerify
          ? t('Menyimpan & memverifikasi profil HR…', 'Saving & verifying official HR profile…')
          : t('Menyimpan profil kompensasi…', 'Saving compensation profile…'),
        async (setStep) => {
          setStep(55);
          await apiFetch(`/payroll/hr/employee/${targetId}/profile`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          });
        },
      );
      // Auto-close modal immediately on save completion!
      setEditingStmt(null);
      toast({
        tone: 'success',
        title: willVerify
          ? t('Profil Disimpan & Terverifikasi HR', 'Profile Saved & HR Verified')
          : t('Profil Kompensasi Diperbarui', 'Compensation Profile Updated'),
        description: t(
          `Tarif gaji & tunjangan ${targetName} berhasil diterapkan dan rekap payroll diperbarui.`,
          `${targetName}'s compensation rates have been saved and payroll summary recalculated.`,
        ),
      });
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menyimpan Profil', 'Failed to Save Profile'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleReviewDecision = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!reviewingReq) return;
    const isApprove = decision === 'APPROVED';

    const ok = await confirm({
      tone: isApprove ? 'success' : 'danger',
      title: isApprove
        ? t('Setujui & Verifikasi Pengajuan Karyawan?', 'Approve & Verify Employee Request?')
        : t('Tolak Pengajuan Perubahan Karyawan?', 'Reject Employee Change Request?'),
      description: isApprove
        ? t(
            `Seluruh perubahan yang diajukan oleh ${reviewingReq.fullName} (${reviewingReq.employeeCode}) akan diterapkan ke profil resmi dan ditandai "HR Verified".`,
            `All proposed changes by ${reviewingReq.fullName} (${reviewingReq.employeeCode}) will be applied to their official profile and marked "HR Verified".`,
          )
        : t(
            `Pengajuan dari ${reviewingReq.fullName} (${reviewingReq.employeeCode}) akan ditolak. Profil resmi saat ini tidak berubah dan catatan penolakan akan terlihat oleh karyawan.`,
            `Request from ${reviewingReq.fullName} (${reviewingReq.employeeCode}) will be rejected. Official profile remains unchanged and your note will be shown to the employee.`,
          ),
      details: reviewNote.trim() ? [`${t('Catatan HR', 'HR Note')}: ${reviewNote.trim()}`] : undefined,
      confirmLabel: isApprove
        ? t('Ya, Setujui & Verifikasi', 'Yes, Approve & Verify')
        : t('Ya, Tolak Pengajuan', 'Yes, Reject Request'),
    });
    if (!ok) return;

    const reqId = reviewingReq.id;
    const empName = reviewingReq.fullName;
    setSubmittingReview(true);
    try {
      await runWithProgress(
        isApprove
          ? t('Menerapkan perubahan & memverifikasi HR…', 'Applying changes & verifying…')
          : t('Mencatat penolakan pengajuan…', 'Recording rejection…'),
        async (setStep) => {
          setStep(55);
          await apiFetch(`/payroll/hr/change-requests/${reqId}/review`, {
            method: 'POST',
            body: JSON.stringify({
              decision,
              ...(reviewNote.trim() ? { reviewNote: reviewNote.trim() } : {}),
            }),
          });
        },
      );
      setReviewingReq(null);
      setReviewNote('');
      toast({
        tone: isApprove ? 'success' : 'info',
        title: isApprove
          ? t('Pengajuan Disetujui & Terverifikasi HR', 'Request Approved & HR Verified')
          : t('Pengajuan Perubahan Ditolak', 'Change Request Rejected'),
        description: empName,
      });
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Memproses Review', 'Review Action Failed'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleToggleVerify = async (row: HrPayrollSummaryRowDto) => {
    const nextVerified = !row.isHrVerified;
    const ok = await confirm({
      tone: nextVerified ? 'success' : 'warning',
      title: nextVerified
        ? t('Verifikasi & Kunci Profil Kompensasi?', 'Verify & Lock Compensation Profile?')
        : t('Buka Kunci Profil Kompensasi?', 'Unlock Compensation Profile?'),
      description: nextVerified
        ? t(
            `Profil ${row.fullName} (${row.employeeCode}) akan ditandai resmi "HR Verified". Perubahan oleh karyawan selanjutnya akan masuk melalui alur Pengajuan Perubahan (Approval HR).`,
            `${row.fullName} (${row.employeeCode}) will be marked "HR Verified". Future employee edits will go through the HR Change Request approval flow.`,
          )
        : t(
            `Status kunci HR untuk ${row.fullName} akan dibuka kembali ke mode "Self Input" agar karyawan dapat langsung memperbarui estimasinya.`,
            `HR lock for ${row.fullName} will be switched back to "Self Input" mode.`,
          ),
      confirmLabel: nextVerified
        ? t('Ya, Verifikasi & Kunci', 'Yes, Verify & Lock')
        : t('Ya, Buka Kunci', 'Yes, Unlock'),
    });
    if (!ok) return;

    setBusyId(row.employeeId);
    try {
      await runWithProgress(
        nextVerified
          ? t('Mengunci profil resmi HR…', 'Locking official HR profile…')
          : t('Membuka kunci profil…', 'Unlocking profile…'),
        async (setStep) => {
          setStep(60);
          await apiFetch(`/payroll/hr/employee/${row.employeeId}/verify`, {
            method: 'POST',
            body: JSON.stringify({ verified: nextVerified }),
          });
        },
      );
      toast({
        tone: 'success',
        title: nextVerified
          ? t('Profil Diverifikasi & Dikunci', 'Profile Verified & Locked')
          : t('Kunci Profil Dibuka', 'Profile Unlocked'),
        description: `${row.fullName} (${row.employeeCode})`,
      });
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal mengubah status verifikasi', 'Failed to update verification status'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSnapshot = async () => {
    if (!selectedPeriodId) return;
    const isFrozen = Boolean(summary?.snapshot);
    const activePeriod = periods.find((p) => p.id === selectedPeriodId);
    const periodLabel = activePeriod ? `${activePeriod.code} (${activePeriod.name})` : selectedPeriodId;

    const ok = await confirm({
      tone: isFrozen ? 'danger' : 'warning',
      title: isFrozen
        ? t('Buka Kunci Payroll Snapshot?', 'Unfreeze Payroll Snapshot?')
        : t('Bekukan Arsip Payroll Snapshot?', 'Freeze Official Payroll Snapshot?'),
      description: isFrozen
        ? t(
            `Arsip beku periode ${periodLabel} akan dihapus sehingga slip gaji & rekap HR kembali dihitung live dari profil dan absensi terbaru.`,
            `Frozen archive for ${periodLabel} will be removed and statements will revert to live calculation.`,
          )
        : t(
            `Seluruh slip gaji & rekap HR periode ${periodLabel} akan dibekukan secara permanen (immutable) dan periode tutup buku otomatis dikunci (CLOSED). Perubahan tarif gaji di bulan berikutnya tidak akan mengubah arsip periode ini.`,
            `All employee payslips & HR summary for ${periodLabel} will be permanently frozen as an immutable archive and the closing period will be locked.`,
          ),
      details: isFrozen
        ? undefined
        : [
            `${t('Mode Data', 'Data Mode')}: ${dataMode}`,
            `${t('Sertakan THR', 'Include THR')}: ${includeThr ? 'Ya' : 'Tidak'}`,
            `${t('Jumlah Karyawan', 'Employees')}: ${summary?.totals.employeeCount ?? 0}`,
          ],
      confirmLabel: isFrozen
        ? t('Ya, Buka Snapshot', 'Yes, Unfreeze Snapshot')
        : t('Ya, Bekukan Snapshot', 'Yes, Freeze Snapshot'),
    });
    if (!ok) return;

    setBusyId('__snapshot__');
    try {
      await runWithProgress(
        isFrozen
          ? t('Membuka kunci Payroll Snapshot…', 'Unfreezing Payroll Snapshot…')
          : t('Membekukan arsip Payroll Snapshot…', 'Freezing immutable Payroll Snapshot…'),
        async (setStep) => {
          setStep(55);
          if (isFrozen) {
            await apiFetch(`/payroll/hr/runs/${selectedPeriodId}`, { method: 'DELETE' });
          } else {
            await apiFetch('/payroll/hr/runs/freeze', {
              method: 'POST',
              body: JSON.stringify({
                periodId: selectedPeriodId,
                dataMode,
                includeThr,
              }),
            });
          }
        },
      );
      toast({
        tone: isFrozen ? 'info' : 'success',
        title: isFrozen
          ? t('Snapshot Dibuka Kembali', 'Payroll Snapshot Unfrozen')
          : t('Payroll Snapshot Berhasil Dibekukan', 'Payroll Snapshot Frozen'),
        description: periodLabel,
      });
      await loadData();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Operasi Snapshot Gagal', 'Snapshot Action Failed'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (!summary) return;
    const header = [
      'JDE/NIK',
      'Full Name',
      'Department',
      'Position',
      'Grade',
      'PTKP',
      'Camp',
      'HR Status',
      'Pending Request',
      'Work Days',
      'Night Days',
      'OT Hours',
      'Alpa',
      'Basic Salary',
      'Allowances',
      'Overtime',
      'Gross',
      'BPJS Emp',
      'PPh 21',
      'Total Deductions',
      'Net Salary',
    ];
    const lines = filteredRows.map((r) =>
      [
        r.employeeCode,
        r.fullName,
        r.departmentName || '-',
        r.positionTitle || '-',
        r.gradeLabel,
        r.ptkpStatus,
        r.isCampProvided ? 'Camp' : 'Non-Camp',
        r.isHrVerified ? 'HR Verified' : 'Self Input',
        r.hasPendingChangeRequest ? 'YES' : 'NO',
        r.workDays,
        r.nightDays,
        r.overtimeHours,
        r.absentDays,
        r.basicSalary,
        r.allowancesTotal,
        r.overtimeTotal,
        r.totalGross,
        r.bpjsEmployeeTotal,
        r.pph21Amount,
        r.totalDeductions,
        r.netSalary,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [header.map(escapeCsvCell).join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minecolabs-hr-payroll-${summary.period.from}_${summary.period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      tone: 'success',
      title: t('CSV Berhasil Diunduh', 'CSV Exported'),
      description: `${filteredRows.length} ${t('baris karyawan', 'employee rows')}`,
    });
  };

  const openPrintHrSummary = () => {
    const qs = new URLSearchParams({ mode: 'hr', dataMode });
    if (selectedPeriodId) qs.set('periodId', selectedPeriodId);
    if (selectedDeptId) qs.set('departmentId', selectedDeptId);
    if (includeThr) qs.set('includeThr', 'true');
    window.open(`/compensation/print?${qs.toString()}`, '_blank', 'noopener,noreferrer');
  };

  const openPrintEmployeePayslip = (employeeId: string) => {
    const qs = new URLSearchParams({
      mode: 'hr-employee',
      employeeId,
      dataMode,
    });
    if (selectedPeriodId) qs.set('periodId', selectedPeriodId);
    if (includeThr) qs.set('includeThr', 'true');
    window.open(`/compensation/print?${qs.toString()}`, '_blank', 'noopener,noreferrer');
  };

  const reviewDiffItems = useMemo(
    () =>
      reviewingReq
        ? buildProfileDiff(reviewingReq.currentProfile, reviewingReq.proposedData)
        : [],
    [reviewingReq],
  );

  if (isLoading || !user || !canAdmin) return null;

  return (
    <AppShell breadcrumb="HR Payroll Summary">
      {/* Page Header (Title in EN, sub-content bilingual ID default / EN) */}
      <div
        className={`mb-4 flex flex-col justify-between gap-3 ${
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
              HR Payroll Summary
            </h1>
            <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10px] font-bold text-status-critical">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              ADMIN HR ONLY
            </span>
          </div>
          <p className="mt-1 text-xs text-mc-text-secondary sm:text-sm">
            {t(
              'Rekapitulasi gaji kotor, lembur, BPJS, PPh 21 TER, edit langsung & persetujuan pengajuan perubahan karyawan (Tutup Buku 16–15)',
              'Confidential gross payroll, overtime, BPJS, PPh 21 TER summary, direct HR editing & employee change-request approvals (Cutoff 16–15)',
            )}
          </p>
        </div>

        {/* View Switcher: Summary vs Pending Change Requests */}
        <div className="flex shrink-0 rounded-panel border border-mc-border bg-mc-surface p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`rounded-ctrl px-3 py-1.5 transition ${
              activeTab === 'summary'
                ? 'tactile-btn-primary'
                : 'text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            {t('Rekap Payroll', 'Payroll Summary')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-1.5 rounded-ctrl px-3 py-1.5 transition ${
              activeTab === 'requests'
                ? 'tactile-btn-primary'
                : 'text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            <GitPullRequest className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('Pengajuan Perubahan', 'Change Requests')}</span>
            {changeRequests.length > 0 && (
              <span className="rounded-full bg-status-warning px-1.5 py-0.2 font-mono text-[10px] font-extrabold text-white">
                {changeRequests.length}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="min-w-0 space-y-5">
        {/* Alert Banner when there are Pending Employee Change Requests */}
        {changeRequests.length > 0 && activeTab === 'summary' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-status-warning-border bg-status-warning-bg px-4 py-3 text-xs text-status-warning">
            <div className="flex items-center gap-2.5 font-semibold">
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t(
                  `Ada ${changeRequests.length} pengajuan perubahan profil kompensasi karyawan menunggu verifikasi Admin HR.`,
                  `${changeRequests.length} employee compensation change request(s) awaiting HR Admin approval.`,
                )}
              </span>
            </div>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setActiveTab('requests')}
            >
              <GitPullRequest className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('Review Pengajuan', 'Review Queue')}</span>
            </Button>
          </div>
        )}

        {/* Privacy & Workflow Guide */}
        <InstructionCallout
          tone="info"
          title={t(
            'Alur Verifikasi & Edit Kompensasi (Karyawan ↔ Admin HR)',
            'Compensation Edit & Verification Workflow (Employee ↔ HR Admin)',
          )}
          summary={t(
            'Karyawan dapat mengisi & mengajukan perubahan datanya sendiri melalui menu My Compensation. Admin HR & Super Admin dapat (1) menyetujui/menolak pengajuan di tab Pengajuan Perubahan, atau (2) langsung mengubah & memverifikasi profil karyawan melalui tombol Edit pada tabel di bawah.',
            'Employees submit compensation profile updates via My Compensation. HR Admin & Super Admin can (1) approve/reject requests in Change Requests, or (2) directly edit & verify any employee via the Edit button below.',
          )}
        />

        {/* ================================================================= */}
        {/* TAB A: PENDING CHANGE REQUESTS APPROVAL QUEUE                     */}
        {/* ================================================================= */}
        {activeTab === 'requests' && (
          <div className="space-y-3">
            {changeRequests.length === 0 ? (
              <ClayCard className="p-8 text-center text-xs text-mc-text-secondary">
                <CheckCircle2 className="mx-auto mb-2 h-7 w-7 text-status-success" />
                <div className="font-bold text-mc-text">
                  {t('Tidak ada pengajuan perubahan yang menunggu review', 'No pending change requests')}
                </div>
                <div className="mt-1">
                  {t(
                    'Semua pengajuan kompensasi karyawan telah diproses. Anda tetap dapat mengedit langsung melalui tab Rekap Payroll.',
                    'All employee compensation requests are up to date. You can still edit directly in Payroll Summary.',
                  )}
                </div>
              </ClayCard>
            ) : (
              changeRequests.map((req) => {
                const diffs = buildProfileDiff(req.currentProfile, req.proposedData).filter(
                  (d) => d.changed,
                );
                return (
                  <ClayCard key={req.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-mc-text">{req.fullName}</span>
                          <span className="rounded bg-mc-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-mc-text-secondary">
                            {req.employeeCode}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-status-warning-border bg-status-warning-bg px-2 py-0.5 text-[10px] font-bold text-status-warning">
                            <Clock className="h-3 w-3" />
                            PENDING REVIEW
                          </span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-mc-text-secondary">
                          {req.positionTitle || '-'} · {req.departmentName || '-'} ·{' '}
                          {t('Diajukan:', 'Submitted:')}{' '}
                          {new Date(req.createdAt).toLocaleString('id-ID')}
                        </div>
                        {req.reason && (
                          <div className="mt-1.5 rounded-ctrl border border-mc-border bg-mc-secondary/40 px-2.5 py-1.5 text-xs text-mc-text">
                            <strong>{t('Alasan Karyawan:', 'Employee Note:')}</strong>{' '}
                            {req.reason}
                          </div>
                        )}
                      </div>

                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setReviewingReq(req);
                          setReviewNote('');
                        }}
                      >
                        <GitPullRequest className="h-3.5 w-3.5" />
                        <span>{t('Review & Verifikasi', 'Review & Verify')}</span>
                      </Button>
                    </div>

                    {/* Compact preview of changed fields */}
                    {diffs.length > 0 ? (
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {diffs.slice(0, 6).map((d) => (
                          <div
                            key={d.label}
                            className="rounded-ctrl border border-status-info-border bg-status-info-bg/40 px-2.5 py-1.5 text-[11px]"
                          >
                            <div className="font-bold text-mc-text-secondary">{d.label}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono">
                              <span className="line-through opacity-60">{d.before}</span>
                              <span>→</span>
                              <span className="font-bold text-mc-accent">{d.after}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-mc-text-secondary">
                        {t(
                          'Pengajuan verifikasi profil awal (Self Input) tanpa perbedaan angka dari data saat ini.',
                          'Initial profile verification request (Self Input) with current values.',
                        )}
                      </div>
                    )}
                  </ClayCard>
                );
              })
            )}
          </div>
        )}

        {/* ================================================================= */}
        {/* TAB B: MAIN HR PAYROLL SUMMARY                                    */}
        {/* ================================================================= */}
        {activeTab === 'summary' && (
          <>
            {/* Immutable Frozen Snapshot Banner */}
            {summary?.snapshot && (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-card border border-status-success-border bg-status-success-bg px-4 py-2.5 text-xs text-status-success">
                <div className="flex items-center gap-2 font-semibold">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {t(
                      `ARSIP BEKU (FROZEN SNAPSHOT): Periode ini telah dibekukan pada ${new Date(summary.snapshot.frozenAt).toLocaleString('id-ID')}${summary.snapshot.frozenByName ? ` oleh ${summary.snapshot.frozenByName}` : ''} (${summary.snapshot.dataMode}${summary.snapshot.includeThr ? ' + THR' : ''}). Perubahan tarif gaji baru tidak mengubah arsip ini.`,
                      `FROZEN SNAPSHOT: Archived on ${new Date(summary.snapshot.frozenAt).toLocaleString('en-US')}${summary.snapshot.frozenByName ? ` by ${summary.snapshot.frozenByName}` : ''} (${summary.snapshot.dataMode}${summary.snapshot.includeThr ? ' + THR' : ''}). Future salary edits will not alter this archive.`,
                    )}
                  </span>
                </div>
              </div>
            )}
            {/* Top Filter & Export Bar */}
            <Panel className="p-3.5 sm:p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid min-w-0 flex-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <SelectInput
                    aria-label="Cutoff period"
                    value={selectedPeriodId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedPeriodId(val);
                      loadData(val, selectedDeptId, includeThr);
                    }}
                    className="text-xs"
                  >
                    <option value="">
                      {t('Default Tutup Buku (Tgl 16 – 15)', 'Default Cutoff (16th – 15th)')}
                    </option>
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.startDate.slice(0, 10)} → {p.endDate.slice(0, 10)})
                      </option>
                    ))}
                  </SelectInput>

                  <SelectInput
                    aria-label="Department filter"
                    value={selectedDeptId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedDeptId(val);
                      loadData(selectedPeriodId, val, includeThr);
                    }}
                    className="text-xs"
                  >
                    <option value="">{t('Semua Departemen', 'All Departments')}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </SelectInput>

                  <div className="relative min-w-0">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-mc-text-secondary" />
                    <TextInput
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder={t('Cari JDE / nama / grade…', 'Search JDE / name / grade…')}
                      className="pl-8 text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <SelectInput
                      aria-label="Verification status"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(
                          e.target.value as 'ALL' | 'VERIFIED' | 'SELF' | 'PENDING',
                        )
                      }
                      className="flex-1 text-xs"
                    >
                      <option value="ALL">{t('Semua Status', 'All Status')}</option>
                      <option value="PENDING">{t('Ada Pengajuan (Pending)', 'Pending Request')}</option>
                      <option value="VERIFIED">HR Verified</option>
                      <option value="SELF">Self Input</option>
                    </SelectInput>

                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-ctrl border border-mc-border bg-mc-surface px-2.5 py-2 text-xs font-semibold text-mc-text">
                      <input
                        type="checkbox"
                        checked={includeThr}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setIncludeThr(next);
                          loadData(selectedPeriodId, selectedDeptId, next);
                        }}
                        className="h-3.5 w-3.5 accent-[var(--mc-accent)]"
                      />
                      <span>+ THR</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedPeriodId && (
                    <Button
                      type="button"
                      variant={summary?.snapshot ? 'secondary' : 'primary'}
                      size="sm"
                      disabled={loading || busyId === '__snapshot__'}
                      onClick={handleToggleSnapshot}
                      title={
                        summary?.snapshot
                          ? t(
                              'Buka kembali arsip snapshot periode ini',
                              'Unfreeze archived payroll snapshot for this period',
                            )
                          : t(
                              'Bekukan angka slip gaji periode ini sebagai arsip permanen (immutable)',
                              'Freeze this period as an immutable payroll snapshot',
                            )
                      }
                    >
                      {summary?.snapshot ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('Buka Snapshot', 'Unfreeze')}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{t('Bekukan Snapshot', 'Freeze Snapshot')}</span>
                        </>
                      )}
                    </Button>
                  )}
                  <SelectInput
                    aria-label="HR data source mode"
                    value={dataMode}
                    onChange={(e) => {
                      const next = e.target.value as PayrollDataMode;
                      setDataMode(next);
                      loadData(selectedPeriodId, selectedDeptId, includeThr, next);
                    }}
                    className="w-auto text-xs"
                  >
                    <option value="hybrid">
                      {t('Smart (Actual + Forecast)', 'Smart (Actual + Forecast)')}
                    </option>
                    <option value="forecast">
                      {t('Forecast Roster', 'Forecast Roster')}
                    </option>
                    <option value="actual_verified">
                      {t('Actual & Verified Only', 'Actual & Verified Only')}
                    </option>
                  </SelectInput>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => loadData()}
                    disabled={loading}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    <span>{t('Muat Ulang', 'Refresh')}</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportCsv}
                    disabled={!summary || filteredRows.length === 0}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>CSV</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={openPrintHrSummary}
                    disabled={!summary}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{t('Ekspor HD PNG / PDF', 'Export HD PNG / PDF')}</span>
                  </Button>
                </div>
              </div>

              {summary && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-mc-border pt-2.5 text-[11px] text-mc-text-secondary">
                  <div>
                    {t('Periode Aktif:', 'Active Period:')}{' '}
                    <strong className="text-mc-text">{summary.period.name}</strong> ·{' '}
                    <span className="font-mono">
                      {summary.period.from} → {summary.period.to} ({summary.period.totalDays}{' '}
                      {t('hari', 'days')})
                    </span>
                  </div>
                  <div className="font-mono">
                    {t('Menampilkan', 'Showing')}{' '}
                    <strong className="text-mc-text">{filteredRows.length}</strong> /{' '}
                    {summary.totals.employeeCount} {t('karyawan', 'employees')}
                  </div>
                </div>
              )}
            </Panel>

            {error && (
              <div className="rounded-card border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical">
                {error}
              </div>
            )}

            {/* 4 Claymorphic KPI StatCards */}
            {summary && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  label="Total Gross Payroll"
                  value={formatIdr(summary.totals.totalGross)}
                  sublabel={`${summary.totals.employeeCount} ${t('karyawan · Pokok', 'employees · Basic')} ${formatIdr(summary.totals.totalBasicSalary)}`}
                  icon={Wallet}
                  tone="info"
                />
                <StatCard
                  label="Total Overtime"
                  value={formatIdr(summary.totals.totalOvertime)}
                  sublabel={`${t('Total Tunjangan:', 'Total Allowances:')} ${formatIdr(summary.totals.totalAllowances)}`}
                  icon={TrendingUp}
                  tone="warning"
                />
                <StatCard
                  label="Total Deductions"
                  value={formatIdr(summary.totals.totalDeductions)}
                  sublabel={`PPh 21: ${formatIdr(summary.totals.totalPph21)} · BPJS: ${formatIdr(summary.totals.totalBpjsEmployee)}`}
                  icon={ShieldCheck}
                  tone="critical"
                />
                <StatCard
                  label="Total Net Disbursement"
                  value={formatIdr(summary.totals.totalNetSalary)}
                  sublabel={`${summary.totals.verifiedCount} Verified · ${summary.totals.selfInputCount} Self · ${summary.totals.pendingRequestsCount} Pending`}
                  icon={Users}
                  tone="success"
                />
              </div>
            )}

            {/* Data Presentation: Split Rendering (Desktop Table vs Mobile Clay Cards) */}
            {loading && !summary ? (
              <ClayCard className="p-8 text-center text-xs text-mc-text-secondary">
                {t('Menghitung estimasi seluruh karyawan periode 16–15…', 'Computing payroll estimates for all employees…')}
              </ClayCard>
            ) : summary && filteredRows.length === 0 ? (
              <ClayCard className="p-8 text-center text-xs text-mc-text-secondary">
                {t('Tidak ada data karyawan sesuai filter pencarian.', 'No employees match the current filter.')}
              </ClayCard>
            ) : summary && !isMobileLayout ? (
              <Panel className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-mc-border bg-mc-secondary/60 text-[10px] font-bold uppercase tracking-wider text-mc-text-secondary">
                        <th className="px-3 py-2.5">{t('Karyawan', 'Employee')}</th>
                        <th className="px-2 py-2.5">Grade / PTKP</th>
                        <th className="px-2 py-2.5">{t('Status HR', 'HR Status')}</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right">{t('Hadir', 'Att')}</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right">{t('Pokok', 'Basic')}</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right">{t('Tunjangan', 'Allow')}</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right">{t('Lembur', 'OT')}</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right">{t('Bruto', 'Gross')}</th>
                        <th className="whitespace-nowrap px-2 py-2.5 text-right">PPh21 / BPJS</th>
                        <th className="whitespace-nowrap px-2.5 py-2.5 text-right">{t('Netto', 'Net')}</th>
                        <th className="whitespace-nowrap px-3 py-2.5 text-right">{t('Aksi', 'Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-mc-border">
                      {filteredRows.map((row) => {
                        const isBusy = busyId === row.employeeId;
                        const pendingReq = pendingReqByEmployee.get(row.employeeId);
                        return (
                          <tr
                            key={row.employeeId}
                            className="transition hover:bg-mc-accent-soft/25"
                          >
                            <td className="max-w-[190px] px-3 py-2.5">
                              <div className="truncate font-semibold text-mc-text" title={row.fullName}>
                                {row.fullName}
                              </div>
                              <div className="truncate font-mono text-[10px] text-mc-text-secondary">
                                {row.employeeCode} · {row.positionTitle || '-'}
                              </div>
                              {row.departmentName && (
                                <div className="truncate text-[10px] text-mc-text-secondary">
                                  {row.departmentName}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              <div className="font-medium text-mc-text">{row.gradeLabel}</div>
                              <div className="mt-0.5 flex gap-1 font-mono text-[9.5px]">
                                <span className="rounded bg-mc-secondary px-1.5 py-0.5 text-mc-text-secondary">
                                  {row.ptkpStatus}
                                </span>
                                <span className="rounded bg-mc-secondary px-1.5 py-0.5 text-mc-text-secondary">
                                  {row.isCampProvided ? 'Camp' : 'Non-Camp'}
                                </span>
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5">
                              <div className="flex flex-col items-start gap-1">
                                {row.isHrVerified ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2 py-0.5 text-[10px] font-bold text-status-success">
                                    <CheckCircle2 className="h-3 w-3" />
                                    HR Verified
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-status-warning-border bg-status-warning-bg px-2 py-0.5 text-[10px] font-bold text-status-warning">
                                    Self Input
                                  </span>
                                )}
                                {pendingReq && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewingReq(pendingReq);
                                      setReviewNote('');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full border border-status-info-border bg-status-info-bg px-2 py-0.5 text-[9.5px] font-bold text-status-info hover:opacity-90"
                                  >
                                    <GitPullRequest className="h-2.5 w-2.5" />
                                    <span>{t('Review Usulan', 'Review Req')}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums">
                              <div className="font-semibold text-mc-text">
                                {row.workDays}H · {row.nightDays}NS
                              </div>
                              <div className="text-[10px] text-mc-text-secondary">
                                OT {row.overtimeHours}j
                                {row.absentDays > 0 && (
                                  <span className="ml-1 font-bold text-status-critical">
                                    · A:{row.absentDays}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums text-mc-text">
                              {formatIdr(row.basicSalary)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums text-mc-text">
                              {formatIdr(row.allowancesTotal)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono font-semibold tabular-nums text-mc-accent">
                              {formatIdr(row.overtimeTotal)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono font-semibold tabular-nums text-mc-text">
                              {formatIdr(row.totalGross)}
                            </td>
                            <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono tabular-nums">
                              <div className="text-status-critical">
                                -{formatIdr(row.pph21Amount)}
                              </div>
                              <div className="text-[10px] text-mc-text-secondary">
                                BPJS -{formatIdr(row.bpjsEmployeeTotal)}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono text-xs font-extrabold tabular-nums text-status-success">
                              {formatIdr(row.netSalary)}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleOpenEdit(row)}
                                  title={t('Edit Profil Kompensasi Langsung', 'Edit Compensation Profile')}
                                  className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[10.5px] font-semibold text-mc-text disabled:opacity-50"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleToggleVerify(row)}
                                  title={
                                    row.isHrVerified
                                      ? t('Buka Kunci Profil HR', 'Unlock HR Profile')
                                      : t('Verifikasi & Kunci Profil HR', 'Verify & Lock HR Profile')
                                  }
                                  className={`inline-flex items-center gap-1 rounded-ctrl border px-2 py-1 text-[10.5px] font-semibold transition disabled:opacity-50 ${
                                    row.isHrVerified
                                      ? 'border-status-warning-border bg-status-warning-bg text-status-warning hover:opacity-90'
                                      : 'border-status-success-border bg-status-success-bg text-status-success hover:opacity-90'
                                  }`}
                                >
                                  {row.isHrVerified ? (
                                    <>
                                      <Unlock className="h-3 w-3" />
                                      <span>{t('Buka', 'Unlock')}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-3 w-3" />
                                      <span>{t('Kunci', 'Verify')}</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openPrintEmployeePayslip(row.employeeId)}
                                  title={t('Buka Slip Gaji (HD PNG / PDF)', 'Open Payslip (HD PNG / PDF)')}
                                  className="tactile-btn-primary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[10.5px] font-semibold"
                                >
                                  <FileText className="h-3 w-3" />
                                  <span>Slip</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-mc-border-strong bg-mc-secondary/75 font-mono text-[11px] font-extrabold tabular-nums text-mc-text">
                        <td colSpan={4} className="px-3 py-3 font-sans uppercase tracking-wider">
                          TOTAL ({filteredRows.length} {t('Karyawan', 'Employees')})
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-right">
                          {formatIdr(filteredRows.reduce((a, r) => a + r.basicSalary, 0))}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-right">
                          {formatIdr(filteredRows.reduce((a, r) => a + r.allowancesTotal, 0))}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-right text-mc-accent">
                          {formatIdr(filteredRows.reduce((a, r) => a + r.overtimeTotal, 0))}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-right">
                          {formatIdr(filteredRows.reduce((a, r) => a + r.totalGross, 0))}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-right text-status-critical">
                          -{formatIdr(filteredRows.reduce((a, r) => a + r.pph21Amount, 0))}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-3 text-right text-xs text-status-success">
                          {formatIdr(filteredRows.reduce((a, r) => a + r.netSalary, 0))}
                        </td>
                        <td className="px-3 py-3" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </Panel>
            ) : (
              /* Mobile PWA/APK Split Layout: Zero-overflow stacked Clay Cards */
              <div className="space-y-3">
                {filteredRows.map((row) => {
                  const isBusy = busyId === row.employeeId;
                  const pendingReq = pendingReqByEmployee.get(row.employeeId);
                  return (
                    <ClayCard key={row.employeeId} className="min-w-0 space-y-3 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-mc-text">
                            {row.fullName}
                          </div>
                          <div className="truncate font-mono text-[11px] text-mc-text-secondary">
                            {row.employeeCode} · {row.gradeLabel} · {row.ptkpStatus}
                          </div>
                          <div className="truncate text-[11px] text-mc-text-secondary">
                            {row.positionTitle || '-'}
                            {row.departmentName ? ` · ${row.departmentName}` : ''}
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          {row.isHrVerified ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2 py-0.5 text-[10px] font-bold text-status-success">
                              <CheckCircle2 className="h-3 w-3" />
                              Verified
                            </span>
                          ) : (
                            <span className="rounded-full border border-status-warning-border bg-status-warning-bg px-2 py-0.5 text-[10px] font-bold text-status-warning">
                              Self Input
                            </span>
                          )}
                          {pendingReq && (
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingReq(pendingReq);
                                setReviewNote('');
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-status-info-border bg-status-info-bg px-2 py-0.5 text-[9.5px] font-bold text-status-info"
                            >
                              <GitPullRequest className="h-2.5 w-2.5" />
                              Review
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/40 p-2.5 text-[11px]">
                        <div className="min-w-0">
                          <div className="text-[10px] text-mc-text-secondary">
                            {t('Gaji Pokok', 'Basic')}
                          </div>
                          <div className="truncate font-mono font-semibold tabular-nums text-mc-text">
                            {formatIdr(row.basicSalary)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] text-mc-text-secondary">
                            {t('Lembur', 'Overtime')} ({row.overtimeHours}j)
                          </div>
                          <div className="truncate font-mono font-semibold tabular-nums text-mc-accent">
                            {formatIdr(row.overtimeTotal)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] text-mc-text-secondary">
                            {t('Bruto', 'Gross')} ({row.workDays}H / {row.nightDays}NS)
                          </div>
                          <div className="truncate font-mono font-semibold tabular-nums text-mc-text">
                            {formatIdr(row.totalGross)}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] text-mc-text-secondary">
                            {t('Gaji Bersih', 'Net Salary')}
                          </div>
                          <div className="truncate font-mono text-xs font-extrabold tabular-nums text-status-success">
                            {formatIdr(row.netSalary)}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleOpenEdit(row)}
                          className="justify-center"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => handleToggleVerify(row)}
                          className="justify-center"
                        >
                          {row.isHrVerified ? (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              <span>{t('Buka', 'Unlock')}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>{t('Kunci', 'Verify')}</span>
                            </>
                          )}
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openPrintEmployeePayslip(row.employeeId)}
                          className="justify-center"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Slip</span>
                        </Button>
                      </div>
                    </ClayCard>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* HR Direct Edit Compensation Profile Modal */}
      <GlassModal
        open={Boolean(editingStmt)}
        onClose={() => !savingProfile && setEditingStmt(null)}
        maxWidthClass="max-w-4xl"
        title={
          editingStmt
            ? `Edit Compensation Profile — ${editingStmt.employee.fullName}`
            : 'Edit Compensation Profile'
        }
        subtitle={
          editingStmt
            ? `${editingStmt.employee.employeeCode} · ${editingStmt.employee.positionTitle || '-'} · ${editingStmt.employee.departmentName || '-'}`
            : undefined
        }
      >
        {editingStmt && (
          <CompensationProfileForm
            profile={editingStmt.profile}
            mode="hr"
            busy={savingProfile}
            onSave={handleSaveEmployeeProfile}
            onCancel={() => setEditingStmt(null)}
          />
        )}
      </GlassModal>

      {/* HR Change Request Diff Review Modal */}
      <GlassModal
        open={Boolean(reviewingReq)}
        onClose={() => !submittingReview && setReviewingReq(null)}
        maxWidthClass="max-w-2xl"
        title={
          reviewingReq
            ? `Review Change Request — ${reviewingReq.fullName}`
            : 'Review Change Request'
        }
        subtitle={
          reviewingReq
            ? `${reviewingReq.employeeCode} · ${reviewingReq.positionTitle || '-'} · ${new Date(reviewingReq.createdAt).toLocaleString('id-ID')}`
            : undefined
        }
      >
        {reviewingReq && (
          <div className="space-y-4">
            {reviewingReq.reason && (
              <div className="rounded-card border border-status-info-border bg-status-info-bg px-3.5 py-2.5 text-xs text-status-info">
                <div className="font-bold">
                  {t('Catatan / Alasan dari Karyawan:', 'Employee Reason / Note:')}
                </div>
                <div className="mt-0.5">{reviewingReq.reason}</div>
              </div>
            )}

            <div className="overflow-hidden rounded-card border border-mc-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-mc-border bg-mc-secondary/60 text-[10px] font-bold uppercase tracking-wider text-mc-text-secondary">
                    <th className="px-3 py-2">{t('Komponen', 'Field')}</th>
                    <th className="px-3 py-2">{t('Data Resmi Saat Ini', 'Current Official')}</th>
                    <th className="px-3 py-2">{t('Usulan Karyawan', 'Employee Proposal')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border">
                  {(reviewDiffItems.some((d) => d.changed)
                    ? reviewDiffItems.filter((d) => d.changed)
                    : reviewDiffItems.slice(0, 8)
                  ).map((d) => (
                    <tr
                      key={d.label}
                      className={d.changed ? 'bg-status-warning-bg/35' : undefined}
                    >
                      <td className="px-3 py-2 font-semibold text-mc-text">{d.label}</td>
                      <td className="px-3 py-2 font-mono text-mc-text-secondary">{d.before}</td>
                      <td
                        className={`px-3 py-2 font-mono font-bold ${
                          d.changed ? 'text-mc-accent' : 'text-mc-text'
                        }`}
                      >
                        {d.after}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <FieldLabel>
                {t('Catatan Review Admin HR (Opsional)', 'HR Admin Review Note (Optional)')}
              </FieldLabel>
              <TextInput
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={t(
                  'Misal: Sesuai Offering Letter / Mohon lampirkan bukti perubahan PTKP',
                  'e.g. Matches Offering Letter / Please clarify bank account number',
                )}
                className="text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-mc-border pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submittingReview}
                onClick={() => setReviewingReq(null)}
              >
                {t('Tutup', 'Close')}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={submittingReview}
                onClick={() => handleReviewDecision('REJECTED')}
              >
                <XCircle className="h-3.5 w-3.5" />
                <span>{t('Tolak Pengajuan', 'Reject Request')}</span>
              </Button>
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={submittingReview}
                onClick={() => handleReviewDecision('APPROVED')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{t('Setujui & Verifikasi HR', 'Approve & Verify')}</span>
              </Button>
            </div>
          </div>
        )}
      </GlassModal>
    </AppShell>
  );
}
