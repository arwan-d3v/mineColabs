'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  CheckCircle2,
  CircleDot,
  Clock,
  Cpu,
  LayoutDashboard,
  MapPin,
  PackageSearch,
  Plus,
  Printer,
  RefreshCw,
  Truck,
  Users,
  Wrench,
} from 'lucide-react';
import {
  DepartmentDto,
  EquipmentDto,
  PERMISSIONS,
  SOCKET_EVENTS,
  SiteDto,
  TicketCategoryDto,
  TicketDto,
  TicketLookupsDto,
  TicketPriority,
  TicketStatus,
  WorkType,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import {
  PriorityBadge,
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
import { GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch, isNetworkOrOfflineError } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';
import { useI18n } from '@/lib/i18n-context';
import { SYNC_COMPLETED_EVENT, useOfflineSync } from '@/lib/offline-sync-context';
import { createRealtimeSocket } from '@/lib/socket';

type ViewMode = 'outstanding' | 'queue' | 'hold' | 'pending' | 'all';

const VIEW_TABS: Array<{ key: ViewMode; label: string }> = [
  { key: 'outstanding', label: 'Outstanding' },
  { key: 'queue', label: 'Job Queue' },
  { key: 'hold', label: 'Waiting Part / Permit' },
  { key: 'pending', label: 'Pending Approval' },
  { key: 'all', label: 'All Work Orders' },
];

const OUTSTANDING_SET = new Set<TicketStatus>([
  TicketStatus.QUEUED,
  TicketStatus.WAITING_PERMIT,
  TicketStatus.IN_PROGRESS,
  TicketStatus.WAITING_PART,
  TicketStatus.REWORK_REQUIRED,
  TicketStatus.PENDING_APPROVAL,
]);

const PRIORITY_WEIGHT: Record<TicketPriority, number> = {
  [TicketPriority.CRITICAL]: 4,
  [TicketPriority.HIGH]: 3,
  [TicketPriority.MEDIUM]: 2,
  [TicketPriority.LOW]: 1,
};

export default function TicketsPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const { t } = useI18n();
  const { isOnline, readCache, writeCache, enqueueMutation } = useOfflineSync();
  const router = useRouter();

  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [equipment, setEquipment] = useState<EquipmentDto[]>([]);
  const [categories, setCategories] = useState<TicketCategoryDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('outstanding');
  const [liveConnected, setLiveConnected] = useState(false);

  // Create Work Order modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [workType, setWorkType] = useState<WorkType>(WorkType.CORRECTIVE);
  const [priority, setPriority] = useState<TicketPriority>(TicketPriority.MEDIUM);
  const [equipmentId, setEquipmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [siteArea, setSiteArea] = useState('');
  const [networkAssetId, setNetworkAssetId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canReadTickets = hasPermission(PERMISSIONS.TICKET_READ);
  const canCreateTickets = hasPermission(PERMISSIONS.TICKET_CREATE);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!canReadTickets) {
        router.replace('/');
      }
    }
  }, [isLoading, user, canReadTickets, router]);

  const loadData = useCallback(async () => {
    try {
      const [ticketList, lookups] = await Promise.all([
        apiFetch<TicketDto[]>('/tickets'),
        apiFetch<TicketLookupsDto>('/tickets/lookups').catch(() => null),
      ]);
      const eq = (lookups?.equipment ?? []) as unknown as EquipmentDto[];
      const cat = (lookups?.categories ?? []) as unknown as TicketCategoryDto[];
      const s = (lookups?.sites ?? []) as unknown as SiteDto[];
      const d = (lookups?.departments ?? []) as unknown as DepartmentDto[];
      setTickets(ticketList);
      if (lookups) {
        setEquipment(eq);
        setCategories(cat);
        setSites(s);
        setDepartments(d);
      }
      void Promise.all([
        writeCache('tickets:list', ticketList),
        ...(lookups
          ? [
              writeCache('masters:equipment', eq),
              writeCache('masters:categories', cat),
              writeCache('org:sites', s),
              writeCache('org:departments', d),
            ]
          : []),
      ]);
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        const [ct, ceq, ccat, cs, cd] = await Promise.all([
          readCache<TicketDto[]>('tickets:list'),
          readCache<EquipmentDto[]>('masters:equipment'),
          readCache<TicketCategoryDto[]>('masters:categories'),
          readCache<SiteDto[]>('org:sites'),
          readCache<DepartmentDto[]>('org:departments'),
        ]);
        if (ct) setTickets(ct);
        if (ceq) setEquipment(ceq);
        if (ccat) setCategories(ccat);
        if (cs) setSites(cs);
        if (cd) setDepartments(cd);
      }
    } finally {
      setLoadingTickets(false);
    }
  }, [readCache, writeCache]);

  useEffect(() => {
    if (!user || !canReadTickets) return;
    void loadData();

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

    const upsertTicket = (incoming: TicketDto) => {
      setTickets((prev) => {
        const idx = prev.findIndex((item) => item.id === incoming.id);
        if (idx === -1) return [incoming, ...prev];
        const next = [...prev];
        next[idx] = incoming;
        return next;
      });
    };

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on(SOCKET_EVENTS.TICKET_CREATED, upsertTicket);
    socket.on(SOCKET_EVENTS.TICKET_UPDATED, upsertTicket);
    socket.on(SOCKET_EVENTS.TICKET_ASSIGNED, upsertTicket);
    socket.on(SOCKET_EVENTS.TICKET_APPROVED, upsertTicket);

    return () => {
      window.removeEventListener(SYNC_COMPLETED_EVENT, onSyncCompleted);
      socket.disconnect();
    };
  }, [user, canReadTickets, loadData]);

  const metrics = useMemo(() => {
    return {
      queued: tickets.filter((item) => item.status === TicketStatus.QUEUED).length,
      inProgress: tickets.filter((item) => item.status === TicketStatus.IN_PROGRESS).length,
      waitingHold: tickets.filter(
        (item) =>
          item.status === TicketStatus.WAITING_PART ||
          item.status === TicketStatus.WAITING_PERMIT,
      ).length,
      pendingApproval: tickets.filter(
        (item) => item.status === TicketStatus.PENDING_APPROVAL,
      ).length,
      outstanding: tickets.filter((item) => OUTSTANDING_SET.has(item.status)).length,
      critical: tickets.filter(
        (item) =>
          item.priority === TicketPriority.CRITICAL &&
          item.status !== TicketStatus.CLOSED &&
          item.status !== TicketStatus.CANCELLED,
      ).length,
    };
  }, [tickets]);

  const displayedTickets = useMemo(() => {
    let list = tickets;
    if (viewMode === 'outstanding') {
      list = tickets.filter((item) => OUTSTANDING_SET.has(item.status));
    } else if (viewMode === 'queue') {
      list = tickets.filter((item) => item.status === TicketStatus.QUEUED);
    } else if (viewMode === 'hold') {
      list = tickets.filter(
        (item) =>
          item.status === TicketStatus.WAITING_PART ||
          item.status === TicketStatus.WAITING_PERMIT,
      );
    } else if (viewMode === 'pending') {
      list = tickets.filter(
        (item) =>
          item.status === TicketStatus.PENDING_APPROVAL ||
          item.status === TicketStatus.REWORK_REQUIRED,
      );
    }

    if (viewMode === 'queue' || viewMode === 'outstanding') {
      return [...list].sort((a, b) => {
        const p = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
        if (p !== 0) return p;
        const aSla = a.slaDueAt ? new Date(a.slaDueAt).getTime() : Number.MAX_SAFE_INTEGER;
        const bSla = b.slaDueAt ? new Date(b.slaDueAt).getTime() : Number.MAX_SAFE_INTEGER;
        return aSla - bSla;
      });
    }
    return list;
  }, [tickets, viewMode]);

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const payload = {
      title,
      description,
      workType,
      priority,
      equipmentId: equipmentId || undefined,
      categoryId: categoryId || undefined,
      siteId: siteId || undefined,
      departmentId: departmentId || undefined,
      siteArea: siteArea || undefined,
      networkAssetId: networkAssetId || undefined,
    };
    const resetForm = () => {
      setTitle('');
      setDescription('');
      setSiteArea('');
      setEquipmentId('');
      setCategoryId('');
      setNetworkAssetId('');
      setWorkType(WorkType.CORRECTIVE);
      setPriority(TicketPriority.MEDIUM);
      setShowCreateModal(false);
    };
    try {
      if (!isOnline) {
        await enqueueMutation({
          kind: 'TICKET_CREATE',
          label: `Buat WO: ${title.trim()}`,
          method: 'POST',
          path: '/tickets',
          payload,
          entityType: 'TICKET',
        });
        resetForm();
        return;
      }
      await apiFetch<TicketDto>('/tickets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      resetForm();
      await loadData();
    } catch (err) {
      if (isNetworkOrOfflineError(err)) {
        await enqueueMutation({
          kind: 'TICKET_CREATE',
          label: `Buat WO: ${title.trim()}`,
          method: 'POST',
          path: '/tickets',
          payload,
          entityType: 'TICKET',
        });
        resetForm();
      } else {
        setFormError(err instanceof Error ? err.message : 'Failed to create work order');
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Open Create WO modal automatically if navigated via Sticky "+ Buat WO" or Map-to-Ticket (/tickets?newWo=1&...)
  useEffect(() => {
    if (typeof window === 'undefined' || !canCreateTickets) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('newWo') === '1') {
      const preTitle = sp.get('title');
      const preDesc = sp.get('desc');
      const preArea = sp.get('siteArea');
      const prePriority = sp.get('priority');
      const preWorkType = sp.get('workType');
      const preNetAssetId = sp.get('networkAssetId');

      if (preTitle) setTitle(preTitle);
      if (preDesc) setDescription(preDesc);
      if (preArea) setSiteArea(preArea);
      if (preNetAssetId) setNetworkAssetId(preNetAssetId);
      if (
        prePriority &&
        (Object.values(TicketPriority) as string[]).includes(prePriority)
      ) {
        setPriority(prePriority as TicketPriority);
      }
      if (
        preWorkType &&
        (Object.values(WorkType) as string[]).includes(preWorkType)
      ) {
        setWorkType(preWorkType as WorkType);
      }

      setShowCreateModal(true);
      window.history.replaceState(null, '', '/tickets');
    }
  }, [canCreateTickets]);

  if (isLoading || !user || !canReadTickets) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mc-bg text-sm text-mc-text-secondary">
        Loading operational work orders...
      </div>
    );
  }

  return (
    <AppShell
      liveConnected={liveConnected}
      breadcrumb="FMS Work Orders"
      actions={[
        {
          id: 'create-wo',
          label: t('Buat Work Order', 'New Work Order'),
          shortLabel: t('Buat WO', 'New WO'),
          icon: Plus,
          variant: 'primary',
          hidden: !canCreateTickets,
          primaryMobile: true,
          onClick: () => setShowCreateModal(true),
        },
        {
          id: 'goto-dashboard',
          label: t('Main Dashboard', 'Main Dashboard'),
          shortLabel: 'Home',
          icon: LayoutDashboard,
          variant: 'secondary',
          href: '/',
        },
        {
          id: 'goto-fleet',
          label: t('Fleet & P2H', 'Fleet & P2H'),
          icon: Truck,
          variant: 'secondary',
          hidden: !hasPermission(PERMISSIONS.FLEET_READ),
          href: '/fleet',
        },
        {
          id: 'refresh-wo',
          label: t('Muat Ulang', 'Refresh'),
          icon: RefreshCw,
          variant: 'secondary',
          primaryMobile: true,
          onClick: () => void loadData(),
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
            Work Order &amp; Job Queue Control
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-mc-text-secondary sm:text-sm">
            {t(
              'Antrean pekerjaan prioritas, backlog aktif (outstanding), pemantauan hold (menunggu part & izin PTW), dan persetujuan supervisor.',
              'Priority job queueing, outstanding backlog, hold tracking (Waiting Parts & Permit), and supervisor approvals.',
            )}
          </p>
        </div>

        {canCreateTickets && (
          <Button
            variant="primary"
            onClick={() => setShowCreateModal(true)}
            className={isMobileLayout ? 'w-full' : ''}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{t('Buat Work Order Baru', 'New Work Order')}</span>
          </Button>
        )}
      </div>

      {/* Claymorphic Statistics Strip */}
      <section
        aria-label="Work order summary metrics"
        className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <StatCard
          label="Job Queue"
          value={metrics.queued}
          sublabel={`${metrics.outstanding} total outstanding`}
          icon={CircleDot}
          tone="info"
        />
        <StatCard
          label="In Progress"
          value={metrics.inProgress}
          sublabel="Active crew execution"
          icon={Wrench}
          tone="info"
        />
        <StatCard
          label="Waiting Part / Permit"
          value={metrics.waitingHold}
          sublabel={`${metrics.pendingApproval} pending approval`}
          icon={PackageSearch}
          tone="warning"
        />
        <StatCard
          label="Active Critical"
          value={metrics.critical}
          sublabel="Priority escalation"
          icon={AlertOctagon}
          tone="critical"
        />
      </section>

      {/* Operational View Tabs */}
      <div
        role="tablist"
        aria-label="Work order queue views"
        className="mb-4 flex flex-wrap items-center gap-2"
      >
        {VIEW_TABS.map((tabItem) => {
          const active = viewMode === tabItem.key;
          return (
            <button
              key={tabItem.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setViewMode(tabItem.key)}
              className={`rounded-ctrl px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'tactile-btn-primary'
                  : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              {tabItem.label}
            </button>
          );
        })}
      </div>

      {/* Dense Opaque Operational Queue Panel */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/50 px-4 py-3">
          <h2 className="text-sm font-semibold text-mc-text">
            {VIEW_TABS.find((tabItem) => tabItem.key === viewMode)?.label}
          </h2>
          <span className="font-mono text-xs font-semibold text-mc-text-secondary tabular-nums">
            {displayedTickets.length}{' '}
            {displayedTickets.length === 1 ? 'work order' : 'work orders'}
          </span>
        </div>

        {loadingTickets ? (
          <div className="p-8 text-center text-sm text-mc-text-secondary">
            Loading work orders...
          </div>
        ) : displayedTickets.length === 0 ? (
          <div className="p-8 text-center text-sm text-mc-text-secondary">
            No work orders in this queue view.
          </div>
        ) : (
          <div className="divide-y divide-mc-border">
            {displayedTickets.map((ticket) => {
              const isOverdue =
                Boolean(ticket.slaDueAt) &&
                OUTSTANDING_SET.has(ticket.status) &&
                new Date(ticket.slaDueAt!).getTime() < Date.now();
              return (
                <div
                  key={ticket.id}
                  className="px-4 py-4 transition-colors hover:bg-mc-secondary/40"
                >
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="min-w-0 flex-1 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-mc-accent tabular-nums">
                          {ticket.code}
                        </span>
                        <PriorityBadge priority={ticket.priority} />
                        <StatusBadge status={ticket.status} />
                        <WorkTypeBadge workType={ticket.workType} />
                        {isOverdue && (
                          <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 text-[11px] font-semibold text-status-critical">
                            SLA Overdue
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-semibold text-mc-text hover:text-mc-accent">
                        {ticket.title}
                      </h3>

                      <p className="line-clamp-2 text-sm text-mc-text-secondary">
                        {ticket.description}
                      </p>

                      {(ticket.holdReason || ticket.reworkReason) && (
                        <div className="rounded-ctrl border border-status-warning-border bg-status-warning-bg px-2.5 py-1.5 text-xs text-status-warning">
                          <strong>
                            {ticket.reworkReason ? 'Rework:' : 'Hold Reason:'}
                          </strong>{' '}
                          {ticket.reworkReason || ticket.holdReason}
                          {ticket.permitReference ? ` · Ref: ${ticket.permitReference}` : ''}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-mc-text-secondary">
                        {ticket.equipment && (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-mc-text">
                            <Cpu className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                            {ticket.equipment.assetCode} — {ticket.equipment.name}
                          </span>
                        )}
                        {ticket.siteArea && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                            {ticket.siteArea}
                          </span>
                        )}
                      </div>
                    </Link>

                    <div className="flex shrink-0 flex-row items-center justify-between gap-3 lg:flex-col lg:items-end lg:text-right">
                      <div className="space-y-1 text-xs text-mc-text-secondary">
                        <div>
                          Lead:{' '}
                          <strong className="font-semibold text-mc-text">
                            {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                          </strong>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums lg:justify-end">
                          <span title="Material items">
                            Mat: {ticket._count?.materials ?? 0}
                          </span>
                          <span
                            title="Manpower records"
                            className="inline-flex items-center gap-0.5"
                          >
                            <Users className="h-3 w-3" aria-hidden="true" />
                            {ticket._count?.manpower ?? 0}
                          </span>
                          <span
                            title="Work done steps"
                            className="inline-flex items-center gap-0.5"
                          >
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            {ticket._count?.workDone ?? 0}
                          </span>
                        </div>
                        {ticket.slaDueAt && (
                          <div className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            SLA {new Date(ticket.slaDueAt).toLocaleString()}
                          </div>
                        )}
                      </div>

                      {hasPermission(PERMISSIONS.TICKET_PRINT) && (
                        <Link
                          href={`/tickets/${ticket.id}/print`}
                          title="Open Printable Work Order Form"
                        >
                          <Button variant="secondary" size="sm" className="px-2.5 py-1 text-[11px]">
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Print WO</span>
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Selective Liquid Glass New Work Order Modal */}
      <GlassModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create FMS Work Order"
        subtitle="New ticket enters Job Queue with automatic SLA and equipment status tracking"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <div>
            <FieldLabel htmlFor="wo-title">Work Order Title*</FieldLabel>
            <TextInput
              id="wo-title"
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Excavator EX-201 hydraulic hose burst on boom cylinder"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="wo-eq">Equipment / Asset Unit</FieldLabel>
              <SelectInput
                id="wo-eq"
                value={equipmentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setEquipmentId(id);
                  const found = equipment.find((x) => x.id === id);
                  if (found) {
                    if (found.siteId) setSiteId(found.siteId);
                    if (found.departmentId) setDepartmentId(found.departmentId);
                  }
                }}
              >
                <option value="">— Optional / General Area —</option>
                {equipment.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.assetCode} — {eq.name} ({eq.status})
                  </option>
                ))}
              </SelectInput>
            </div>

            <div>
              <FieldLabel htmlFor="wo-cat">Category / Failure Mode</FieldLabel>
              <SelectInput
                id="wo-cat"
                value={categoryId}
                onChange={(e) => {
                  const id = e.target.value;
                  setCategoryId(id);
                  const found = categories.find((c) => c.id === id);
                  if (found) setWorkType(found.workType);
                }}
              >
                <option value="">— Select Category —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name} (SLA {c.defaultSlaHours}h)
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="wo-type">Work Type</FieldLabel>
              <SelectInput
                id="wo-type"
                value={workType}
                onChange={(e) => setWorkType(e.target.value as WorkType)}
              >
                {Object.values(WorkType).map((wt) => (
                  <option key={wt} value={wt}>
                    {wt}
                  </option>
                ))}
              </SelectInput>
            </div>

            <div>
              <FieldLabel htmlFor="wo-priority">Priority</FieldLabel>
              <SelectInput
                id="wo-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
              >
                {Object.values(TicketPriority).map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </SelectInput>
            </div>

            <div>
              <FieldLabel htmlFor="wo-site">Site</FieldLabel>
              <SelectInput
                id="wo-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
              >
                <option value="">— Select Site —</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="wo-dept">Department</FieldLabel>
              <SelectInput
                id="wo-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">— Select Department —</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="wo-area">Exact Location / Landmark</FieldLabel>
              <TextInput
                id="wo-area"
                type="text"
                value={siteArea}
                onChange={(e) => setSiteArea(e.target.value)}
                placeholder="e.g. Pit Sump Level 4 — East Bench"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="wo-desc">Operational Description &amp; Scope*</FieldLabel>
            <TextAreaInput
              id="wo-desc"
              required
              minLength={5}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe fault condition, safety isolation status, and work scope..."
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-3 py-2 text-xs font-medium text-status-critical"
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-mc-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Work Order'}
            </Button>
          </div>
        </form>
      </GlassModal>
    </AppShell>
  );
}
