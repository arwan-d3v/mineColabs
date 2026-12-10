'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertOctagon,
  CheckCircle2,
  CircleDot,
  Clock,
  MapPin,
  Plus,
  Wrench,
} from 'lucide-react';
import {
  PERMISSIONS,
  SOCKET_EVENTS,
  TicketDto,
  TicketPriority,
  TicketStatus,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import { PriorityBadge, StatusBadge } from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import {
  FieldLabel,
  SelectInput,
  TextAreaInput,
  TextInput,
} from '@/components/ui/FormControls';
import { GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { createRealtimeSocket } from '@/lib/socket';

const FILTER_LABELS: Record<string, string> = {
  ALL: 'All Tickets',
  [TicketStatus.OPEN]: 'Outstanding',
  [TicketStatus.IN_PROGRESS]: 'In Progress',
  [TicketStatus.PENDING_APPROVAL]: 'Pending Approval',
  [TicketStatus.APPROVED]: 'Completed',
  [TicketStatus.CLOSED]: 'Closed',
};

export default function DashboardPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const router = useRouter();

  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [liveConnected, setLiveConnected] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [siteArea, setSiteArea] = useState('');
  const [priority, setPriority] = useState<TicketPriority>(TicketPriority.MEDIUM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canReadTickets = hasPermission(PERMISSIONS.TICKET_READ);
  const canCreateTickets = hasPermission(PERMISSIONS.TICKET_CREATE);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!canReadTickets) {
        router.replace('/public');
      }
    }
  }, [isLoading, user, canReadTickets, router]);

  const loadTickets = useCallback(async () => {
    try {
      const data = await apiFetch<TicketDto[]>('/tickets');
      setTickets(data);
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    if (!user || !canReadTickets) return;
    loadTickets();

    const socket = createRealtimeSocket();
    if (!socket) return;

    const upsertTicket = (incoming: TicketDto) => {
      setTickets((prev) => {
        const idx = prev.findIndex((t) => t.id === incoming.id);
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
      socket.disconnect();
    };
  }, [user, canReadTickets, loadTickets]);

  const metrics = useMemo(() => {
    return {
      outstanding: tickets.filter((t) => t.status === TicketStatus.OPEN).length,
      inProgress: tickets.filter((t) => t.status === TicketStatus.IN_PROGRESS).length,
      pendingApproval: tickets.filter((t) => t.status === TicketStatus.PENDING_APPROVAL).length,
      critical: tickets.filter(
        (t) =>
          t.priority === TicketPriority.CRITICAL &&
          t.status !== TicketStatus.CLOSED,
      ).length,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    if (statusFilter === 'ALL') return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  const handleCreateTicket = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch<TicketDto>('/tickets', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          siteArea: siteArea || undefined,
          priority,
        }),
      });
      setTitle('');
      setDescription('');
      setSiteArea('');
      setPriority(TicketPriority.MEDIUM);
      setShowCreateModal(false);
      await loadTickets();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create ticket');
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading || !user || !canReadTickets) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mc-bg text-sm text-mc-text-secondary">
        Loading operational workspace...
      </div>
    );
  }

  return (
    <AppShell liveConnected={liveConnected} breadcrumb="FMS Tickets">
      {/* Page Heading (28-32px hierarchy) */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            Operations Control Board
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            Live FMS work tickets, field assignments, and supervisor approval queue
          </p>
        </div>

        {canCreateTickets && (
          <Button variant="primary" onClick={() => setShowCreateModal(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New FMS Ticket</span>
          </Button>
        )}
      </div>

      {/* Claymorphic Statistics Strip */}
      <section aria-label="Ticket summary statistics" className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Outstanding"
          value={metrics.outstanding}
          sublabel="Awaiting dispatch"
          icon={CircleDot}
          tone="info"
        />
        <StatCard
          label="In Progress"
          value={metrics.inProgress}
          sublabel="Active field execution"
          icon={Wrench}
          tone="warning"
        />
        <StatCard
          label="Pending Approval"
          value={metrics.pendingApproval}
          sublabel="Supervisor sign-off"
          icon={CheckCircle2}
          tone="info"
        />
        <StatCard
          label="Active Critical"
          value={metrics.critical}
          sublabel="High-priority alerts"
          icon={AlertOctagon}
          tone="critical"
        />
      </section>

      {/* Filter Bar (6px tactile controls, non-pill) */}
      <div
        role="tablist"
        aria-label="Filter tickets by status"
        className="mb-4 flex flex-wrap items-center gap-2"
      >
        {['ALL', ...Object.values(TicketStatus)].map((status) => {
          const active = statusFilter === status;
          return (
            <button
              key={status}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(status)}
              className={`rounded-ctrl px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'tactile-btn-primary'
                  : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              {FILTER_LABELS[status] ?? status}
            </button>
          );
        })}
      </div>

      {/* Dense Opaque Operational Ticket Panel (Never Liquid Glass) */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/50 px-4 py-3">
          <h2 className="text-sm font-semibold text-mc-text">
            Ticket Queue
          </h2>
          <span className="font-mono text-xs font-semibold text-mc-text-secondary tabular-nums">
            {filteredTickets.length} {filteredTickets.length === 1 ? 'record' : 'records'}
          </span>
        </div>

        {loadingTickets ? (
          <div className="p-8 text-center text-sm text-mc-text-secondary">
            Loading operational tickets...
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="p-8 text-center text-sm text-mc-text-secondary">
            No tickets match the selected status filter.
          </div>
        ) : (
          <div className="divide-y divide-mc-border">
            {filteredTickets.map((ticket) => (
              <Link
                key={ticket.id}
                href={`/tickets/${ticket.id}`}
                className="block px-4 py-4 transition-colors hover:bg-mc-secondary/45"
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-mc-accent tabular-nums">
                        {ticket.code}
                      </span>
                      <PriorityBadge priority={ticket.priority} />
                      <StatusBadge status={ticket.status} />
                    </div>
                    <h3 className="text-base font-semibold text-mc-text">
                      {ticket.title}
                    </h3>
                    <p className="line-clamp-2 text-sm text-mc-text-secondary">
                      {ticket.description}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1 text-xs text-mc-text-secondary sm:items-end sm:text-right">
                    {ticket.siteArea && (
                      <span className="inline-flex items-center gap-1 font-medium text-mc-text">
                        <MapPin className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                        {ticket.siteArea}
                      </span>
                    )}
                    <span>
                      Assignee:{' '}
                      <strong className="font-semibold text-mc-text">
                        {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {new Date(ticket.updatedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      {/* Selective Liquid Glass Modal Overlay */}
      <GlassModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create FMS Operational Ticket"
        subtitle="Log equipment anomaly, maintenance work, or field escalation"
      >
        <form onSubmit={handleCreateTicket} className="space-y-4">
          <div>
            <FieldLabel htmlFor="ticket-title">Ticket Title</FieldLabel>
            <TextInput
              id="ticket-title"
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Crusher feeder hydraulic leak"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="ticket-area">Site Area / Equipment</FieldLabel>
              <TextInput
                id="ticket-area"
                type="text"
                value={siteArea}
                onChange={(e) => setSiteArea(e.target.value)}
                placeholder="e.g. Pit Sector B — EX-201"
              />
            </div>

            <div>
              <FieldLabel htmlFor="ticket-priority">Priority Level</FieldLabel>
              <SelectInput
                id="ticket-priority"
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
          </div>

          <div>
            <FieldLabel htmlFor="ticket-desc">Operational Description</FieldLabel>
            <TextAreaInput
              id="ticket-desc"
              required
              minLength={5}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe fault observations, unit condition, and safety notes..."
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
              {submitting ? 'Submitting...' : 'Create Ticket'}
            </Button>
          </div>
        </form>
      </GlassModal>
    </AppShell>
  );
}
