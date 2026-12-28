'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cpu,
  FileWarning,
  MapPin,
  Package,
  PackageSearch,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  ALLOWED_TICKET_TRANSITIONS,
  EmployeeDto,
  MaterialCatalogDto,
  MaterialRequestStatus,
  PERMISSIONS,
  SOCKET_EVENTS,
  TicketDto,
  TicketLookupsDto,
  TicketStatus,
  UserSummary,
} from '@minecolabs/shared';
import { TicketMediaSection } from '@/components/media/TicketMediaSection';
import { AppShell } from '@/components/navigation/AppShell';
import {
  EquipmentStatusBadge,
  MaterialStatusBadge,
  PriorityBadge,
  RoleBadge,
  StatusBadge,
  WorkTypeBadge,
} from '@/components/operational/StatusBadges';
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

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { confirm, toast } = useFeedback();
  const { t } = useI18n();
  const { isOnline, readCache, writeCache, enqueueMutation } = useOfflineSync();

  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [materialCatalog, setMaterialCatalog] = useState<MaterialCatalogDto[]>([]);
  const [liveConnected, setLiveConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hold / Reject modal state
  const [transitionModal, setTransitionModal] = useState<
    TicketStatus.WAITING_PART | TicketStatus.WAITING_PERMIT | TicketStatus.REWORK_REQUIRED | null
  >(null);
  const [transitionReason, setTransitionReason] = useState('');
  const [permitReference, setPermitReference] = useState('');
  const [expectedResumeAt, setExpectedResumeAt] = useState('');

  // Material form state
  const [matCatalogId, setMatCatalogId] = useState('');
  const [matPartNumber, setMatPartNumber] = useState('');
  const [matName, setMatName] = useState('');
  const [matUnit, setMatUnit] = useState('pcs');
  const [matQtyReq, setMatQtyReq] = useState('1');
  const [matQtyUsed, setMatQtyUsed] = useState('0');
  const [matMrNumber, setMatMrNumber] = useState('');
  const [matStatus, setMatStatus] = useState<MaterialRequestStatus>(
    MaterialRequestStatus.REQUESTED,
  );

  // Manpower form state
  const [mpEmployeeId, setMpEmployeeId] = useState('');
  const [mpRoleInJob, setMpRoleInJob] = useState('TECHNICIAN');
  const [mpHours, setMpHours] = useState('2');
  const [mpNotes, setMpNotes] = useState('');

  // Work Done form state
  const [wdDesc, setWdDesc] = useState('');
  const [wdRootCause, setWdRootCause] = useState('');
  const [wdAction, setWdAction] = useState('');
  const [wdTest, setWdTest] = useState('');

  // Comment state
  const [commentBody, setCommentBody] = useState('');

  const canAssign = hasPermission(PERMISSIONS.TICKET_ASSIGN);
  const canApprove = hasPermission(PERMISSIONS.TICKET_APPROVE);
  const canClose = hasPermission(PERMISSIONS.TICKET_CLOSE);
  const canUpdate = hasPermission(PERMISSIONS.TICKET_UPDATE);
  const canComment = hasPermission(PERMISSIONS.TICKET_COMMENT);

  const loadData = useCallback(async () => {
    if (!params.id) return;
    try {
      const [t, lookups] = await Promise.all([
        apiFetch<TicketDto>(`/tickets/${params.id}`),
        apiFetch<TicketLookupsDto>('/tickets/lookups').catch(() => null),
      ]);
      setTicket(t);
      if (lookups) {
        setUsers(
          lookups.assignees.map((a) => ({
            id: a.id,
            email: '',
            fullName: a.fullName,
            role: a.role,
            employee: a.employeeCode
              ? { id: '', employeeCode: a.employeeCode }
              : null,
          })),
        );
        setEmployees(
          lookups.employees.map((e) => ({
            id: e.id,
            employeeCode: e.employeeCode,
            fullName: e.fullName,
            position: e.positionTitle ? { id: '', code: '', title: e.positionTitle, gradeLevel: 0, defaultRoleCode: t.reporter.role } : null,
            department: e.departmentName ? { id: '', code: '', name: e.departmentName } : null,
          })) as unknown as EmployeeDto[],
        );
        const mats = lookups.materials.map((m) => ({
          ...m,
          specification: null,
          isActive: true,
        })) as MaterialCatalogDto[];
        setMaterialCatalog(mats);
        void writeCache('masters:materials', mats);
      }
      void writeCache(`ticket:${params.id}`, t);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        const [cachedTicket, cachedList, cachedMats] = await Promise.all([
          readCache<TicketDto>(`ticket:${params.id}`),
          readCache<TicketDto[]>('tickets:list'),
          readCache<MaterialCatalogDto[]>('masters:materials'),
        ]);
        const fallbackTicket =
          cachedTicket ?? cachedList?.find((item) => item.id === params.id) ?? null;
        if (fallbackTicket) {
          setTicket(fallbackTicket);
          if (cachedMats) setMaterialCatalog(cachedMats);
          setError(null);
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'Unable to load work order');
    }
  }, [params.id, readCache, writeCache]);

  useEffect(() => {
    if (!isLoading && !user) router.replace('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    loadData();

    const onSyncCompleted = () => {
      void loadData();
    };
    window.addEventListener(SYNC_COMPLETED_EVENT, onSyncCompleted);

    const socket = createRealtimeSocket();
    if (!socket) {
      return () => {
        window.removeEventListener(SYNC_COMPLETED_EVENT, onSyncCompleted);
      };
    }

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    const refreshIfMatch = (payload: { id?: string; ticketId?: string }) => {
      if (payload.id === params.id || payload.ticketId === params.id) {
        loadData();
      }
    };
    socket.on(SOCKET_EVENTS.TICKET_UPDATED, refreshIfMatch);
    socket.on(SOCKET_EVENTS.TICKET_ASSIGNED, refreshIfMatch);
    socket.on(SOCKET_EVENTS.TICKET_APPROVED, refreshIfMatch);
    socket.on(SOCKET_EVENTS.TICKET_COMMENTED, refreshIfMatch);

    return () => {
      window.removeEventListener(SYNC_COMPLETED_EVENT, onSyncCompleted);
      socket.disconnect();
    };
  }, [user, params.id, loadData]);

  const totalManHours = useMemo(() => {
    return (ticket?.manpower ?? []).reduce((sum, m) => sum + (Number(m.manHours) || 0), 0);
  }, [ticket]);

  const allowedNext = useMemo(() => {
    if (!ticket) return [] as TicketStatus[];
    return ALLOWED_TICKET_TRANSITIONS[ticket.status] ?? [];
  }, [ticket]);

  const executeTransition = async (
    status: TicketStatus,
    extra?: { reason?: string; permitReference?: string; expectedResumeAt?: string },
  ) => {
    if (!ticket) return;
    void triggerHaptic('medium');
    setBusy(true);
    setError(null);
    const transitionPayload = {
      status,
      reason: extra?.reason || undefined,
      permitReference: extra?.permitReference || undefined,
      expectedResumeAt: extra?.expectedResumeAt
        ? new Date(extra.expectedResumeAt).toISOString()
        : undefined,
      expectedVersion: ticket.version,
      expectedUpdatedAt: ticket.updatedAt,
    };
    const queueTransition = async () => {
      await enqueueMutation({
        kind: 'TICKET_TRANSITION',
        label: `${ticket.code}: ${ticket.status} -> ${status}`,
        method: 'POST',
        path: `/tickets/${ticket.id}/transition`,
        payload: transitionPayload,
        entityType: 'TICKET',
        entityId: ticket.id,
        expectedVersion: ticket.version,
        expectedUpdatedAt: ticket.updatedAt,
      });
      setTransitionModal(null);
      setTransitionReason('');
      setPermitReference('');
      setExpectedResumeAt('');
    };
    try {
      if (!isOnline) {
        await queueTransition();
        return;
      }
      if (status === TicketStatus.REWORK_REQUIRED) {
        await apiFetch(`/tickets/${ticket.id}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason: extra?.reason }),
        });
      } else if (status === TicketStatus.APPROVED) {
        await apiFetch(`/tickets/${ticket.id}/approve`, { method: 'POST' });
      } else {
        await apiFetch(`/tickets/${ticket.id}/transition`, {
          method: 'POST',
          body: JSON.stringify(transitionPayload),
        });
      }
      setTransitionModal(null);
      setTransitionReason('');
      setPermitReference('');
      setExpectedResumeAt('');
      await loadData();
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        await queueTransition();
      } else {
        setError(err instanceof Error ? err.message : 'Transition failed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (assigneeId: string) => {
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assigneeId: assigneeId || null }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assignment failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMaterial = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/materials`, {
        method: 'POST',
        body: JSON.stringify({
          materialId: matCatalogId || undefined,
          partNumber: matPartNumber,
          name: matName,
          unit: matUnit || 'pcs',
          qtyRequested: Number(matQtyReq) || 1,
          qtyUsed: Number(matQtyUsed) || 0,
          mrNumber: matMrNumber || undefined,
          status: matStatus,
        }),
      });
      setMatCatalogId('');
      setMatPartNumber('');
      setMatName('');
      setMatUnit('pcs');
      setMatQtyReq('1');
      setMatQtyUsed('0');
      setMatMrNumber('');
      setMatStatus(MaterialRequestStatus.REQUESTED);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add material');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateMaterialStatus = async (
    materialRowId: string,
    status: MaterialRequestStatus,
    qtyUsed?: number,
  ) => {
    if (!ticket) return;
    setBusy(true);
    try {
      await apiFetch(`/tickets/${ticket.id}/materials/${materialRowId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, ...(qtyUsed !== undefined ? { qtyUsed } : {}) }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update material');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMaterial = async (materialRowId: string) => {
    if (!ticket) return;
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Item Material?',
      description: 'Baris material / spare part ini akan dihapus dari Work Order.',
      confirmLabel: 'Ya, Hapus Material',
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/materials/${materialRowId}`, {
        method: 'DELETE',
      });
      await loadData();
      toast({ tone: 'info', title: 'Material Dihapus' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete material';
      setError(msg);
      toast({ tone: 'danger', title: 'Gagal Menghapus Material', description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleAddManpower = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket || !mpEmployeeId) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/manpower`, {
        method: 'POST',
        body: JSON.stringify({
          employeeId: mpEmployeeId,
          roleInJob: mpRoleInJob,
          manHours: Number(mpHours) || 1,
          notes: mpNotes || undefined,
        }),
      });
      setMpEmployeeId('');
      setMpHours('2');
      setMpNotes('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add manpower');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteManpower = async (manpowerId: string) => {
    if (!ticket) return;
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Catatan Manpower?',
      description: 'Entri teknisi & man-hours ini akan dihapus dari Work Order.',
      confirmLabel: 'Ya, Hapus Manpower',
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/manpower/${manpowerId}`, {
        method: 'DELETE',
      });
      await loadData();
      toast({ tone: 'info', title: 'Manpower Dihapus' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete manpower';
      setError(msg);
      toast({ tone: 'danger', title: 'Gagal Menghapus Manpower', description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleAddWorkDone = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket || !wdDesc.trim()) return;
    setBusy(true);
    setError(null);
    const payload = {
      description: wdDesc,
      rootCause: wdRootCause || undefined,
      actionTaken: wdAction || undefined,
      testResult: wdTest || undefined,
    };
    const clearWd = () => {
      setWdDesc('');
      setWdRootCause('');
      setWdAction('');
      setWdTest('');
    };
    try {
      if (!isOnline) {
        await enqueueMutation({
          kind: 'TICKET_WORK_DONE',
          label: `${ticket.code}: Log Work Done`,
          method: 'POST',
          path: `/tickets/${ticket.id}/work-done`,
          payload,
          entityType: 'TICKET',
          entityId: ticket.id,
        });
        clearWd();
        return;
      }
      await apiFetch(`/tickets/${ticket.id}/work-done`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      clearWd();
      await loadData();
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        await enqueueMutation({
          kind: 'TICKET_WORK_DONE',
          label: `${ticket.code}: Log Work Done`,
          method: 'POST',
          path: `/tickets/${ticket.id}/work-done`,
          payload,
          entityType: 'TICKET',
          entityId: ticket.id,
        });
        clearWd();
      } else {
        setError(err instanceof Error ? err.message : 'Failed to record work done');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteWorkDone = async (workDoneId: string) => {
    if (!ticket) return;
    const ok = await confirm({
      tone: 'danger',
      title: 'Hapus Log Pekerjaan (Work Done)?',
      description: 'Catatan langkah perbaikan ini akan dihapus dari Work Order.',
      confirmLabel: 'Ya, Hapus Log',
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/work-done/${workDoneId}`, {
        method: 'DELETE',
      });
      await loadData();
      toast({ tone: 'info', title: 'Log Work Done Dihapus' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete work done entry';
      setError(msg);
      toast({ tone: 'danger', title: 'Gagal Menghapus Log', description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket || !commentBody.trim()) return;
    setBusy(true);
    const payload = { body: commentBody };
    try {
      if (!isOnline) {
        await enqueueMutation({
          kind: 'TICKET_COMMENT',
          label: `${ticket.code}: Catatan Lapangan`,
          method: 'POST',
          path: `/tickets/${ticket.id}/comments`,
          payload,
          entityType: 'TICKET',
          entityId: ticket.id,
        });
        setCommentBody('');
        return;
      }
      await apiFetch(`/tickets/${ticket.id}/comments`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setCommentBody('');
      await loadData();
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        await enqueueMutation({
          kind: 'TICKET_COMMENT',
          label: `${ticket.code}: Catatan Lapangan`,
          method: 'POST',
          path: `/tickets/${ticket.id}/comments`,
          payload,
          entityType: 'TICKET',
          entityId: ticket.id,
        });
        setCommentBody('');
      } else {
        setError(err instanceof Error ? err.message : 'Could not post note');
      }
    } finally {
      setBusy(false);
    }
  };

  if (isLoading || !user) return null;

  return (
    <AppShell
      liveConnected={liveConnected}
      breadcrumb={ticket ? `Work Order ${ticket.code}` : 'Work Order'}
      actions={
        ticket
          ? [
              {
                id: 'print-wo',
                label: t('Print WO (A4)', 'Print WO (A4)'),
                shortLabel: 'Print A4',
                icon: Printer,
                variant: 'primary',
                hidden: !hasPermission(PERMISSIONS.TICKET_PRINT),
                primaryMobile: true,
                href: `/tickets/${ticket.id}/print`,
              },
              {
                id: 'jump-media',
                label: t('Foto & Dokumen', 'Photos & Docs'),
                shortLabel: t('Foto', 'Photos'),
                icon: Camera,
                variant: 'secondary',
                primaryMobile: true,
                onClick: () => {
                  document
                    .getElementById('sec-6-media')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                },
              },
              {
                id: 'refresh-detail',
                label: t('Refresh', 'Refresh'),
                icon: RefreshCw,
                variant: 'secondary',
                onClick: () => void loadData(),
              },
              {
                id: 'back-wo-list',
                label: t('Daftar WO', 'All WOs'),
                icon: ArrowLeft,
                variant: 'secondary',
                href: '/tickets',
              },
            ]
          : undefined
      }
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/tickets"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-mc-text-secondary transition hover:text-mc-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Work Order &amp; Job Queue
        </Link>

        {ticket && (
          <Link href={`/tickets/${ticket.id}/print`}>
            <Button variant="primary" size="sm">
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Work Order Form (A4 / PDF)</span>
            </Button>
          </Link>
        )}
      </div>

      {/* Quick Section Jump Bar (Synced 1-5 with Print Sheet) */}
      {ticket && (
        <nav
          aria-label="Work order sections"
          className="mb-5 flex flex-wrap items-center gap-1.5 text-xs"
        >
          {[
            { href: '#sec-1-details', label: '1. Job Details' },
            { href: '#sec-2-workdone', label: `2. Work Done (${ticket.workDone?.length ?? 0})` },
            { href: '#sec-3-manpower', label: `3. Man Power (${ticket.manpower?.length ?? 0})` },
            { href: '#sec-4-materials', label: `4. List Material (${ticket.materials?.length ?? 0})` },
            { href: '#sec-5-approval', label: '5. Authorization & Approval' },
            { href: '#sec-6-media', label: `6. Field Media (${ticket._count?.attachments ?? 0})` },
          ].map((sec) => (
            <a
              key={sec.href}
              href={sec.href}
              className="rounded-ctrl border border-mc-border bg-mc-surface px-2.5 py-1 font-medium text-mc-text-secondary transition hover:border-mc-accent hover:text-mc-accent"
            >
              {sec.label}
            </a>
          ))}
        </nav>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}

      {!ticket ? (
        <Panel className="p-8 text-center text-sm text-mc-text-secondary">
          Loading work order details...
        </Panel>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* LEFT 2 COLUMNS: Synced 1 -> 2 -> 3 -> 4 -> 5 + Field Notes */}
          <div className="space-y-6 lg:col-span-2">
            {/* 1. JOB DETAILS */}
            <Panel className="scroll-mt-20 p-6">
              <div id="sec-1-details" className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-mc-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-ctrl bg-mc-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-mc-text-secondary">
                    1. JOB DETAILS
                  </span>
                  <span className="font-mono text-xs font-bold text-mc-accent tabular-nums">
                    {ticket.code}
                  </span>
                  <PriorityBadge priority={ticket.priority} />
                  <StatusBadge status={ticket.status} />
                  <WorkTypeBadge workType={ticket.workType} />
                </div>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-mc-text">
                {ticket.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-mc-text-secondary">
                {ticket.equipment && (
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-mc-text">
                    <Cpu className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                    {ticket.equipment.assetCode} — {ticket.equipment.name}
                    <EquipmentStatusBadge status={ticket.equipment.status} />
                  </span>
                )}
                {ticket.siteArea && (
                  <span className="inline-flex items-center gap-1 font-medium">
                    <MapPin className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                    {ticket.siteArea}
                  </span>
                )}
              </div>

              {(ticket.holdReason || ticket.reworkReason) && (
                <div className="mt-4 rounded-ctrl border border-status-warning-border bg-status-warning-bg p-3 text-xs text-status-warning">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {ticket.reworkReason
                        ? 'Supervisor Requested Rework'
                        : `Work Order On Hold (${ticket.status.replace(/_/g, ' ')})`}
                    </span>
                  </div>
                  <p className="mt-1">{ticket.reworkReason || ticket.holdReason}</p>
                  <div className="mt-1 flex flex-wrap gap-3 font-mono text-[11px] tabular-nums">
                    {ticket.permitReference && <span>Permit Ref: {ticket.permitReference}</span>}
                    {ticket.expectedResumeAt && (
                      <span>ETA Resume: {new Date(ticket.expectedResumeAt).toLocaleString()}</span>
                    )}
                  </div>
                </div>
              )}

              <div className="mt-4 border-t border-mc-border pt-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-mc-text">
                  {ticket.description}
                </p>
              </div>
            </Panel>

            {/* 2. WORK DONE & TECHNICAL VERIFICATION */}
            <Panel className="scroll-mt-20 overflow-hidden">
              <div
                id="sec-2-workdone"
                className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                  <ClipboardCheck className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>2. Work Done &amp; Technical Verification</span>
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                  {ticket.workDone?.length ?? 0} steps
                </span>
              </div>

              <div className="divide-y divide-mc-border">
                {ticket.workDone && ticket.workDone.length > 0 ? (
                  ticket.workDone.map((wd) => (
                    <div key={wd.id} className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-mc-text tabular-nums">
                              Step {wd.stepNumber}
                            </span>
                            <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                              {new Date(wd.completedAt).toLocaleString()}
                              {wd.completedBy ? ` · ${wd.completedBy.fullName}` : ''}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-mc-text">
                            {wd.description}
                          </p>
                          {wd.rootCause && (
                            <p className="text-xs text-mc-text-secondary">
                              <strong>Root Cause:</strong> {wd.rootCause}
                            </p>
                          )}
                          {wd.actionTaken && (
                            <p className="text-xs text-mc-text-secondary">
                              <strong>Action Taken:</strong> {wd.actionTaken}
                            </p>
                          )}
                          {wd.testResult && (
                            <p className="text-xs text-status-success">
                              <strong>Test / Verification:</strong> {wd.testResult}
                            </p>
                          )}
                        </div>
                        {canUpdate && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteWorkDone(wd.id)}
                            aria-label={`Delete step ${wd.stepNumber}`}
                            className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="p-5 text-center text-xs text-mc-text-secondary">
                    No work done steps recorded yet.
                  </div>
                )}
              </div>

              {canUpdate && (
                <form
                  onSubmit={handleAddWorkDone}
                  className="space-y-2.5 border-t border-mc-border bg-mc-secondary/30 p-4"
                >
                  <TextInput
                    required
                    minLength={3}
                    value={wdDesc}
                    onChange={(e) => setWdDesc(e.target.value)}
                    placeholder="Work done step summary* (e.g. Replaced shaft seal & re-aligned coupling)"
                    className="text-xs"
                  />
                  <div className="grid gap-2 sm:grid-cols-3">
                    <TextInput
                      value={wdRootCause}
                      onChange={(e) => setWdRootCause(e.target.value)}
                      placeholder="Root cause (optional)"
                      className="text-xs"
                    />
                    <TextInput
                      value={wdAction}
                      onChange={(e) => setWdAction(e.target.value)}
                      placeholder="Corrective action (optional)"
                      className="text-xs"
                    />
                    <TextInput
                      value={wdTest}
                      onChange={(e) => setWdTest(e.target.value)}
                      placeholder="Test / commissioning result"
                      className="text-xs"
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" size="sm" disabled={busy}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Work Done Step</span>
                    </Button>
                  </div>
                </form>
              )}
            </Panel>

            {/* 3. MAN POWER (MULTI-TECHNICIAN CREW) */}
            <Panel className="scroll-mt-20 overflow-hidden">
              <div
                id="sec-3-manpower"
                className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                  <Users className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>3. Man Power &amp; Crew Hours</span>
                </h2>
                <span className="font-mono text-xs font-bold text-mc-accent tabular-nums">
                  Total: {totalManHours.toFixed(1)} Man-Hours
                </span>
              </div>

              {isMobileLayout ? (
                <div className="space-y-2.5 p-3.5">
                  {ticket.manpower && ticket.manpower.length > 0 ? (
                    ticket.manpower.map((mp) => (
                      <ClayCard key={mp.id} className="space-y-1.5 p-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-mc-accent tabular-nums">
                              {mp.employee.employeeCode} · {mp.roleInJob}
                            </div>
                            <div className="mt-0.5 text-sm font-bold text-mc-text">
                              {mp.employee.fullName}
                            </div>
                            {mp.employee.position?.title && (
                              <div className="text-[11px] text-mc-text-secondary">
                                {mp.employee.position.title}
                              </div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-1 font-mono text-xs font-bold text-mc-text tabular-nums">
                              {Number(mp.manHours).toFixed(1)} h
                            </span>
                            {canUpdate && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteManpower(mp.id)}
                                aria-label={`Remove ${mp.employee.fullName}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-ctrl border border-mc-border bg-mc-surface text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        {mp.notes && (
                          <div className="border-t border-mc-border pt-1.5 text-[11px] text-mc-text-secondary">
                            {mp.notes}
                          </div>
                        )}
                      </ClayCard>
                    ))
                  ) : (
                    <div className="py-5 text-center text-xs text-mc-text-secondary">
                      No manpower assigned to this work order yet.
                    </div>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">NIK &amp; Personnel</th>
                        <th className="px-4 py-2.5 font-semibold">Role in Job</th>
                        <th className="px-4 py-2.5 font-semibold">Man-Hours</th>
                        <th className="px-4 py-2.5 font-semibold">Task Notes</th>
                        {canUpdate && <th className="px-3 py-2.5 text-right font-semibold">Del</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-mc-border">
                      {ticket.manpower && ticket.manpower.length > 0 ? (
                        ticket.manpower.map((mp) => (
                          <tr key={mp.id} className="hover:bg-mc-secondary/30">
                            <td className="px-4 py-2.5">
                              <span className="font-mono font-bold text-mc-accent tabular-nums">
                                {mp.employee.employeeCode}
                              </span>{' '}
                              <span className="font-semibold text-mc-text">
                                {mp.employee.fullName}
                              </span>
                              {mp.employee.position?.title && (
                                <div className="text-[11px] text-mc-text-secondary">
                                  {mp.employee.position.title}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-mc-text">
                              {mp.roleInJob}
                            </td>
                            <td className="px-4 py-2.5 font-mono font-bold text-mc-text tabular-nums">
                              {Number(mp.manHours).toFixed(1)} h
                            </td>
                            <td className="px-4 py-2.5 text-mc-text-secondary">
                              {mp.notes || '—'}
                            </td>
                            {canUpdate && (
                              <td className="px-3 py-2.5 text-right">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteManpower(mp.id)}
                                  aria-label={`Remove ${mp.employee.fullName}`}
                                  className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={canUpdate ? 5 : 4}
                            className="px-4 py-5 text-center text-xs text-mc-text-secondary"
                          >
                            No manpower assigned to this work order yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {canUpdate && (
                <form
                  onSubmit={handleAddManpower}
                  className="grid gap-2 border-t border-mc-border bg-mc-secondary/30 p-4 sm:grid-cols-6"
                >
                  <SelectInput
                    required
                    value={mpEmployeeId}
                    onChange={(e) => setMpEmployeeId(e.target.value)}
                    className="sm:col-span-2 text-xs"
                    aria-label="Select employee"
                  >
                    <option value="">Select Employee*</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.employeeCode} — {emp.fullName}
                      </option>
                    ))}
                  </SelectInput>
                  <SelectInput
                    value={mpRoleInJob}
                    onChange={(e) => setMpRoleInJob(e.target.value)}
                    className="text-xs"
                  >
                    <option value="LEAD_TECH">LEAD_TECH</option>
                    <option value="TECHNICIAN">TECHNICIAN</option>
                    <option value="ELECTRICIAN">ELECTRICIAN</option>
                    <option value="WELDER">WELDER</option>
                    <option value="HELPER">HELPER</option>
                  </SelectInput>
                  <TextInput
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="48"
                    required
                    value={mpHours}
                    onChange={(e) => setMpHours(e.target.value)}
                    placeholder="Hours"
                    className="text-xs tabular-nums"
                    title="Man-Hours"
                  />
                  <TextInput
                    value={mpNotes}
                    onChange={(e) => setMpNotes(e.target.value)}
                    placeholder="Task notes"
                    className="text-xs"
                  />
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </Button>
                </form>
              )}
            </Panel>

            {/* 4. LIST MATERIAL & SPAREPARTS */}
            <Panel className="scroll-mt-20 overflow-hidden">
              <div
                id="sec-4-materials"
                className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                  <Package className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>4. List Material &amp; Spareparts</span>
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                  {ticket.materials?.length ?? 0} items
                </span>
              </div>

              {isMobileLayout ? (
                <div className="space-y-2.5 p-3.5">
                  {ticket.materials && ticket.materials.length > 0 ? (
                    ticket.materials.map((m) => (
                      <ClayCard key={m.id} className="space-y-2 p-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-mc-accent">
                              {m.partNumber}
                            </div>
                            <div className="mt-0.5 text-sm font-bold text-mc-text">{m.name}</div>
                          </div>
                          {canUpdate && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteMaterial(m.id)}
                              aria-label={`Remove ${m.partNumber}`}
                              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-ctrl border border-mc-border bg-mc-surface text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                          <span>
                            Qty: {m.qtyRequested} / <strong className="text-mc-text">{m.qtyUsed}</strong> {m.unit}
                          </span>
                          <span>MR/PR: {m.mrNumber || '—'}</span>
                        </div>
                        <div className="border-t border-mc-border pt-2">
                          {canUpdate ? (
                            <SelectInput
                              value={m.status}
                              disabled={busy}
                              onChange={(e) => {
                                const next = e.target.value as MaterialRequestStatus;
                                handleUpdateMaterialStatus(
                                  m.id,
                                  next,
                                  next === MaterialRequestStatus.USED && m.qtyUsed === 0
                                    ? m.qtyRequested
                                    : undefined,
                                );
                              }}
                              className="min-h-[42px] w-full text-xs"
                              aria-label={`Material status for ${m.partNumber}`}
                            >
                              {Object.values(MaterialRequestStatus).map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </SelectInput>
                          ) : (
                            <MaterialStatusBadge status={m.status} />
                          )}
                        </div>
                      </ClayCard>
                    ))
                  ) : (
                    <div className="py-5 text-center text-xs text-mc-text-secondary">
                      No material or sparepart lines recorded yet.
                    </div>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Part No &amp; Name</th>
                        <th className="px-4 py-2.5 font-semibold">Qty Req / Used</th>
                        <th className="px-4 py-2.5 font-semibold">MR / PR No.</th>
                        <th className="px-4 py-2.5 font-semibold">Status</th>
                        {canUpdate && <th className="px-3 py-2.5 text-right font-semibold">Del</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-mc-border">
                      {ticket.materials && ticket.materials.length > 0 ? (
                        ticket.materials.map((m) => (
                          <tr key={m.id} className="hover:bg-mc-secondary/30">
                            <td className="px-4 py-2.5">
                              <div className="font-mono font-bold text-mc-accent">
                                {m.partNumber}
                              </div>
                              <div className="font-medium text-mc-text">{m.name}</div>
                            </td>
                            <td className="px-4 py-2.5 font-mono tabular-nums text-mc-text">
                              {m.qtyRequested} / <strong>{m.qtyUsed}</strong> {m.unit}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-mc-text-secondary">
                              {m.mrNumber || '—'}
                            </td>
                            <td className="px-4 py-2.5">
                              {canUpdate ? (
                                <SelectInput
                                  value={m.status}
                                  disabled={busy}
                                  onChange={(e) => {
                                    const next = e.target.value as MaterialRequestStatus;
                                    handleUpdateMaterialStatus(
                                      m.id,
                                      next,
                                      next === MaterialRequestStatus.USED && m.qtyUsed === 0
                                        ? m.qtyRequested
                                        : undefined,
                                    );
                                  }}
                                  className="w-36 py-1 text-xs"
                                  aria-label={`Material status for ${m.partNumber}`}
                                >
                                  {Object.values(MaterialRequestStatus).map((st) => (
                                    <option key={st} value={st}>
                                      {st}
                                    </option>
                                  ))}
                                </SelectInput>
                              ) : (
                                <MaterialStatusBadge status={m.status} />
                              )}
                            </td>
                            {canUpdate && (
                              <td className="px-3 py-2.5 text-right">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteMaterial(m.id)}
                                  aria-label={`Remove ${m.partNumber}`}
                                  className="rounded-ctrl p-1 text-mc-text-secondary hover:bg-status-critical-bg hover:text-status-critical"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={canUpdate ? 5 : 4}
                            className="px-4 py-5 text-center text-xs text-mc-text-secondary"
                          >
                            No material or sparepart lines recorded yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {canUpdate && (
                <form
                  onSubmit={handleAddMaterial}
                  className="grid gap-2 border-t border-mc-border bg-mc-secondary/30 p-4 sm:grid-cols-6"
                >
                  <SelectInput
                    value={matCatalogId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setMatCatalogId(id);
                      const found = materialCatalog.find((x) => x.id === id);
                      if (found) {
                        setMatPartNumber(found.partNumber);
                        setMatName(found.name);
                        setMatUnit(found.unit);
                      }
                    }}
                    className="sm:col-span-2 text-xs"
                    aria-label="Pick from material catalog"
                  >
                    <option value="">Catalog quick-fill (optional)...</option>
                    {materialCatalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.partNumber} — {c.name}
                      </option>
                    ))}
                  </SelectInput>
                  <TextInput
                    required
                    value={matPartNumber}
                    onChange={(e) => setMatPartNumber(e.target.value)}
                    placeholder="Part No*"
                    className="font-mono text-xs"
                  />
                  <TextInput
                    required
                    value={matName}
                    onChange={(e) => setMatName(e.target.value)}
                    placeholder="Material Name*"
                    className="sm:col-span-2 text-xs"
                  />
                  <TextInput
                    value={matUnit}
                    onChange={(e) => setMatUnit(e.target.value)}
                    placeholder="Unit"
                    className="text-xs"
                  />
                  <TextInput
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={matQtyReq}
                    onChange={(e) => setMatQtyReq(e.target.value)}
                    placeholder="Qty Req"
                    className="text-xs tabular-nums"
                    title="Qty Requested"
                  />
                  <TextInput
                    type="number"
                    step="0.1"
                    min="0"
                    value={matQtyUsed}
                    onChange={(e) => setMatQtyUsed(e.target.value)}
                    placeholder="Qty Used"
                    className="text-xs tabular-nums"
                    title="Qty Used"
                  />
                  <TextInput
                    value={matMrNumber}
                    onChange={(e) => setMatMrNumber(e.target.value)}
                    placeholder="MR / PR No."
                    className="font-mono text-xs"
                  />
                  <SelectInput
                    value={matStatus}
                    onChange={(e) => setMatStatus(e.target.value as MaterialRequestStatus)}
                    className="sm:col-span-2 text-xs"
                  >
                    {Object.values(MaterialRequestStatus).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </SelectInput>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add</span>
                  </Button>
                </form>
              )}
            </Panel>

            {/* 5. AUTHORIZATION & APPROVAL SUMMARY (Synced with Print Sheet) */}
            <Panel className="scroll-mt-20 overflow-hidden">
              <div
                id="sec-5-approval"
                className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-5 py-3.5"
              >
                <h2 className="flex items-center gap-2 text-base font-semibold text-mc-text">
                  <ShieldCheck className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                  <span>5. Authorization &amp; Approval</span>
                </h2>
                <StatusBadge status={ticket.status} />
              </div>

              <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-mc-text-secondary">
                    Reported By
                  </div>
                  <div className="mt-1.5 font-semibold text-mc-text">
                    {ticket.reporter.fullName}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                    {new Date(ticket.createdAt).toLocaleString()}
                  </div>
                </div>

                <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-mc-text-secondary">
                    Lead Technician
                  </div>
                  <div className="mt-1.5 font-semibold text-mc-text">
                    {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                    {ticket.submittedApprovalAt
                      ? `Submitted ${new Date(ticket.submittedApprovalAt).toLocaleString()}`
                      : 'Pending submission'}
                  </div>
                </div>

                <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-mc-text-secondary">
                    HSE / Permit Officer
                  </div>
                  <div className="mt-1.5 font-semibold text-mc-text">
                    {ticket.permitReference ? ticket.permitReference : 'Standard Clearance'}
                  </div>
                  <div className="mt-0.5 text-[10px] text-mc-text-secondary">
                    {ticket.status === TicketStatus.WAITING_PERMIT
                      ? 'Awaiting permit sign-off'
                      : 'Verified / N/A'}
                  </div>
                </div>

                <div className="rounded-card border border-mc-border bg-mc-secondary/40 p-3 text-xs">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-mc-text-secondary">
                    Supervisor / Approver
                  </div>
                  <div
                    className={`mt-1.5 font-semibold ${
                      ticket.approver ? 'text-status-success' : 'text-mc-text-secondary'
                    }`}
                  >
                    {ticket.approver ? ticket.approver.fullName : 'Pending Approval'}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                    {ticket.approvedAt
                      ? new Date(ticket.approvedAt).toLocaleString()
                      : 'Not yet approved'}
                  </div>
                </div>
              </div>
            </Panel>

            {/* 6. FIELD PHOTOS & DOCUMENTS (Fase D1 Media Pipeline + Offline Outbox) */}
            <TicketMediaSection
              ticketId={ticket.id}
              ticketCode={ticket.code}
              canUpload={canUpdate && hasPermission(PERMISSIONS.MEDIA_UPLOAD)}
              canDelete={hasPermission(PERMISSIONS.MEDIA_DELETE)}
              isTerminalLocked={
                ticket.status === TicketStatus.CLOSED ||
                ticket.status === TicketStatus.CANCELLED
              }
            />

            {/* FIELD NOTES / COMMENTS */}
            <Panel className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-mc-text">
                  Field Notes &amp; Handover Comments
                </h2>
                <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                  {ticket.comments?.length ?? 0} notes
                </span>
              </div>

              <div className="mb-4 space-y-2.5">
                {ticket.comments && ticket.comments.length > 0 ? (
                  ticket.comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-card border border-mc-border bg-mc-secondary/45 p-3"
                    >
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-mc-text">
                            {c.author.fullName}
                          </span>
                          <RoleBadge role={c.author.role} />
                        </div>
                        <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-mc-text">{c.body}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-mc-text-secondary">No field notes yet.</p>
                )}
              </div>

              {canComment && (
                <form onSubmit={handleComment} className="flex gap-2">
                  <TextInput
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Add shift handover note or field observation..."
                    className="text-xs"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={busy || !commentBody.trim()}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Post</span>
                  </Button>
                </form>
              )}
            </Panel>
          </div>

          {/* RIGHT SIDEBAR: State Machine Controls, Timing KPIs, Metadata, History */}
          <div className="space-y-4">
            <ClayCard className="p-5">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                State Machine Controls
              </h2>

              <div className="space-y-2.5">
                {canUpdate && allowedNext.includes(TicketStatus.IN_PROGRESS) && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      executeTransition(TicketStatus.IN_PROGRESS, {
                        reason: 'Work started / resumed by crew',
                      })
                    }
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {ticket.status === TicketStatus.QUEUED
                        ? 'Start Work (In Progress)'
                        : 'Resume Work (In Progress)'}
                    </span>
                  </Button>
                )}

                {canUpdate && allowedNext.includes(TicketStatus.WAITING_PERMIT) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setTransitionReason('');
                      setPermitReference(ticket.permitReference ?? '');
                      setTransitionModal(TicketStatus.WAITING_PERMIT);
                    }}
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    <FileWarning className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
                    <span>Hold: Waiting Permit (PTW/LOTO)</span>
                  </Button>
                )}

                {canUpdate && allowedNext.includes(TicketStatus.WAITING_PART) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setTransitionReason('');
                      setTransitionModal(TicketStatus.WAITING_PART);
                    }}
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    <PackageSearch className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
                    <span>Hold: Waiting Parts</span>
                  </Button>
                )}

                {canUpdate && allowedNext.includes(TicketStatus.PENDING_APPROVAL) && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      executeTransition(TicketStatus.PENDING_APPROVAL, {
                        reason: 'Work done completed; submitted for supervisor sign-off',
                      })
                    }
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Submit for Supervisor Approval</span>
                  </Button>
                )}

                {canApprove && allowedNext.includes(TicketStatus.APPROVED) && (
                  <Button
                    variant="success"
                    size="sm"
                    disabled={busy}
                    onClick={() => executeTransition(TicketStatus.APPROVED)}
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Approve &amp; Mark Completed</span>
                  </Button>
                )}

                {canApprove && allowedNext.includes(TicketStatus.REWORK_REQUIRED) && (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setTransitionReason('');
                      setTransitionModal(TicketStatus.REWORK_REQUIRED);
                    }}
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reject / Request Rework</span>
                  </Button>
                )}

                {canClose && allowedNext.includes(TicketStatus.CLOSED) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      executeTransition(TicketStatus.CLOSED, {
                        reason: 'Administratively closed after verification',
                      })
                    }
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    Close Work Order
                  </Button>
                )}

                {canClose && allowedNext.includes(TicketStatus.CANCELLED) && (
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      executeTransition(TicketStatus.CANCELLED, {
                        reason: 'Cancelled by supervisor/admin',
                      })
                    }
                    className={`w-full ${isMobileLayout ? 'min-h-[44px]' : 'py-2'}`}
                  >
                    Cancel Work Order
                  </Button>
                )}

                {allowedNext.length === 0 && (
                  <p className="text-xs text-mc-text-secondary">
                    Terminal state ({ticket.status}). No further workflow transitions available.
                  </p>
                )}
              </div>
            </ClayCard>

            <Panel className="p-5 text-xs">
              <h2 className="mb-3 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-mc-text-secondary">
                <Clock className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                Cycle &amp; Hold Timing
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-ctrl border border-mc-border bg-mc-secondary/45 p-2.5">
                  <div className="text-[11px] text-mc-text-secondary">Active Repair</div>
                  <div className="mt-1 font-mono text-base font-bold text-mc-text tabular-nums">
                    {ticket.activeRepairMinutes} min
                  </div>
                </div>
                <div className="rounded-ctrl border border-mc-border bg-mc-secondary/45 p-2.5">
                  <div className="text-[11px] text-mc-text-secondary">Hold Wait</div>
                  <div className="mt-1 font-mono text-base font-bold text-status-warning tabular-nums">
                    {ticket.holdWaitMinutes} min
                  </div>
                </div>
              </div>
              {ticket.slaDueAt && (
                <div className="mt-3 text-[11px] text-mc-text-secondary">
                  SLA Target:{' '}
                  <span className="font-mono font-semibold text-mc-text tabular-nums">
                    {new Date(ticket.slaDueAt).toLocaleString()}
                  </span>
                </div>
              )}
            </Panel>

            <Panel className="p-5 text-xs">
              <h2 className="mb-3 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-mc-text-secondary">
                <UserCheck className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                Assignment &amp; Metadata
              </h2>

              <div className="space-y-3">
                <div>
                  <FieldLabel htmlFor="wo-assignee">Lead Assignee</FieldLabel>
                  {canAssign ? (
                    <SelectInput
                      id="wo-assignee"
                      disabled={busy}
                      value={ticket.assignee?.id ?? ''}
                      onChange={(e) => handleAssign(e.target.value)}
                      className="text-xs"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.role})
                        </option>
                      ))}
                    </SelectInput>
                  ) : (
                    <div className="font-semibold text-mc-text">
                      {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-mc-text-secondary">Category</div>
                  <div className="mt-0.5 font-semibold text-mc-text">
                    {ticket.category ? `${ticket.category.code} — ${ticket.category.name}` : '—'}
                  </div>
                </div>

                <div>
                  <div className="text-mc-text-secondary">Site / Department</div>
                  <div className="mt-0.5 font-semibold text-mc-text">
                    {ticket.site?.name ?? '—'}
                    {ticket.department ? ` · ${ticket.department.name}` : ''}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel className="p-5 text-xs">
              <h2 className="mb-3 font-semibold uppercase tracking-wider text-mc-text-secondary">
                Status History ({ticket.statusHistory?.length ?? 0})
              </h2>
              <div className="space-y-2.5">
                {ticket.statusHistory?.map((h) => (
                  <div
                    key={h.id}
                    className="border-l-2 border-mc-border-strong pl-3 text-[11px]"
                  >
                    <div className="font-mono font-semibold text-mc-text">
                      {h.fromStatus ? `${h.fromStatus} -> ` : ''}
                      <span className="text-mc-accent">{h.toStatus}</span>
                    </div>
                    {h.reason && (
                      <div className="mt-0.5 text-mc-text-secondary">{h.reason}</div>
                    )}
                    <div className="mt-0.5 font-mono text-[10px] text-mc-text-secondary tabular-nums">
                      {new Date(h.createdAt).toLocaleString()}
                      {h.changedBy ? ` · ${h.changedBy.fullName}` : ''}
                      {h.durationMinutes > 0 ? ` · ${h.durationMinutes}m` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {/* Liquid Glass Modal for Waiting Permit / Waiting Part / Reject Rework */}
      <GlassModal
        open={Boolean(transitionModal)}
        onClose={() => setTransitionModal(null)}
        title={
          transitionModal === TicketStatus.WAITING_PERMIT
            ? 'Hold Work Order — Waiting Permit'
            : transitionModal === TicketStatus.WAITING_PART
              ? 'Hold Work Order — Waiting Parts'
              : 'Reject & Request Rework'
        }
        subtitle="Mandatory reason recorded in status history and audit trail"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!transitionModal) return;
            executeTransition(transitionModal, {
              reason: transitionReason,
              permitReference:
                transitionModal === TicketStatus.WAITING_PERMIT
                  ? permitReference
                  : undefined,
              expectedResumeAt:
                transitionModal !== TicketStatus.REWORK_REQUIRED
                  ? expectedResumeAt
                  : undefined,
            });
          }}
          className="space-y-4"
        >
          {transitionModal === TicketStatus.WAITING_PERMIT && (
            <div>
              <FieldLabel htmlFor="tr-ptw">Permit / LOTO Reference</FieldLabel>
              <TextInput
                id="tr-ptw"
                value={permitReference}
                onChange={(e) => setPermitReference(e.target.value)}
                placeholder="e.g. PTW-WAH-2026-112 / LOTO-09"
              />
            </div>
          )}

          <div>
            <FieldLabel htmlFor="tr-reason">Mandatory Reason / Notes*</FieldLabel>
            <TextAreaInput
              id="tr-reason"
              required
              minLength={3}
              rows={3}
              value={transitionReason}
              onChange={(e) => setTransitionReason(e.target.value)}
              placeholder={
                transitionModal === TicketStatus.REWORK_REQUIRED
                  ? 'Explain required corrections before re-submitting for approval...'
                  : 'Specify waiting part details or required HSE/area permit...'
              }
            />
          </div>

          {transitionModal !== TicketStatus.REWORK_REQUIRED && (
            <div>
              <FieldLabel htmlFor="tr-eta">Expected Resume Time (Optional)</FieldLabel>
              <TextInput
                id="tr-eta"
                type="datetime-local"
                value={expectedResumeAt}
                onChange={(e) => setExpectedResumeAt(e.target.value)}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-mc-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setTransitionModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={
                transitionModal === TicketStatus.REWORK_REQUIRED ? 'danger' : 'primary'
              }
              size="sm"
              disabled={busy}
            >
              Confirm Transition
            </Button>
          </div>
        </form>
      </GlassModal>
    </AppShell>
  );
}
