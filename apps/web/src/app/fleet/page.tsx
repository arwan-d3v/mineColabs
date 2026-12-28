'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileWarning,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  BatchImportTarget,
  DepartmentDto,
  EmployeeDto,
  evaluateExpiryAlertTier,
  evaluatePrestartSafetyInterlock,
  FleetOverviewDto,
  MediaCategory,
  MediaEntityType,
  PERMISSIONS,
  PrestartCheckResult,
  PrestartInspectionDto,
  PrestartItemSeverity,
  PrestartOverallStatus,
  PrestartTemplateDto,
  SiteDto,
  SOCKET_EVENTS,
  VehicleDefectReportDto,
  VehicleDto,
  VehicleStatus,
} from '@minecolabs/shared';
import { BatchImportModal } from '@/components/imports/BatchImportModal';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import { Button } from '@/components/ui/Button';
import {
  FieldLabel,
  SelectInput,
  TextAreaInput,
  TextInput,
} from '@/components/ui/FormControls';
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch, isNetworkOrOfflineError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { triggerHaptic } from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';
import { SYNC_COMPLETED_EVENT, useOfflineSync } from '@/lib/offline-sync-context';
import { createRealtimeSocket } from '@/lib/socket';

type FleetTab = 'units' | 'prestart' | 'defects' | 'templates';

function VehicleStatusBadge({ status }: { status: VehicleStatus }) {
  if (status === VehicleStatus.GROUNDED_DO_NOT_OPERATE) {
    return (
      <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-critical">
        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
        GROUNDED · DO NOT OPERATE
      </span>
    );
  }
  if (status === VehicleStatus.READY) {
    return (
      <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-success">
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
        READY
      </span>
    );
  }
  if (status === VehicleStatus.IN_MAINTENANCE) {
    return (
      <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2 py-0.5 font-mono text-[10.5px] font-bold text-status-warning">
        <Wrench className="h-3 w-3" aria-hidden="true" />
        MAINTENANCE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10.5px] font-semibold text-mc-text-secondary">
      {status}
    </span>
  );
}

function ComplianceChip({ label, date }: { label: string; date: string | null }) {
  const ev = evaluateExpiryAlertTier(date);
  if (ev.status === 'NONE') {
    return (
      <span className="rounded-ctrl border border-mc-border bg-mc-secondary/50 px-1.5 py-0.5 font-mono text-[10px] text-mc-text-secondary">
        {label}: —
      </span>
    );
  }
  const tone =
    ev.status === 'EXPIRED' || ev.status === 'EXPIRING_7D'
      ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
      : ev.status === 'EXPIRING_30D' || ev.status === 'EXPIRING_60D'
        ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
        : 'border-status-success-border bg-status-success-bg text-status-success';

  const suffix =
    ev.status === 'EXPIRED'
      ? 'EXP'
      : ev.daysRemaining !== null && ev.daysRemaining <= 60
        ? `H-${ev.daysRemaining}`
        : 'OK';

  return (
    <span
      title={`${label}: ${date?.slice(0, 10)}`}
      className={`rounded-ctrl border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${tone}`}
    >
      {label}: {suffix}
    </span>
  );
}

export default function FleetPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const { toast, confirm } = useFeedback();
  const { isOnline, readCache, writeCache, enqueueMutation } = useOfflineSync();
  const router = useRouter();

  const canRead = hasPermission(PERMISSIONS.FLEET_READ);
  const canSubmitPrestart = hasPermission(PERMISSIONS.FLEET_PRESTART);
  const canReportDefect = hasPermission(PERMISSIONS.FLEET_DEFECT);
  const canManageFleet = hasPermission(PERMISSIONS.FLEET_MANAGE);
  const canRestore = hasPermission(PERMISSIONS.TICKET_APPROVE);

  const [tab, setTab] = useState<FleetTab>('units');
  const [liveConnected, setLiveConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [overview, setOverview] = useState<FleetOverviewDto | null>(null);
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [templates, setTemplates] = useState<PrestartTemplateDto[]>([]);
  const [prestarts, setPrestarts] = useState<PrestartInspectionDto[]>([]);
  const [defects, setDefects] = useState<VehicleDefectReportDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);

  // P2H Form state
  const [p2hVehicleId, setP2hVehicleId] = useState('');
  const [p2hTemplateId, setP2hTemplateId] = useState('');
  const [p2hDriverId, setP2hDriverId] = useState('');
  const [p2hOdometer, setP2hOdometer] = useState('');
  const [p2hHourMeter, setP2hHourMeter] = useState('');
  const [p2hShift, setP2hShift] = useState('DAY_SHIFT');
  const [p2hNotes, setP2hNotes] = useState('');
  const [p2hPhoto, setP2hPhoto] = useState<File | null>(null);
  const [p2hAnswers, setP2hAnswers] = useState<
    Record<string, { result: PrestartCheckResult; note: string }>
  >({});

  // Create Vehicle Modal
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [vHull, setVHull] = useState('');
  const [vPlate, setVPlate] = useState('');
  const [vType, setVType] = useState('LIGHT_VEHICLE');
  const [vBrand, setVBrand] = useState('');
  const [vModel, setVModel] = useState('');
  const [vYear, setVYear] = useState('2024');
  const [vOdo, setVOdo] = useState('0');
  const [vStnk, setVStnk] = useState('');
  const [vKir, setVKir] = useState('');
  const [vIns, setVIns] = useState('');
  const [vComm, setVComm] = useState('');
  const [vSiteId, setVSiteId] = useState('');
  const [vDeptId, setVDeptId] = useState('');

  // Create Manual Defect Modal
  const [showDefectModal, setShowDefectModal] = useState(false);
  const [dVehicleId, setDVehicleId] = useState('');
  const [dSeverity, setDSeverity] = useState<PrestartItemSeverity>(
    PrestartItemSeverity.MAJOR,
  );
  const [dTitle, setDTitle] = useState('');
  const [dDesc, setDDesc] = useState('');

  // Create Template Modal
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [tplCode, setTplCode] = useState('');
  const [tplName, setTplName] = useState('');
  const [tplType, setTplType] = useState('LIGHT_VEHICLE');
  const [tplItemsRaw, setTplItemsRaw] = useState(
    'SAFETY CRITICAL|Sistem Rem Utama & Parkir|CRITICAL_NO_GO\nSAFETY CRITICAL|Ban & Mur Roda|CRITICAL_NO_GO\nENGINE & FLUIDS|Level Oli & Air Radiator|MAJOR\nCABIN|Kebersihan Kabin & AC|MINOR',
  );

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/public');
    }
  }, [isLoading, user, canRead, router]);

  const loadAll = useCallback(async () => {
    try {
      const [ov, vehs, tpls, prs, defs, s, d, emps] = await Promise.all([
        apiFetch<FleetOverviewDto>('/fleet/overview'),
        apiFetch<VehicleDto[]>('/fleet/vehicles'),
        apiFetch<PrestartTemplateDto[]>('/fleet/templates'),
        apiFetch<PrestartInspectionDto[]>('/fleet/prestarts?limit=40'),
        apiFetch<VehicleDefectReportDto[]>('/fleet/defects'),
        apiFetch<SiteDto[]>('/org/sites').catch(() => [] as SiteDto[]),
        apiFetch<DepartmentDto[]>('/org/departments').catch(() => [] as DepartmentDto[]),
        apiFetch<EmployeeDto[]>('/employees').catch(() => [] as EmployeeDto[]),
      ]);
      setOverview(ov);
      setVehicles(vehs);
      setTemplates(tpls);
      setPrestarts(prs);
      setDefects(defs);
      setSites(s);
      setDepartments(d);
      setEmployees(emps);

      void Promise.all([
        writeCache('fleet:overview', ov),
        writeCache('fleet:vehicles', vehs),
        writeCache('fleet:templates', tpls),
        writeCache('fleet:prestarts', prs),
        writeCache('fleet:defects', defs),
      ]);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        const [cov, cvehs, ctpls, cprs, cdefs] = await Promise.all([
          readCache<FleetOverviewDto>('fleet:overview'),
          readCache<VehicleDto[]>('fleet:vehicles'),
          readCache<PrestartTemplateDto[]>('fleet:templates'),
          readCache<PrestartInspectionDto[]>('fleet:prestarts'),
          readCache<VehicleDefectReportDto[]>('fleet:defects'),
        ]);
        if (cov) setOverview(cov);
        if (cvehs) setVehicles(cvehs);
        if (ctpls) setTemplates(ctpls);
        if (cprs) setPrestarts(cprs);
        if (cdefs) setDefects(cdefs);
      }
    } finally {
      setLoading(false);
    }
  }, [readCache, writeCache]);

  useEffect(() => {
    if (!user || !canRead) return;
    void loadAll();

    const onSynced = () => void loadAll();
    window.addEventListener(SYNC_COMPLETED_EVENT, onSynced);

    const socket = createRealtimeSocket();
    if (!socket) {
      return () => window.removeEventListener(SYNC_COMPLETED_EVENT, onSynced);
    }
    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on(SOCKET_EVENTS.FLEET_UPDATED, () => void loadAll());
    socket.on(SOCKET_EVENTS.TICKET_APPROVED, () => void loadAll());

    return () => {
      window.removeEventListener(SYNC_COMPLETED_EVENT, onSynced);
      socket.disconnect();
    };
  }, [user, canRead, loadAll]);

  // Initialize default P2H template & driver selection
  useEffect(() => {
    if (!p2hTemplateId && templates.length > 0) {
      setP2hTemplateId(templates[0].id);
    }
    if (!p2hDriverId && user?.employee?.id) {
      setP2hDriverId(user.employee.id);
    }
  }, [templates, p2hTemplateId, p2hDriverId, user?.employee?.id]);

  const activeTemplate = useMemo(
    () => templates.find((tpl) => tpl.id === p2hTemplateId) ?? templates[0] ?? null,
    [templates, p2hTemplateId],
  );

  // Reset checklist answers to PASS when template changes
  useEffect(() => {
    if (!activeTemplate) return;
    const next: Record<string, { result: PrestartCheckResult; note: string }> = {};
    for (const item of activeTemplate.items) {
      next[item.id] = { result: PrestartCheckResult.PASS, note: '' };
    }
    setP2hAnswers(next);
  }, [activeTemplate]);

  // Live Safety Interlock preview while driver fills P2H
  const interlockPreview = useMemo(() => {
    if (!activeTemplate) return null;
    return evaluatePrestartSafetyInterlock(
      activeTemplate.items.map((item) => ({
        label: item.label,
        severity: item.severity,
        result: p2hAnswers[item.id]?.result ?? PrestartCheckResult.PASS,
      })),
    );
  }, [activeTemplate, p2hAnswers]);

  const startP2hForVehicle = (v: VehicleDto) => {
    setP2hVehicleId(v.id);
    setP2hOdometer(String(v.odometerKm || 0));
    setP2hHourMeter(String(v.hourMeter || 0));
    const matchedTpl =
      templates.find((tpl) => tpl.vehicleType === v.vehicleType) ?? templates[0];
    if (matchedTpl) setP2hTemplateId(matchedTpl.id);
    setTab('prestart');
  };

  const handleCreateVehicle = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch('/fleet/vehicles', {
        method: 'POST',
        body: JSON.stringify({
          hullNumber: vHull,
          plateNumber: vPlate || undefined,
          vehicleType: vType,
          brand: vBrand || undefined,
          model: vModel || undefined,
          year: vYear ? Number(vYear) : undefined,
          odometerKm: Number(vOdo) || 0,
          stnkExpiresAt: vStnk || undefined,
          kirExpiresAt: vKir || undefined,
          insuranceExpiresAt: vIns || undefined,
          commissioningExpiresAt: vComm || undefined,
          siteId: vSiteId || undefined,
          departmentId: vDeptId || undefined,
        }),
      });
      setShowVehicleModal(false);
      setVHull('');
      setVPlate('');
      setVBrand('');
      setVModel('');
      toast({ tone: 'success', title: t('Sarana Berhasil Ditambahkan', 'Vehicle Added') });
      await loadAll();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menambah Sarana', 'Failed to Add Vehicle'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitP2h = async (e: FormEvent) => {
    e.preventDefault();
    if (!p2hVehicleId || !activeTemplate) {
      toast({
        tone: 'warning',
        title: t('Pilih Unit Sarana Terlebih Dahulu', 'Select a Vehicle First'),
      });
      return;
    }

    if (interlockPreview?.shouldGroundVehicle) {
      const ok = await confirm({
        tone: 'danger',
        title: t(
          'SAFETY INTERLOCK — Unit Akan Di-GROUNDED!',
          'SAFETY INTERLOCK — Vehicle Will Be GROUNDED!',
        ),
        description: t(
          'Anda menandai item CRITICAL_NO_GO sebagai FAIL. Unit akan otomatis dikunci (GROUNDED_DO_NOT_OPERATE) dan Work Order CRITICAL akan dibuat otomatis.',
          'You marked CRITICAL_NO_GO item(s) as FAIL. The vehicle will be automatically GROUNDED_DO_NOT_OPERATE and a CRITICAL Work Order will be created.',
        ),
        details: interlockPreview.failedCriticalLabels,
        confirmLabel: t('Ya, Submit P2H & Ground Unit', 'Yes, Submit & Ground Unit'),
      });
      if (!ok) return;
    }

    setBusy(true);
    try {
      let gpsLat: number | undefined;
      let gpsLng: number | undefined;
      if (typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 }),
          );
          gpsLat = pos.coords.latitude;
          gpsLng = pos.coords.longitude;
        } catch {
          // GPS optional
        }
      }

      const payload = {
        vehicleId: p2hVehicleId,
        templateId: activeTemplate.id,
        driverEmployeeId: p2hDriverId || undefined,
        odometerKm: p2hOdometer ? Number(p2hOdometer) : undefined,
        hourMeter: p2hHourMeter ? Number(p2hHourMeter) : undefined,
        shiftLabel: p2hShift,
        notes: p2hNotes.trim() || undefined,
        gpsLat,
        gpsLng,
        inspectedAt: new Date().toISOString(),
        answers: activeTemplate.items.map((item) => ({
          itemId: item.id,
          itemLabel: item.label,
          section: item.section,
          severity: item.severity,
          result: p2hAnswers[item.id]?.result ?? PrestartCheckResult.PASS,
          note: p2hAnswers[item.id]?.note?.trim() || undefined,
        })),
      };

      const targetVeh = vehicles.find((v) => v.id === p2hVehicleId);
      const hullLabel = targetVeh?.hullNumber || 'Unit';

      if (!isOnline) {
        await enqueueMutation({
          kind: 'PRESTART_SUBMIT',
          label: `P2H ${hullLabel} (${p2hShift})`,
          method: 'POST',
          path: '/fleet/prestarts',
          payload,
          entityType: 'PRESTART',
          entityId: p2hVehicleId,
        });
        setP2hNotes('');
        setP2hPhoto(null);
        return;
      }

      try {
        const created = await apiFetch<PrestartInspectionDto>('/fleet/prestarts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });

        // Optional P2H evidence photo upload linked to this inspection
        if (p2hPhoto && created?.id) {
          const fd = new FormData();
          fd.append('file', p2hPhoto, p2hPhoto.name);
          fd.append('entityType', MediaEntityType.PRESTART);
          fd.append('entityId', created.id);
          fd.append('category', MediaCategory.BEFORE);
          fd.append('caption', `P2H ${created.code} (${hullLabel})`);
          if (gpsLat !== undefined) fd.append('gpsLat', String(gpsLat));
          if (gpsLng !== undefined) fd.append('gpsLng', String(gpsLng));
          await apiFetch('/media/upload', { method: 'POST', body: fd }).catch(
            () => undefined,
          );
        }

        void triggerHaptic(
          created.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO ? 'error' : 'success',
        );
        toast({
          tone:
            created.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO
              ? 'danger'
              : 'success',
          title:
            created.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO
              ? t(
                  `UNIT ${hullLabel} GROUNDED — DO NOT OPERATE`,
                  `UNIT ${hullLabel} GROUNDED — DO NOT OPERATE`,
                )
              : t(`P2H ${created.code} Berhasil Disimpan`, `P2H ${created.code} Saved`),
          description:
            created.defects && created.defects.length > 0
              ? t(
                  `Auto-WO ${created.defects[0].ticket?.code || ''} telah dibuat untuk perbaikan.`,
                  `Auto-WO ${created.defects[0].ticket?.code || ''} created automatically.`,
                )
              : t('Sarana dinyatakan layak operasi.', 'Vehicle cleared for operations.'),
        });
        setP2hNotes('');
        setP2hPhoto(null);
        await loadAll();
      } catch (err) {
        if (isNetworkOrOfflineError(err)) {
          await enqueueMutation({
            kind: 'PRESTART_SUBMIT',
            label: `P2H ${hullLabel} (${p2hShift})`,
            method: 'POST',
            path: '/fleet/prestarts',
            payload,
            entityType: 'PRESTART',
            entityId: p2hVehicleId,
          });
          setP2hNotes('');
          setP2hPhoto(null);
        } else {
          throw err;
        }
      }
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menyimpan P2H', 'Failed to Submit P2H'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreVehicle = async (v: VehicleDto) => {
    const ok = await confirm({
      tone: 'warning',
      title: t(`Lepas Status GROUNDED ${v.hullNumber}?`, `Restore ${v.hullNumber} to READY?`),
      description: t(
        'Pastikan seluruh temuan CRITICAL_NO_GO / Work Order perbaikan telah selesai dan unit aman dioperasikan.',
        'Ensure all CRITICAL_NO_GO defects / linked Work Orders are completed before returning this unit to service.',
      ),
      confirmLabel: t('Ya, Kembalikan READY', 'Yes, Restore READY'),
    });
    if (!ok) return;
    setBusy(true);
    try {
      await apiFetch(`/fleet/vehicles/${v.id}/restore`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Verified safe by supervisor' }),
      });
      toast({
        tone: 'success',
        title: t(`Unit ${v.hullNumber} Kembali READY`, `Unit ${v.hullNumber} Restored`),
      });
      await loadAll();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Tidak Dapat Melepas Grounded', 'Restore Blocked'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateManualDefect = async (e: FormEvent) => {
    e.preventDefault();
    if (!dVehicleId) return;
    setBusy(true);
    try {
      await apiFetch('/fleet/defects', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: dVehicleId,
          severity: dSeverity,
          title: dTitle,
          description: dDesc,
          autoCreateWorkOrder: true,
        }),
      });
      setShowDefectModal(false);
      setDTitle('');
      setDDesc('');
      toast({
        tone: 'success',
        title: t('Defect Dilaporkan & Auto-WO Dibuat', 'Defect Reported & Auto-WO Created'),
      });
      await loadAll();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Melaporkan Defect', 'Failed to Report Defect'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    const lines = tplItemsRaw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const items = lines.map((line, idx) => {
      const [sec, label, sevRaw] = line.split('|').map((x) => x.trim());
      const severity =
        sevRaw === 'CRITICAL_NO_GO'
          ? PrestartItemSeverity.CRITICAL_NO_GO
          : sevRaw === 'MINOR'
            ? PrestartItemSeverity.MINOR
            : PrestartItemSeverity.MAJOR;
      return {
        section: sec || 'SAFETY',
        orderIndex: idx + 1,
        label: label || line,
        severity,
        requiresPhotoOnFail: severity === PrestartItemSeverity.CRITICAL_NO_GO,
      };
    });

    setBusy(true);
    try {
      await apiFetch('/fleet/templates', {
        method: 'POST',
        body: JSON.stringify({
          code: tplCode,
          name: tplName,
          vehicleType: tplType,
          items,
        }),
      });
      setShowTemplateModal(false);
      setTplCode('');
      setTplName('');
      toast({ tone: 'success', title: t('Template P2H Dibuat', 'P2H Template Created') });
      await loadAll();
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Membuat Template', 'Failed to Create Template'),
        description: err instanceof Error ? err.message : 'Error',
      });
    } finally {
      setBusy(false);
    }
  };

  if (isLoading || !user || !canRead) return null;

  return (
    <AppShell
      liveConnected={liveConnected}
      breadcrumb="Fleet & P2H Prestart"
      actions={[
        {
          id: 'fleet-p2h',
          label: t('Isi P2H Sekarang', 'Start P2H Check'),
          shortLabel: 'Isi P2H',
          icon: ClipboardCheck,
          variant: 'primary',
          hidden: !canSubmitPrestart,
          primaryMobile: true,
          onClick: () => setTab('prestart'),
        },
        {
          id: 'fleet-defect',
          label: t('Lapor Defect', 'Report Defect'),
          shortLabel: 'Defect',
          icon: AlertTriangle,
          variant: 'secondary',
          hidden: !canReportDefect,
          primaryMobile: true,
          onClick: () => setTab('defects'),
        },
        {
          id: 'fleet-add',
          label: t('Tambah Sarana', 'Add Vehicle'),
          icon: Plus,
          variant: 'secondary',
          hidden: !canManageFleet,
          onClick: () => setShowVehicleModal(true),
        },
        {
          id: 'fleet-import',
          label: t('Batch Import CSV', 'Batch Import CSV'),
          icon: Upload,
          variant: 'secondary',
          hidden: !canManageFleet,
          onClick: () => setShowImportModal(true),
        },
      ]}
    >
      <div
        className={`mb-5 flex flex-col justify-between gap-3 ${
          isMobileLayout ? '' : 'sm:flex-row sm:items-end'
        }`}
      >
        <div className="min-w-0">
          <h1
            className={`font-bold leading-tight tracking-tight text-mc-text ${
              isMobileLayout ? 'text-xl' : 'text-[28px]'
            }`}
          >
            Fleet / Sarana &amp; P2H Prestart Control
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary sm:text-sm">
            {t(
              'Inspeksi P2H harian dengan cek SIMPER/KIMPER, Safety Interlock (GROUNDED_DO_NOT_OPERATE), Auto-WO Defect Report & kepatuhan STNK/KIR/Commissioning.',
              'Daily P2H prestart checks with SIMPER/KIMPER validation, Safety Interlock grounding, Auto-WO defects, and compliance tracking.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" size="sm" onClick={() => setTab('prestart')}>
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>{t('Isi P2H Sekarang', 'Start P2H Check')}</span>
          </Button>
          {canManageFleet && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowImportModal(true)}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{t('Batch Import CSV', 'Batch Import CSV')}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowVehicleModal(true)}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t('Tambah Sarana', 'Add Vehicle')}</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Claymorphic KPI Strip */}
      <section className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Total Sarana"
          value={overview?.totalVehicles ?? vehicles.length}
          sublabel={`${overview?.todayPrestartsCount ?? 0} P2H hari ini`}
          icon={Truck}
          tone="info"
        />
        <StatCard
          label="Ready to Operate"
          value={overview?.readyCount ?? 0}
          sublabel={`${overview?.standbyCount ?? 0} standby · ${overview?.inMaintenanceCount ?? 0} mnt`}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Grounded (NO-GO)"
          value={overview?.groundedCount ?? 0}
          sublabel="Safety Interlock aktif"
          icon={AlertOctagon}
          tone={overview && overview.groundedCount > 0 ? 'critical' : 'neutral'}
        />
        <StatCard
          label="Open Defects / Docs"
          value={overview?.openDefectsCount ?? 0}
          sublabel={`${(overview?.complianceExpiredCount ?? 0) + (overview?.complianceExpiringCount ?? 0)} unit alert STNK/KIR`}
          icon={FileWarning}
          tone={
            overview &&
            (overview.openDefectsCount > 0 || overview.complianceExpiredCount > 0)
              ? 'warning'
              : 'neutral'
          }
        />
      </section>

      {/* Navigation Tabs */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'units', label: `Fleet Units (${vehicles.length})` },
            { key: 'prestart', label: `Prestart P2H (${prestarts.length})` },
            { key: 'defects', label: `Defect & Auto-WO (${defects.length})` },
            { key: 'templates', label: `P2H Templates (${templates.length})` },
          ] as Array<{ key: FleetTab; label: string }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-ctrl px-3 py-1.5 text-xs font-semibold transition ${
              tab === item.key
                ? 'tactile-btn-primary'
                : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <Panel className="p-8 text-center text-sm text-mc-text-secondary">
          {t('Memuat data sarana & inspeksi P2H…', 'Loading fleet & P2H inspections…')}
        </Panel>
      ) : null}

      {/* TAB 1: FLEET UNITS */}
      {!loading && tab === 'units' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {vehicles.length === 0 ? (
            <Panel className="col-span-full p-8 text-center text-xs text-mc-text-secondary">
              {t(
                'Belum ada unit sarana terdaftar. Klik "Tambah Sarana" untuk mendaftarkan Light Vehicle / Bus / Truck.',
                'No vehicles registered yet. Click "Add Vehicle" to register fleet units.',
              )}
            </Panel>
          ) : (
            vehicles.map((v) => (
              <ClayCard key={v.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-base font-bold text-mc-accent">
                        {v.hullNumber}
                      </div>
                      <div className="text-xs font-semibold text-mc-text">
                        {[v.brand, v.model, v.year].filter(Boolean).join(' ') ||
                          v.vehicleType}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-mc-text-secondary">
                        {v.plateNumber || 'No Plate'} · {v.vehicleType}
                      </div>
                    </div>
                    <VehicleStatusBadge status={v.status} />
                  </div>

                  {v.status === VehicleStatus.GROUNDED_DO_NOT_OPERATE &&
                    v.groundingReason && (
                      <div className="mt-3 rounded-ctrl border border-status-critical-border bg-status-critical-bg p-2.5 text-[11px] font-medium text-status-critical">
                        {v.groundingReason}
                      </div>
                    )}

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/40 p-2 text-[11px]">
                    <div>
                      <span className="text-mc-text-secondary">KM:</span>{' '}
                      <strong className="font-mono tabular-nums text-mc-text">
                        {v.odometerKm.toLocaleString('id-ID')}
                      </strong>
                    </div>
                    <div>
                      <span className="text-mc-text-secondary">HM:</span>{' '}
                      <strong className="font-mono tabular-nums text-mc-text">
                        {v.hourMeter.toFixed(1)}
                      </strong>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <ComplianceChip label="STNK" date={v.stnkExpiresAt} />
                    <ComplianceChip label="KIR" date={v.kirExpiresAt} />
                    <ComplianceChip label="INS" date={v.insuranceExpiresAt} />
                    <ComplianceChip label="COMM" date={v.commissioningExpiresAt} />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-mc-border pt-3">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => startP2hForVehicle(v)}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    <span>{t('Isi P2H', 'Start P2H')}</span>
                  </Button>
                  {canRestore &&
                    v.status === VehicleStatus.GROUNDED_DO_NOT_OPERATE && (
                      <Button
                        variant="success"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleRestoreVehicle(v)}
                      >
                        <span>{t('Lepas Grounded', 'Restore READY')}</span>
                      </Button>
                    )}
                </div>
              </ClayCard>
            ))
          )}
        </div>
      )}

      {/* TAB 2: PRESTART CHECK (P2H) FORM + HISTORY */}
      {!loading && tab === 'prestart' && (
        <div className="grid gap-6 lg:grid-cols-5">
          {/* Interactive P2H Form */}
          <Panel className="p-5 lg:col-span-3">
            <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-mc-text">
              <ClipboardCheck className="h-4 w-4 text-mc-accent" />
              <span>{t('Formulir Inspeksi Harian (P2H)', 'Daily Prestart Inspection (P2H)')}</span>
            </h2>

            <form onSubmit={handleSubmitP2h} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="p2h-veh">{t('Unit Sarana*', 'Vehicle Unit*')}</FieldLabel>
                  <SelectInput
                    id="p2h-veh"
                    required
                    value={p2hVehicleId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setP2hVehicleId(id);
                      const found = vehicles.find((v) => v.id === id);
                      if (found) {
                        setP2hOdometer(String(found.odometerKm || 0));
                        setP2hHourMeter(String(found.hourMeter || 0));
                      }
                    }}
                  >
                    <option value="">{t('-- Pilih Sarana --', '-- Select Vehicle --')}</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.hullNumber} {v.plateNumber ? `(${v.plateNumber})` : ''} — {v.status}
                      </option>
                    ))}
                  </SelectInput>
                </div>

                <div>
                  <FieldLabel htmlFor="p2h-tpl">{t('Template P2H', 'Checklist Template')}</FieldLabel>
                  <SelectInput
                    id="p2h-tpl"
                    value={activeTemplate?.id ?? ''}
                    onChange={(e) => setP2hTemplateId(e.target.value)}
                  >
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.code} — {tpl.name}
                      </option>
                    ))}
                  </SelectInput>
                </div>

                <div>
                  <FieldLabel htmlFor="p2h-drv">{t('Driver / Operator', 'Driver / Operator')}</FieldLabel>
                  <SelectInput
                    id="p2h-drv"
                    value={p2hDriverId}
                    onChange={(e) => setP2hDriverId(e.target.value)}
                  >
                    <option value="">{t('Otomatis (Akun Login)', 'Auto (Current User)')}</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employeeCode} — {emp.fullName}
                      </option>
                    ))}
                  </SelectInput>
                </div>

                <div>
                  <FieldLabel htmlFor="p2h-shift">Shift</FieldLabel>
                  <SelectInput
                    id="p2h-shift"
                    value={p2hShift}
                    onChange={(e) => setP2hShift(e.target.value)}
                  >
                    <option value="DAY_SHIFT">Day Shift (DS)</option>
                    <option value="NIGHT_SHIFT">Night Shift (NS)</option>
                    <option value="LONG_SHIFT">Long Shift (LS)</option>
                  </SelectInput>
                </div>

                <div>
                  <FieldLabel htmlFor="p2h-odo">Odometer (KM)</FieldLabel>
                  <TextInput
                    id="p2h-odo"
                    type="number"
                    min={0}
                    value={p2hOdometer}
                    onChange={(e) => setP2hOdometer(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="p2h-hm">Hour Meter (HM)</FieldLabel>
                  <TextInput
                    id="p2h-hm"
                    type="number"
                    step="0.1"
                    min={0}
                    value={p2hHourMeter}
                    onChange={(e) => setP2hHourMeter(e.target.value)}
                    className="font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Live Safety Interlock Status Banner */}
              {interlockPreview && (
                <div
                  className={`rounded-card border p-3 text-xs font-semibold ${
                    interlockPreview.shouldGroundVehicle
                      ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                      : interlockPreview.shouldAutoCreateWo
                        ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                        : 'border-status-success-border bg-status-success-bg text-status-success'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {interlockPreview.shouldGroundVehicle ? (
                      <ShieldAlert className="h-4 w-4 shrink-0" />
                    ) : interlockPreview.shouldAutoCreateWo ? (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                    )}
                    <span>
                      {interlockPreview.shouldGroundVehicle
                        ? t(
                            `SAFETY INTERLOCK AKTIF: ${interlockPreview.criticalFailCount} item CRITICAL_NO_GO gagal — unit otomatis GROUNDED_DO_NOT_OPERATE + Auto-WO CRITICAL!`,
                            `SAFETY INTERLOCK TRIGGERED: ${interlockPreview.criticalFailCount} CRITICAL_NO_GO item(s) failed — vehicle will be GROUNDED + CRITICAL Auto-WO!`,
                          )
                        : interlockPreview.shouldAutoCreateWo
                          ? t(
                              `${interlockPreview.majorFailCount} temuan MAJOR — Auto-WO HIGH akan dibuat otomatis.`,
                              `${interlockPreview.majorFailCount} MAJOR defect(s) — HIGH Auto-WO will be created.`,
                            )
                          : t(
                              'Semua item keselamatan kritis PASS — Sarana layak operasi.',
                              'All critical safety items PASS — Vehicle cleared to operate.',
                            )}
                    </span>
                  </div>
                </div>
              )}

              {/* Checklist Items */}
              <div className="space-y-2">
                {activeTemplate?.items.map((item) => {
                  const ans = p2hAnswers[item.id] ?? {
                    result: PrestartCheckResult.PASS,
                    note: '',
                  };
                  const isCrit = item.severity === PrestartItemSeverity.CRITICAL_NO_GO;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-card border p-3 text-xs ${
                        ans.result === PrestartCheckResult.FAIL
                          ? isCrit
                            ? 'border-status-critical-border bg-status-critical-bg/50'
                            : 'border-status-warning-border bg-status-warning-bg/50'
                          : 'border-mc-border bg-mc-secondary/30'
                      }`}
                    >
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-mc-text-secondary">
                              {item.section}
                            </span>
                            <span
                              className={`rounded-ctrl border px-1.5 py-0.2 font-mono text-[9.5px] font-bold ${
                                isCrit
                                  ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                                  : item.severity === PrestartItemSeverity.MAJOR
                                    ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                                    : 'border-mc-border bg-mc-surface text-mc-text-secondary'
                              }`}
                            >
                              {item.severity}
                            </span>
                          </div>
                          <div className="mt-1 font-semibold text-mc-text">{item.label}</div>
                        </div>

                        <div
                          className={
                            isMobileLayout
                              ? 'grid w-full grid-cols-3 gap-2 pt-1'
                              : 'flex shrink-0 gap-1'
                          }
                        >
                          {(
                            [
                              PrestartCheckResult.PASS,
                              PrestartCheckResult.FAIL,
                              PrestartCheckResult.NA,
                            ] as const
                          ).map((val) => {
                            const active = ans.result === val;
                            return (
                              <button
                                key={val}
                                type="button"
                                onClick={() => {
                                  if (val === PrestartCheckResult.FAIL && isCrit) {
                                    void triggerHaptic('warning');
                                  } else {
                                    void triggerHaptic('light');
                                  }
                                  setP2hAnswers((prev) => ({
                                    ...prev,
                                    [item.id]: { ...ans, result: val },
                                  }));
                                }}
                                className={`rounded-ctrl border font-mono font-bold transition active:scale-[0.97] ${
                                  isMobileLayout
                                    ? 'min-h-[44px] px-2 text-xs'
                                    : 'min-w-[50px] px-2.5 py-1.5 text-[11px]'
                                } ${
                                  active
                                    ? val === PrestartCheckResult.FAIL
                                      ? 'border-status-critical-border bg-[var(--mc-critical)] text-white'
                                      : val === PrestartCheckResult.PASS
                                        ? 'border-status-success-border bg-[var(--mc-success)] text-white'
                                        : 'tactile-btn-primary'
                                    : 'border-mc-border bg-mc-surface text-mc-text-secondary hover:text-mc-text'
                                }`}
                              >
                                {val}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {ans.result === PrestartCheckResult.FAIL && (
                        <div className="mt-2">
                          <TextInput
                            value={ans.note}
                            onChange={(e) =>
                              setP2hAnswers((prev) => ({
                                ...prev,
                                [item.id]: { ...ans, note: e.target.value },
                              }))
                            }
                            placeholder={t(
                              'Jelaskan detail kerusakan / kondisi temuan…',
                              'Describe defect details…',
                            )}
                            className="text-xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Optional Evidence Photo & Notes */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="p2h-photo">
                    <span className="inline-flex items-center gap-1">
                      <Camera className="h-3.5 w-3.5 text-mc-accent" />
                      {t('Foto Bukti P2H / Defect (Opsional)', 'P2H / Defect Photo (Optional)')}
                    </span>
                  </FieldLabel>
                  <input
                    id="p2h-photo"
                    type="file"
                    accept="image/*,.heic,.heif,application/pdf"
                    onChange={(e) => setP2hPhoto(e.target.files?.[0] ?? null)}
                    className="w-full rounded-ctrl border border-mc-border bg-mc-surface px-2.5 py-1.5 text-xs text-mc-text"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="p2h-notes">
                    {t('Catatan Tambahan Driver', 'Driver Notes')}
                  </FieldLabel>
                  <TextInput
                    id="p2h-notes"
                    value={p2hNotes}
                    onChange={(e) => setP2hNotes(e.target.value)}
                    placeholder={t('Catatan kondisi unit / area kerja…', 'Additional notes…')}
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant={interlockPreview?.shouldGroundVehicle ? 'danger' : 'primary'}
                  disabled={busy || !p2hVehicleId}
                >
                  <ClipboardCheck className="h-4 w-4" />
                  <span>
                    {!isOnline
                      ? t('Simpan P2H ke Antrean Offline', 'Queue P2H Offline')
                      : interlockPreview?.shouldGroundVehicle
                        ? t('Submit P2H & GROUND Unit (NO-GO)', 'Submit P2H & GROUND Unit')
                        : t('Submit Inspeksi P2H', 'Submit P2H Inspection')}
                  </span>
                </Button>
              </div>
            </form>
          </Panel>

          {/* Recent P2H Inspection History */}
          <Panel className="p-5 lg:col-span-2">
            <h2 className="mb-3 text-base font-bold text-mc-text">
              {t('Riwayat P2H Terbaru', 'Recent P2H History')}
            </h2>
            <div className="space-y-2.5">
              {prestarts.length === 0 ? (
                <p className="text-xs text-mc-text-secondary">
                  {t('Belum ada riwayat inspeksi P2H.', 'No P2H records yet.')}
                </p>
              ) : (
                prestarts.map((pr) => (
                  <div
                    key={pr.id}
                    className="rounded-card border border-mc-border bg-mc-secondary/35 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-mc-accent">
                        {pr.code} · {pr.vehicle.hullNumber}
                      </span>
                      <span
                        className={`rounded-ctrl border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          pr.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO
                            ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                            : pr.overallStatus === PrestartOverallStatus.PASS_WITH_MINOR
                              ? 'border-status-warning-border bg-status-warning-bg text-status-warning'
                              : 'border-status-success-border bg-status-success-bg text-status-success'
                        }`}
                      >
                        {pr.overallStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-mc-text-secondary">
                      Driver: <strong className="text-mc-text">{pr.driverEmployee?.fullName || pr.submittedBy?.fullName || '—'}</strong> · SIMPER:{' '}
                      <span className="font-mono font-semibold">{pr.simperStatus}</span>
                    </div>
                    <div className="mt-1 font-mono text-[10.5px] text-mc-text-secondary tabular-nums">
                      {new Date(pr.inspectedAt).toLocaleString()} · Fail C:{pr.criticalFailCount}/M:{pr.majorFailCount}/m:{pr.minorFailCount}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Link
                        href={`/fleet/prestart/${pr.id}/print`}
                        className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-semibold text-mc-text"
                      >
                        <Printer className="h-3 w-3 text-mc-accent" />
                        <span>Print P2H A4</span>
                      </Link>
                      {pr.defects &&
                        pr.defects[0]?.ticket && (
                          <Link
                            href={`/tickets/${pr.defects[0].ticket.id}`}
                            className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-1 font-mono text-[10.5px] font-bold text-status-critical"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>WO {pr.defects[0].ticket.code}</span>
                          </Link>
                        )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Panel>
        </div>
      )}

      {/* TAB 3: DEFECT REPORTS & AUTO-WO */}
      {!loading && tab === 'defects' && (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5">
            <h2 className="text-base font-bold text-mc-text">
              Vehicle Defect Reports &amp; Auto-Generated Work Orders
            </h2>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowDefectModal(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('Lapor Defect Manual', 'Report Manual Defect')}</span>
            </Button>
          </div>
          {isMobileLayout ? (
            <div className="space-y-3 p-3.5">
              {defects.length === 0 ? (
                <div className="py-6 text-center text-xs text-mc-text-secondary">
                  {t('Tidak ada laporan defect sarana.', 'No vehicle defect reports found.')}
                </div>
              ) : (
                defects.map((d) => (
                  <ClayCard key={d.id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-mc-accent">
                          {d.code} · {d.vehicle.hullNumber}
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-mc-text">{d.title}</div>
                      </div>
                      <span
                        className={`shrink-0 rounded-ctrl border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          d.severity === PrestartItemSeverity.CRITICAL_NO_GO
                            ? 'border-status-critical-border bg-status-critical-bg text-status-critical'
                            : 'border-status-warning-border bg-status-warning-bg text-status-warning'
                        }`}
                      >
                        {d.severity}
                      </span>
                    </div>
                    {d.description && (
                      <p className="text-[11px] leading-relaxed text-mc-text-secondary">
                        {d.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mc-border pt-2">
                      <span className="font-mono text-[11px] font-semibold text-mc-text">
                        {d.status}
                      </span>
                      {d.ticket ? (
                        <Link
                          href={`/tickets/${d.ticket.id}`}
                          className="tactile-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-ctrl px-2.5 font-mono text-[11px] font-bold text-mc-accent"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>
                            {d.ticket.code} ({d.ticket.status})
                          </span>
                        </Link>
                      ) : (
                        <span className="text-[11px] text-mc-text-secondary">—</span>
                      )}
                    </div>
                  </ClayCard>
                ))
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                  <tr>
                    <th className="px-4 py-2.5">Code &amp; Unit</th>
                    <th className="px-4 py-2.5">Severity</th>
                    <th className="px-4 py-2.5">Defect Summary</th>
                    <th className="px-4 py-2.5">Linked Work Order</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-mc-border">
                  {defects.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-mc-text-secondary">
                        {t('Tidak ada laporan defect sarana.', 'No vehicle defect reports found.')}
                      </td>
                    </tr>
                  ) : (
                    defects.map((d) => (
                      <tr key={d.id} className="hover:bg-mc-secondary/30">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-mc-accent">{d.code}</div>
                          <div className="font-semibold text-mc-text">
                            {d.vehicle.hullNumber}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold">
                          <span
                            className={
                              d.severity === PrestartItemSeverity.CRITICAL_NO_GO
                                ? 'text-status-critical'
                                : 'text-status-warning'
                            }
                          >
                            {d.severity}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-mc-text">{d.title}</div>
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-mc-text-secondary">
                            {d.description}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {d.ticket ? (
                            <Link
                              href={`/tickets/${d.ticket.id}`}
                              className="inline-flex items-center gap-1 font-mono font-bold text-mc-accent hover:underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>
                                {d.ticket.code} ({d.ticket.status})
                              </span>
                            </Link>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-mc-text">
                          {d.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* TAB 4: P2H TEMPLATES */}
      {!loading && tab === 'templates' && (
        <div className="space-y-4">
          {canManageFleet && (
            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowTemplateModal(true)}
              >
                <Plus className="h-4 w-4" />
                <span>{t('Buat Template P2H Baru', 'New P2H Template')}</span>
              </Button>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {templates.map((tpl) => (
              <Panel key={tpl.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-mc-accent">
                      {tpl.code} · {tpl.vehicleType}
                    </div>
                    <h3 className="text-base font-bold text-mc-text">{tpl.name}</h3>
                  </div>
                  <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10.5px] font-bold">
                    {tpl.items.length} items
                  </span>
                </div>
                <ul className="mt-3 space-y-1.5 text-xs">
                  {tpl.items.map((it) => (
                    <li
                      key={it.id}
                      className="flex items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/30 px-2.5 py-1.5"
                    >
                      <span className="text-mc-text">{it.label}</span>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold ${
                          it.severity === PrestartItemSeverity.CRITICAL_NO_GO
                            ? 'text-status-critical'
                            : it.severity === PrestartItemSeverity.MAJOR
                              ? 'text-status-warning'
                              : 'text-mc-text-secondary'
                        }`}
                      >
                        {it.severity}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: ADD VEHICLE */}
      <GlassModal
        open={showVehicleModal}
        onClose={() => setShowVehicleModal(false)}
        title="Register Fleet Vehicle / Sarana"
        subtitle={t(
          'Daftarkan unit sarana beserta tanggal kedaluwarsa STNK, KIR, Asuransi & Commissioning.',
          'Register fleet unit with STNK, KIR, Insurance & Commissioning expiry dates.',
        )}
      >
        <form onSubmit={handleCreateVehicle} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="v-hull">Hull Number / No. Lambung*</FieldLabel>
              <TextInput
                id="v-hull"
                required
                value={vHull}
                onChange={(e) => setVHull(e.target.value)}
                placeholder="LV-014"
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-plate">No. Polisi / Plate</FieldLabel>
              <TextInput
                id="v-plate"
                value={vPlate}
                onChange={(e) => setVPlate(e.target.value)}
                placeholder="KT 8821 MC"
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-type">Tipe Sarana</FieldLabel>
              <SelectInput
                id="v-type"
                value={vType}
                onChange={(e) => setVType(e.target.value)}
              >
                <option value="LIGHT_VEHICLE">LIGHT_VEHICLE (LV 4WD)</option>
                <option value="MANHAUL_BUS">MANHAUL_BUS</option>
                <option value="FUEL_TRUCK">FUEL_TRUCK</option>
                <option value="WATER_TRUCK">WATER_TRUCK</option>
                <option value="CRANE_TRUCK">CRANE_TRUCK</option>
                <option value="AMBULANCE">AMBULANCE</option>
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="v-odo">Odometer Awal (KM)</FieldLabel>
              <TextInput
                id="v-odo"
                type="number"
                min={0}
                value={vOdo}
                onChange={(e) => setVOdo(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-brand">Brand</FieldLabel>
              <TextInput
                id="v-brand"
                value={vBrand}
                onChange={(e) => setVBrand(e.target.value)}
                placeholder="Toyota / Mitsubishi"
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-model">Model / Tahun</FieldLabel>
              <div className="flex gap-2">
                <TextInput
                  id="v-model"
                  value={vModel}
                  onChange={(e) => setVModel(e.target.value)}
                  placeholder="Hilux 4x4"
                />
                <TextInput
                  type="number"
                  value={vYear}
                  onChange={(e) => setVYear(e.target.value)}
                  className="w-20"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="v-stnk">STNK Expires</FieldLabel>
              <TextInput
                id="v-stnk"
                type="date"
                value={vStnk}
                onChange={(e) => setVStnk(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-kir">KIR Expires</FieldLabel>
              <TextInput
                id="v-kir"
                type="date"
                value={vKir}
                onChange={(e) => setVKir(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-ins">Asuransi Expires</FieldLabel>
              <TextInput
                id="v-ins"
                type="date"
                value={vIns}
                onChange={(e) => setVIns(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-comm">Commissioning Expires</FieldLabel>
              <TextInput
                id="v-comm"
                type="date"
                value={vComm}
                onChange={(e) => setVComm(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel htmlFor="v-site">Site</FieldLabel>
              <SelectInput
                id="v-site"
                value={vSiteId}
                onChange={(e) => setVSiteId(e.target.value)}
              >
                <option value="">—</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="v-dept">Department</FieldLabel>
              <SelectInput
                id="v-dept"
                value={vDeptId}
                onChange={(e) => setVDeptId(e.target.value)}
              >
                <option value="">—</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-mc-border pt-3">
            <Button variant="secondary" size="sm" onClick={() => setShowVehicleModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Save Vehicle
            </Button>
          </div>
        </form>
      </GlassModal>

      {/* MODAL: MANUAL DEFECT REPORT */}
      <GlassModal
        open={showDefectModal}
        onClose={() => setShowDefectModal(false)}
        title="Report Vehicle Defect (Auto-WO)"
        subtitle={t(
          'Laporan defect otomatis membuat Work Order dan mengaktifkan Safety Interlock jika CRITICAL_NO_GO.',
          'Creates a linked Work Order automatically and grounds the vehicle if CRITICAL_NO_GO.',
        )}
      >
        <form onSubmit={handleCreateManualDefect} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="d-veh">Unit Sarana*</FieldLabel>
              <SelectInput
                id="d-veh"
                required
                value={dVehicleId}
                onChange={(e) => setDVehicleId(e.target.value)}
              >
                <option value="">-- Pilih Sarana --</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.hullNumber} ({v.status})
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="d-sev">Severity*</FieldLabel>
              <SelectInput
                id="d-sev"
                value={dSeverity}
                onChange={(e) => setDSeverity(e.target.value as PrestartItemSeverity)}
              >
                <option value={PrestartItemSeverity.CRITICAL_NO_GO}>
                  CRITICAL_NO_GO (Ground Unit)
                </option>
                <option value={PrestartItemSeverity.MAJOR}>MAJOR (High Priority WO)</option>
                <option value={PrestartItemSeverity.MINOR}>MINOR</option>
              </SelectInput>
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="d-title">Judul Defect*</FieldLabel>
            <TextInput
              id="d-title"
              required
              minLength={3}
              value={dTitle}
              onChange={(e) => setDTitle(e.target.value)}
              placeholder="Contoh: Master rem bocor minyak rem"
            />
          </div>
          <div>
            <FieldLabel htmlFor="d-desc">Deskripsi Kerusakan*</FieldLabel>
            <TextAreaInput
              id="d-desc"
              required
              minLength={5}
              rows={3}
              value={dDesc}
              onChange={(e) => setDDesc(e.target.value)}
              placeholder="Jelaskan gejala, lokasi unit, dan risiko keselamatan…"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-mc-border pt-3">
            <Button variant="secondary" size="sm" onClick={() => setShowDefectModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Submit &amp; Create Auto-WO
            </Button>
          </div>
        </form>
      </GlassModal>

      {/* MODAL: CREATE P2H TEMPLATE */}
      <GlassModal
        open={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        title="Create P2H Checklist Template"
        subtitle="Format 1 baris per item: SECTION | Label Pemeriksaan | CRITICAL_NO_GO / MAJOR / MINOR"
      >
        <form onSubmit={handleCreateTemplate} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="tpl-code">Kode*</FieldLabel>
              <TextInput
                id="tpl-code"
                required
                value={tplCode}
                onChange={(e) => setTplCode(e.target.value)}
                placeholder="P2H-BUS-01"
              />
            </div>
            <div>
              <FieldLabel htmlFor="tpl-name">Nama Template*</FieldLabel>
              <TextInput
                id="tpl-name"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="P2H Manhaul Bus"
              />
            </div>
            <div>
              <FieldLabel htmlFor="tpl-type">Vehicle Type</FieldLabel>
              <TextInput
                id="tpl-type"
                value={tplType}
                onChange={(e) => setTplType(e.target.value)}
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="tpl-items">Daftar Item Checklist*</FieldLabel>
            <TextAreaInput
              id="tpl-items"
              required
              rows={6}
              value={tplItemsRaw}
              onChange={(e) => setTplItemsRaw(e.target.value)}
              className="font-mono text-[11px]"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-mc-border pt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowTemplateModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              Save Template
            </Button>
          </div>
        </form>
      </GlassModal>
      <BatchImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        target={BatchImportTarget.VEHICLES}
        onImported={loadAll}
      />
    </AppShell>
  );
}
