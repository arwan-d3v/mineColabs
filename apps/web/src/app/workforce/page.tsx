'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, Clock, GraduationCap, Printer, Upload } from 'lucide-react';
import {
  AttendanceLogDto,
  BatchImportTarget,
  EmployeeDto,
  LeaveRequestDto,
  OnCallCalloutDto,
  OnCallScheduleDto,
  PERMISSIONS,
  RoleCode,
  RosterCalendarResponseDto,
  RosterPeriodDto,
  ScheduleCategory,
  ShiftTemplateDto,
  TicketDto,
  TrainingMatrixResponseDto,
  WorkCyclePatternDto,
} from '@minecolabs/shared';
import { BatchImportModal } from '@/components/imports/BatchImportModal';
import { AppShell } from '@/components/navigation/AppShell';
import { CustomCycleModal } from '@/components/workforce/CustomCycleModal';
import { PeriodPlannerModal } from '@/components/workforce/PeriodPlannerModal';
import {
  CreateShiftPayload,
  ShiftTemplateModal,
} from '@/components/workforce/ShiftTemplateModal';
import {
  WorkforceTab,
  WorkforceViewProps,
} from '@/components/workforce/workforce-helpers';
import { apiFetch, isNetworkOrOfflineError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getCurrentPositionNativeAware, triggerHaptic } from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { SYNC_COMPLETED_EVENT, useOfflineSync } from '@/lib/offline-sync-context';

// True Code-Split + Tree-Split Rendering: Desktop vs Mobile (PWA / APK)
const DesktopWorkforceView = dynamic(
  () => import('@/components/workforce/DesktopWorkforceView'),
  { ssr: true },
);
const MobileWorkforceView = dynamic(
  () => import('@/components/workforce/MobileWorkforceView'),
  { ssr: false },
);

export default function WorkforcePage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout, isHydrated } = useDevice();
  const { toast, confirm, runWithProgress, isOnline } = useFeedback();
  const { readCache, writeCache, enqueueMutation } = useOfflineSync();
  const router = useRouter();

  const canRead = hasPermission(PERMISSIONS.WORKFORCE_READ);
  const canReadEmployees = hasPermission(PERMISSIONS.EMPLOYEE_READ);
  const canWrite = hasPermission(PERMISSIONS.WORKFORCE_WRITE);
  const canApproveLeave = hasPermission(PERMISSIONS.WORKFORCE_APPROVE);
  const canPayrollAdmin = hasPermission(PERMISSIONS.PAYROLL_ADMIN);
  const canClosePeriod = canApproveLeave || canPayrollAdmin;
  const canReopenPeriod =
    canPayrollAdmin ||
    user?.role === RoleCode.ADMIN ||
    user?.role === RoleCode.SUPER_ADMIN;

  const [tab, setTab] = useState<WorkforceTab>('attendance');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Core workforce state
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [shifts, setShifts] = useState<ShiftTemplateDto[]>([]);
  const [patterns, setPatterns] = useState<WorkCyclePatternDto[]>([]);
  const [periods, setPeriods] = useState<RosterPeriodDto[]>([]);
  const [roster, setRoster] = useState<RosterCalendarResponseDto | null>(null);
  const [leaves, setLeaves] = useState<LeaveRequestDto[]>([]);
  const [attendance, setAttendance] = useState<AttendanceLogDto[]>([]);
  const [onCalls, setOnCalls] = useState<OnCallScheduleDto[]>([]);
  const [callouts, setCallouts] = useState<OnCallCalloutDto[]>([]);
  const [trainingMatrix, setTrainingMatrix] = useState<TrainingMatrixResponseDto | null>(null);
  const [tickets, setTickets] = useState<TicketDto[]>([]);

  // Roster period / horizon filter state
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>('');
  const [horizonDays, setHorizonDays] = useState<number>(30);
  const [customFrom, setCustomFrom] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [customTo, setCustomTo] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 29);
    return d.toISOString().slice(0, 10);
  });
  const [useCustomRange, setUseCustomRange] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ScheduleCategory>('ALL');
  const didInitDefaultPeriod = useRef(false);

  // Modals
  const [showCustomCycleModal, setShowCustomCycleModal] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showTrainingImportModal, setShowTrainingImportModal] = useState(false);
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerTab, setPlannerTab] = useState<'assign' | 'periods'>('assign');
  const [plannerEmpId, setPlannerEmpId] = useState<string | undefined>(undefined);
  const [plannerDate, setPlannerDate] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/');
    }
  }, [isLoading, user, canRead, router]);

  const buildRosterQuery = useCallback(
    (overridePeriodId?: string) => {
      const qs = new URLSearchParams();
      const pid = overridePeriodId !== undefined ? overridePeriodId : selectedPeriodId;
      if (pid) {
        qs.set('periodId', pid);
      } else if (useCustomRange && customFrom && customTo) {
        qs.set('from', customFrom);
        qs.set('to', customTo);
      } else {
        qs.set('days', String(horizonDays));
      }
      if (categoryFilter !== 'ALL') {
        qs.set('scheduleCategory', categoryFilter);
      }
      return `/workforce/roster?${qs.toString()}`;
    },
    [selectedPeriodId, useCustomRange, customFrom, customTo, horizonDays, categoryFilter],
  );

  const loadRosterOnly = useCallback(
    async (overridePeriodId?: string) => {
      try {
        const ros = await runWithProgress('Memuat jadwal & coverage matrix…', async (setStep) => {
          setStep(45, 'Menghitung counter on-site & KIMPER…');
          const res = await apiFetch<RosterCalendarResponseDto>(
            buildRosterQuery(overridePeriodId),
          );
          setStep(90, 'Menyusun tampilan matriks…');
          return res;
        });
        setRoster(ros);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load roster';
        setError(msg);
        toast({ tone: 'danger', title: 'Gagal memuat roster', description: msg });
      }
    },
    [buildRosterQuery, runWithProgress, toast],
  );

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [emps, sh, pats, perList, lvs, att, ocs, cos, trm, tks] = await Promise.all([
        canReadEmployees
          ? apiFetch<EmployeeDto[]>('/employees').catch(() => [] as EmployeeDto[])
          : Promise.resolve([] as EmployeeDto[]),
        apiFetch<ShiftTemplateDto[]>('/workforce/shifts'),
        apiFetch<WorkCyclePatternDto[]>('/workforce/patterns'),
        apiFetch<RosterPeriodDto[]>('/workforce/periods').catch(() => [] as RosterPeriodDto[]),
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
      setPeriods(perList);
      setLeaves(lvs);
      setAttendance(att);
      setOnCalls(ocs);
      setCallouts(cos);
      setTrainingMatrix(trm);
      setTickets(tks);

      // Select default Tutup Buku period on initial load if available
      let effectivePeriodId = selectedPeriodId;
      if (!didInitDefaultPeriod.current && perList.length > 0) {
        didInitDefaultPeriod.current = true;
        const def = perList.find((p) => p.isDefault) ?? perList[0];
        if (def) {
          effectivePeriodId = def.id;
          setSelectedPeriodId(def.id);
        }
      }

      const ros = await apiFetch<RosterCalendarResponseDto>(
        buildRosterQuery(effectivePeriodId),
      );
      setRoster(ros);
      void Promise.all([
        writeCache('workforce:roster:self', ros),
        writeCache('workforce:attendance', att),
      ]);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        const [cachedRoster, cachedAtt] = await Promise.all([
          readCache<RosterCalendarResponseDto>('workforce:roster:self'),
          readCache<AttendanceLogDto[]>('workforce:attendance'),
        ]);
        if (cachedRoster) setRoster(cachedRoster);
        if (cachedAtt) setAttendance(cachedAtt);
        if (cachedRoster || cachedAtt) {
          setError(null);
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'Failed to load workforce data');
    } finally {
      setLoading(false);
    }
  }, [buildRosterQuery, canReadEmployees, selectedPeriodId, readCache, writeCache]);

  useEffect(() => {
    if (user && canRead) loadAll();
    const onSynced = () => {
      if (user && canRead) void loadAll();
    };
    window.addEventListener(SYNC_COMPLETED_EVENT, onSynced);
    return () => window.removeEventListener(SYNC_COMPLETED_EVENT, onSynced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, canRead]);

  // Reload roster smoothly when filter/period changes after initial load
  useEffect(() => {
    if (!loading && user && canRead) {
      loadRosterOnly();
    }
  }, [selectedPeriodId, horizonDays, useCustomRange, customFrom, customTo, categoryFilter, loading, user, canRead, loadRosterOnly]);

  const runAction = async (
    fn: () => Promise<void>,
    successMsg: string,
    progressLabel = 'Menyimpan perubahan ke database…',
  ) => {
    if (!isOnline) {
      toast({
        tone: 'warning',
        title: 'Tidak dapat menyimpan saat offline',
        description: 'Periksa koneksi internet Anda lalu coba kembali.',
      });
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await runWithProgress(progressLabel, async (setStep) => {
        setStep(42, progressLabel);
        await fn();
        setStep(82, 'Menyinkronkan data & coverage…');
        await loadAll();
      });
      setMessage(successMsg);
      toast({ tone: 'success', title: 'Berhasil Disimpan', description: successMsg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Operation failed';
      setError(msg);
      toast({ tone: 'danger', title: 'Operasi Gagal', description: msg });
    } finally {
      setBusy(false);
    }
  };

  // Helper: detect if painting/assigning WORK or LS directly after NS (Fatigue Risk)
  const hasPrevNightShift = (employeeId: string, targetDates: string[]): string | null => {
    const row = roster?.rows.find((r) => r.employeeId === employeeId);
    if (!row) return null;
    for (const dateStr of targetDates) {
      const idx = row.days.findIndex((d) => d.date === dateStr);
      if (idx > 0 && row.days[idx - 1].dayType === 'NS') {
        return dateStr;
      }
    }
    return null;
  };

  const handleSelfClock = async (kind: 'clock-in' | 'clock-out') => {
    void triggerHaptic('medium');
    let lat: number | undefined;
    let lng: number | undefined;
    const pos = await getCurrentPositionNativeAware(3500);
    if (pos) {
      lat = pos.lat;
      lng = pos.lng;
    }
    const clientTimestamp = new Date().toISOString();
    const payload = { lat, lng, clientTimestamp };

    if (!isOnline) {
      await enqueueMutation({
        kind: kind === 'clock-in' ? 'ATTENDANCE_CLOCK_IN' : 'ATTENDANCE_CLOCK_OUT',
        label:
          kind === 'clock-in'
            ? `Clock-In Lapangan (${new Date(clientTimestamp).toLocaleTimeString()})`
            : `Clock-Out Lapangan (${new Date(clientTimestamp).toLocaleTimeString()})`,
        method: 'POST',
        path: `/workforce/attendance/${kind}`,
        payload,
        entityType: 'ATTENDANCE',
      });
      void triggerHaptic('success');
      return;
    }

    await runAction(
      async () => {
        try {
          await apiFetch(`/workforce/attendance/${kind}`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
        } catch (err) {
          if (isNetworkOrOfflineError(err)) {
            await enqueueMutation({
              kind: kind === 'clock-in' ? 'ATTENDANCE_CLOCK_IN' : 'ATTENDANCE_CLOCK_OUT',
              label:
                kind === 'clock-in'
                  ? `Clock-In Lapangan (${new Date(clientTimestamp).toLocaleTimeString()})`
                  : `Clock-Out Lapangan (${new Date(clientTimestamp).toLocaleTimeString()})`,
              method: 'POST',
              path: `/workforce/attendance/${kind}`,
              payload,
              entityType: 'ATTENDANCE',
            });
            return;
          }
          throw err;
        }
      },
      kind === 'clock-in' ? 'Clock-In recorded successfully.' : 'Clock-Out recorded successfully.',
    );
  };

  const handleCreateShift = async (
    payload: CreateShiftPayload,
  ): Promise<ShiftTemplateDto | void> => {
    let created: ShiftTemplateDto | undefined;
    await runAction(async () => {
      created = await apiFetch<ShiftTemplateDto>('/workforce/shifts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }, `Custom shift ${payload.code.toUpperCase()} (${payload.startTime}-${payload.endTime}) berhasil disimpan.`);
    return created;
  };

  if (isLoading || !user || !canRead) return null;

  const viewProps: WorkforceViewProps = {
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
    onSelectPeriod: (pid) => {
      setUseCustomRange(false);
      setSelectedPeriodId(pid);
    },
    onApplyCustomRange: (from, to) => {
      setSelectedPeriodId('');
      setCustomFrom(from);
      setCustomTo(to);
      setUseCustomRange(true);
    },
    onQuickHorizon: (days) => {
      setSelectedPeriodId('');
      setUseCustomRange(false);
      setHorizonDays(days);
    },
    onCategoryFilterChange: setCategoryFilter,
    onOpenCustomCycleModal: () => setShowCustomCycleModal(true),
    onOpenShiftModal: () => setShowShiftModal(true),
    onOpenPrintView: () => {
      const qs = new URLSearchParams();
      if (selectedPeriodId) {
        qs.set('periodId', selectedPeriodId);
      } else if (useCustomRange && customFrom && customTo) {
        qs.set('from', customFrom);
        qs.set('to', customTo);
      } else {
        qs.set('days', String(horizonDays));
      }
      if (categoryFilter !== 'ALL') {
        qs.set('scheduleCategory', categoryFilter);
      }
      window.open(`/workforce/print?${qs.toString()}`, '_blank', 'noopener,noreferrer');
    },
    onOpenPeriodPlanner: (opts) => {
      setPlannerTab(opts?.tab ?? 'assign');
      setPlannerEmpId(opts?.employeeId);
      setPlannerDate(opts?.preselectDate);
      setPlannerOpen(true);
    },
    onToggleKimper: async (employeeId, active) => {
      const target = roster?.rows.find((r) => r.employeeId === employeeId);
      const empLabel = target ? `${target.employeeCode} — ${target.fullName}` : 'Karyawan ini';
      const ok = await confirm({
        tone: active ? 'info' : 'warning',
        title: active ? 'Aktifkan KIMPER & Sinkronkan Training?' : 'Nonaktifkan Status KIMPER?',
        description: active
          ? `Anda akan mengaktifkan KIMPER untuk ${empLabel} selama 12 bulan ke depan.`
          : `Anda akan menonaktifkan status KIMPER untuk ${empLabel}.`,
        warningText: active
          ? 'Sistem otomatis membuat/memperbarui sertifikat HSE-KIMPER (VALID) di Training Matrix dan menambah kuota KIMPER shift.'
          : 'Sertifikat HSE-KIMPER aktif karyawan ini akan ditandai EXPIRED di Training Matrix dan kuota KIMPER shift akan berkurang.',
        confirmLabel: active ? 'Ya, Aktifkan & Sinkronkan' : 'Ya, Nonaktifkan KIMPER',
      });
      if (!ok) return;
      await runAction(
        () =>
          apiFetch('/workforce/kimper/toggle', {
            method: 'POST',
            body: JSON.stringify({ employeeId, active }),
          }).then(() => undefined),
        active
          ? 'KIMPER diaktifkan & tersinkron ke Training Matrix (HSE-KIMPER valid).'
          : 'KIMPER dinonaktifkan & tersinkron ke Training Matrix.',
        'Menyinkronkan KIMPER ↔ Training Matrix…',
      );
    },
    onQuickPaintCell: async ({ employeeId, date, dayType, shiftTemplateId }) => {
      // K3 Fatigue Guard Confirm Pop-Up if transitioning directly from NS -> DS/LS
      if (dayType === 'WORK' || dayType === 'LS') {
        const riskDate = hasPrevNightShift(employeeId, [date]);
        if (riskDate) {
          const target = roster?.rows.find((r) => r.employeeId === employeeId);
          const ok = await confirm({
            tone: 'danger',
            title: 'Peringatan K3 / Fatigue Transition',
            description: `${target?.fullName || 'Karyawan'} bertugas Night Shift (NS) tepat sehari sebelum ${date}.`,
            warningText:
              'Standar keselamatan tambang mewajibkan minimal 1 hari OFF transisi setelah Night Shift sebelum masuk Day Shift atau Long Shift.',
            details: [
              `Tanggal target: ${date} (${dayType === 'LS' ? 'Long Shift Pengawasan' : 'Day Shift'})`,
              'Jika tetap dilanjutkan, sel akan ditandai garis peringatan Fatigue.',
            ],
            confirmLabel: 'Tetap Lanjutkan (Override K3)',
            cancelLabel: 'Batalkan',
          });
          if (!ok) return;
        }
      }
      if (dayType === 'CLEAR') {
        const ok = await confirm({
          tone: 'warning',
          title: 'Reset Sel ke Siklus Default?',
          description: `Override manual pada tanggal ${date} akan dihapus dan jadwal kembali mengikuti pola dasar karyawan.`,
          confirmLabel: 'Ya, Reset Sel',
        });
        if (!ok) return;
      }
      await runAction(
        () =>
          apiFetch('/workforce/roster/overrides/bulk', {
            method: 'POST',
            body: JSON.stringify(
              dayType === 'CLEAR'
                ? { employeeId, dates: [date], clear: true }
                : {
                    employeeId,
                    dates: [date],
                    dayType,
                    shiftTemplateId: shiftTemplateId ?? null,
                    notes: `Quick-paint ${dayType}`,
                  },
            ),
          }).then(() => undefined),
        dayType === 'CLEAR'
          ? `Sel ${date} di-reset ke siklus default.`
          : `Sel ${date} diubah menjadi ${dayType}.`,
        `Memperbarui sel ${date}…`,
      );
    },
    onAssignRoster: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/roster/assign', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'Profil & siklus roster karyawan berhasil diperbarui.',
        'Menyimpan profil roster karyawan…',
      ),
    onSubmitLeave: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/leaves', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'Pengajuan cuti berhasil dikirim.',
        'Mengirim pengajuan cuti…',
      ),
    onDecideLeave: async (id, status) => {
      const lv = leaves.find((l) => l.id === id);
      const ok = await confirm({
        tone: status === 'APPROVED' ? 'success' : 'danger',
        title: status === 'APPROVED' ? 'Setujui Pengajuan Cuti?' : 'Tolak Pengajuan Cuti?',
        description: lv
          ? `${lv.employee.employeeCode} — ${lv.employee.fullName} (${lv.leaveType}, ${lv.startDate.slice(0, 10)} → ${lv.endDate.slice(0, 10)} · ${lv.totalDays} hari).`
          : 'Konfirmasi keputusan pengajuan cuti karyawan.',
        warningText:
          status === 'APPROVED'
            ? 'Tanggal cuti yang disetujui otomatis menimpa jadwal kerja di Roster Matrix dan memengaruhi kuota coverage.'
            : 'Pengajuan akan berstatus REJECTED dan jadwal kerja karyawan tetap berjalan normal.',
        confirmLabel: status === 'APPROVED' ? 'Ya, Approve Cuti' : 'Ya, Reject Cuti',
      });
      if (!ok) return;
      await runAction(
        () =>
          apiFetch(`/workforce/leaves/${id}/decide`, {
            method: 'POST',
            body: JSON.stringify({ status }),
          }).then(() => undefined),
        status === 'APPROVED' ? 'Pengajuan cuti disetujui.' : 'Pengajuan cuti ditolak.',
        'Memproses keputusan cuti…',
      );
    },
    onSelfClock: handleSelfClock,
    onManualAttendance: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/attendance/manual', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'Log absensi manual & jam masuk/keluar tersimpan.',
        'Menyimpan koreksi absensi…',
      ),
    onVerifyAttendance: async ({ id, verified, verifiedWorkHours, verificationNote }) => {
      const rec = attendance.find((a) => a.id === id);
      const ok = await confirm({
        tone: verified ? 'success' : 'warning',
        title: verified
          ? 'Verifikasi Kehadiran Aktual (Foreman / SPV)?'
          : 'Batalkan Verifikasi SPV/FM?',
        description: rec
          ? verified
            ? `Konfirmasi kehadiran aktual ${rec.employee.fullName} (${rec.workDate.slice(0, 10)}). Jam kerja terverifikasi akan langsung masuk ke perhitungan Payroll aktual.`
            : `Status verifikasi SPV/FM untuk ${rec.employee.fullName} (${rec.workDate.slice(0, 10)}) akan dicabut.`
          : 'Ubah status verifikasi kehadiran ini?',
        details:
          verified && verifiedWorkHours != null
            ? [`Jam Kerja Aktual Terverifikasi: ${verifiedWorkHours} jam`]
            : undefined,
        confirmLabel: verified ? 'Ya, Verifikasi & Sinkron Payroll' : 'Ya, Batalkan Verifikasi',
      });
      if (!ok) return;
      await runAction(
        () =>
          apiFetch(`/workforce/attendance/${id}/verify`, {
            method: 'POST',
            body: JSON.stringify({
              verified,
              ...(verifiedWorkHours !== undefined ? { verifiedWorkHours } : {}),
              ...(verificationNote !== undefined ? { verificationNote } : {}),
            }),
          }).then(() => undefined),
        verified
          ? 'Kehadiran aktual diverifikasi SPV/FM & otomatis tersinkron ke Payroll.'
          : 'Verifikasi kehadiran dibatalkan.',
        verified ? 'Memverifikasi kehadiran aktual…' : 'Membatalkan verifikasi…',
      );
    },
    onCreateOnCall: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/on-call', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'Jadwal On-Call standby berhasil ditambahkan.',
        'Menyimpan jadwal On-Call…',
      ),
    onDeleteOnCall: async (id) => {
      const oc = onCalls.find((o) => o.id === id);
      const ok = await confirm({
        tone: 'danger',
        title: 'Hapus Slot On-Call Standby?',
        description: oc
          ? `Hapus standby ${oc.employee.fullName} untuk area "${oc.scopeArea}"?`
          : 'Hapus jadwal On-Call standby ini?',
        warningText: 'Penghapusan slot On-Call akan mencabut penanda OC pada matriks roster.',
        confirmLabel: 'Ya, Hapus Slot',
      });
      if (!ok) return;
      await runAction(
        () =>
          apiFetch(`/workforce/on-call/${id}`, {
            method: 'DELETE',
          }).then(() => undefined),
        'Slot On-Call standby dihapus.',
        'Menghapus slot On-Call…',
      );
    },
    onCreateCallout: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/on-call/callouts', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'On-call callout logged.',
      ),
    onRecordTraining: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/training/records', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'Training certificate recorded.',
      ),
    onCreateTrainingCatalog: (payload) =>
      runAction(
        () =>
          apiFetch('/workforce/training/catalog', {
            method: 'POST',
            body: JSON.stringify(payload),
          }).then(() => undefined),
        'Training catalog item added.',
      ),
  };

  return (
    <AppShell
      breadcrumb="Attendance, Roster & Training"
      actions={[
        {
          id: 'wf-attendance',
          label: 'Attendance',
          icon: Clock,
          variant: tab === 'attendance' ? 'primary' : 'secondary',
          primaryMobile: true,
          onClick: () => setTab('attendance'),
        },
        {
          id: 'wf-roster',
          label: 'Roster',
          icon: CalendarClock,
          variant: tab === 'roster' ? 'primary' : 'secondary',
          primaryMobile: true,
          onClick: () => setTab('roster'),
        },
        {
          id: 'wf-training',
          label: 'Training & KIMPER',
          shortLabel: 'Training',
          icon: GraduationCap,
          variant: tab === 'training' ? 'primary' : 'secondary',
          hidden:
            !hasPermission(PERMISSIONS.WORKFORCE_TRAINING_VIEW) &&
            !hasPermission(PERMISSIONS.WORKFORCE_WRITE),
          onClick: () => setTab('training'),
        },
        {
          id: 'wf-export-roster',
          label: 'Export Roster',
          icon: Printer,
          variant: 'secondary',
          href: '/workforce/print',
        },
        {
          id: 'wf-import-cert',
          label: 'Import KIMPER CSV',
          icon: Upload,
          variant: 'secondary',
          hidden: !canWrite,
          onClick: () => {
            setTab('training');
            setShowTrainingImportModal(true);
          },
        },
      ]}
    >
      {tab === 'training' && canWrite && (
        <div className="mb-3 flex items-center justify-end">
          <button
            type="button"
            onClick={() => setShowTrainingImportModal(true)}
            className="tactile-btn-secondary inline-flex items-center gap-1.5 rounded-ctrl px-3 py-1.5 text-xs font-semibold text-mc-text"
          >
            <span>Batch Import Sertifikat / KIMPER (.CSV)</span>
          </button>
        </div>
      )}
      {isHydrated && isMobileLayout ? (
        <MobileWorkforceView {...viewProps} />
      ) : (
        <DesktopWorkforceView {...viewProps} />
      )}

      {/* Liquid Glass Modal / Mobile Bottom Sheet: Custom 90-Day Cycle & Non-Staff Office */}
      <CustomCycleModal
        open={showCustomCycleModal}
        onClose={() => setShowCustomCycleModal(false)}
        shifts={shifts}
        busy={busy}
        onCreateShift={canWrite ? handleCreateShift : undefined}
        onSubmit={async (payload) => {
          await runAction(async () => {
            await apiFetch('/workforce/patterns', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            setShowCustomCycleModal(false);
          }, 'Custom work / rotation cycle saved.');
        }}
      />

      {/* Liquid Glass Modal / Mobile Bottom Sheet: Custom Jam Masuk & Jam Keluar (Foreman / SPV+) */}
      <ShiftTemplateModal
        open={showShiftModal}
        onClose={() => setShowShiftModal(false)}
        shifts={shifts}
        busy={busy}
        onCreateShift={async (payload) => {
          await handleCreateShift(payload);
        }}
        onUpdateShift={async (id, payload) => {
          await runAction(async () => {
            await apiFetch(`/workforce/shifts/${id}`, {
              method: 'PATCH',
              body: JSON.stringify(payload),
            });
          }, `Jam shift (${payload.startTime}-${payload.endTime}) berhasil diperbarui.`);
        }}
        onDeactivateShift={async (id) => {
          const sh = shifts.find((s) => s.id === id);
          const ok = await confirm({
            tone: 'danger',
            title: 'Nonaktifkan Template Shift?',
            description: sh
              ? `Nonaktifkan ${sh.code} (${sh.startTime}–${sh.endTime}) dari daftar pilihan shift aktif?`
              : 'Nonaktifkan template shift ini?',
            warningText:
              'Shift yang dinonaktifkan tidak akan muncul di dropdown baru, namun riwayat absensi lama tetap aman.',
            confirmLabel: 'Ya, Nonaktifkan Shift',
          });
          if (!ok) return;
          await runAction(async () => {
            await apiFetch(`/workforce/shifts/${id}`, {
              method: 'DELETE',
            });
          }, 'Shift template dinonaktifkan.', 'Menonaktifkan template shift…');
        }}
      />

      {/* Liquid Glass Modal / Mobile Bottom Sheet: Tutup Buku Period & Per-Week/Day Shift Checklist */}
      <PeriodPlannerModal
        open={plannerOpen}
        onClose={() => setPlannerOpen(false)}
        initialTab={plannerTab}
        initialEmployeeId={plannerEmpId}
        initialPreselectDate={plannerDate}
        employees={employees}
        shifts={shifts}
        periods={periods}
        roster={roster}
        selectedPeriodId={selectedPeriodId}
        busy={busy}
        canClosePeriod={canClosePeriod}
        canReopenPeriod={canReopenPeriod}
        onSelectPeriod={(pid) => {
          setUseCustomRange(false);
          setSelectedPeriodId(pid);
        }}
        onTogglePeriodClosed={async (period, nextClosed) => {
          const ok = await confirm({
            tone: nextClosed ? 'warning' : 'danger',
            title: nextClosed
              ? `Kunci Periode Tutup Buku (${period.code})?`
              : `Buka Kunci Periode (${period.code})?`,
            description: nextClosed
              ? `Mengunci periode ${period.name} (${period.startDate.slice(0, 10)} s/d ${period.endDate.slice(0, 10)}) akan mencegah perubahan shift override, absensi manual, clock-in/out, verifikasi SPV, dan callout pada rentang tanggal tersebut.`
              : `Membuka kembali periode ${period.name} akan mengizinkan perubahan roster dan absensi pada periode ini, yang dapat mengubah angka estimasi Payroll.`,
            warningText: nextClosed
              ? 'Setelah dikunci, hanya Admin HR / Super Admin yang dapat membuka kembali periode ini.'
              : 'Pastikan koordinasi dengan tim Payroll HR sebelum mengubah data periode tutup buku.',
            confirmLabel: nextClosed ? 'Ya, Kunci Periode' : 'Ya, Buka Kunci',
          });
          if (!ok) return;
          await runAction(
            async () => {
              await apiFetch(`/workforce/periods/${period.id}/close`, {
                method: 'PATCH',
                body: JSON.stringify({ isClosed: nextClosed }),
              });
            },
            nextClosed
              ? `Periode ${period.code} berhasil dikunci (Tutup Buku).`
              : `Periode ${period.code} berhasil dibuka kembali.`,
            nextClosed ? 'Mengunci periode tutup buku…' : 'Membuka kunci periode…',
          );
        }}
        onCreatePeriod={async (payload) => {
          await runAction(async () => {
            const created = await apiFetch<RosterPeriodDto>('/workforce/periods', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            setUseCustomRange(false);
            setSelectedPeriodId(created.id);
          }, 'Periode tutup buku baru berhasil disimpan.');
        }}
        onBulkAssignOverrides={async (payload) => {
          if (payload.clear) {
            const ok = await confirm({
              tone: 'warning',
              title: `Reset ${payload.dates.length} Hari ke Siklus Default?`,
              description:
                'Seluruh override manual pada tanggal terpilih akan dihapus dan jadwal kembali mengikuti pola siklus karyawan.',
              confirmLabel: `Ya, Reset ${payload.dates.length} Hari`,
            });
            if (!ok) return;
          } else if (payload.dayType === 'WORK' || payload.dayType === 'LS') {
            const riskDate = hasPrevNightShift(payload.employeeId, payload.dates);
            if (riskDate) {
              const ok = await confirm({
                tone: 'danger',
                title: 'Peringatan K3 / Fatigue pada Checklist Shift',
                description: `Ditemukan transisi langsung dari Night Shift (NS) ke ${payload.dayType === 'LS' ? 'Long Shift' : 'Day Shift'} pada tanggal ${riskDate}.`,
                warningText:
                  'Disarankan menyisipkan 1 hari OFF transisi untuk mencegah fatigue. Lanjutkan hanya jika ada persetujuan pengawas.',
                confirmLabel: 'Tetap Terapkan Shift',
              });
              if (!ok) return;
            }
          } else if (payload.dates.length >= 7) {
            const ok = await confirm({
              tone: 'info',
              title: `Terapkan ${payload.dayType ?? 'Shift'} ke ${payload.dates.length} Hari?`,
              description:
                'Perubahan massal akan langsung memperbarui kalender roster dan perhitungan Coverage Matrix (Day/Night Shift).',
              details: [
                `Jumlah tanggal dipilih: ${payload.dates.length} hari`,
                payload.respectFixedOff
                  ? 'Fixed Weekly OFF karyawan tetap dipertahankan otomatis.'
                  : 'Seluruh tanggal terpilih akan ditimpa.',
              ],
              confirmLabel: 'Ya, Terapkan Perubahan',
            });
            if (!ok) return;
          }

          await runAction(
            async () => {
              await apiFetch('/workforce/roster/overrides/bulk', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            },
            payload.clear
              ? 'Override shift di-reset ke siklus default.'
              : `Shift berhasil ditetapkan pada ${payload.dates.length} hari terpilih.`,
            `Menerapkan perubahan pada ${payload.dates.length} hari…`,
          );
        }}
      />
      <BatchImportModal
        open={showTrainingImportModal}
        onClose={() => setShowTrainingImportModal(false)}
        target={BatchImportTarget.TRAINING_RECORDS}
        onImported={loadAll}
      />
    </AppShell>
  );
}
