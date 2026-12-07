'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Clock, MapPin, Plus, X } from 'lucide-react';
import {
  PERMISSIONS,
  SOCKET_EVENTS,
  TicketDto,
  TicketPriority,
  TicketStatus,
} from '@minecolabs/shared';
import { AppShell } from '@/components/AppShell';
import { PriorityBadge, StatusBadge } from '@/components/StatusBadges';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { createRealtimeSocket } from '@/lib/socket';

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
      open: tickets.filter((t) => t.status === TicketStatus.OPEN).length,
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
      <div className="flex min-h-screen items-center justify-center bg-mc-bg text-sm text-mc-text-muted">
        Loading workspace...
      </div>
    );
  }

  return (
    <AppShell liveConnected={liveConnected}>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mc-text">Live Operations Board</h1>
          <p className="text-sm text-mc-text-muted">
            Real-time field tickets, assignments, and supervisor approvals
          </p>
        </div>

        {canCreateTickets && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-mc-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-mc-primary-hover"
          >
            <Plus className="h-4 w-4" />
            New Ticket
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
            <span>Open</span>
            <Clock className="h-4 w-4 text-mc-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold text-mc-deep">{metrics.open}</div>
        </div>
        <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
            <span>In Progress</span>
            <Clock className="h-4 w-4 text-blue-600 dark:text-palette-sky" />
          </div>
          <div className="mt-2 text-2xl font-bold text-mc-deep">{metrics.inProgress}</div>
        </div>
        <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
            <span>Pending Approval</span>
            <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-mc-deep">{metrics.pendingApproval}</div>
        </div>
        <div className="rounded-xl border border-red-200 bg-mc-surface p-4 shadow-sm dark:border-red-500/30">
          <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
            <span>Active Critical</span>
            <AlertTriangle className="h-4 w-4 text-red-500 dark:text-red-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-red-600 dark:text-red-300">
            {metrics.critical}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-2">
        {['ALL', ...Object.values(TicketStatus)].map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              statusFilter === status
                ? 'bg-mc-primary text-white shadow-sm'
                : 'border border-mc-border bg-mc-surface text-mc-text-secondary hover:border-mc-primary hover:bg-mc-hover hover:text-mc-deep'
            }`}
          >
            {status.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {/* Ticket List */}
      {loadingTickets ? (
        <div className="rounded-xl border border-mc-border bg-mc-surface p-8 text-center text-sm text-mc-text-muted shadow-sm">
          Loading tickets...
        </div>
      ) : filteredTickets.length === 0 ? (
        <div className="rounded-xl border border-mc-border bg-mc-surface p-8 text-center text-sm text-mc-text-muted shadow-sm">
          No tickets match the current filter.
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredTickets.map((ticket) => (
            <Link
              key={ticket.id}
              href={`/tickets/${ticket.id}`}
              className="block rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm transition hover:border-mc-primary hover:bg-mc-hover/60"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-mc-primary">
                      {ticket.code}
                    </span>
                    <PriorityBadge priority={ticket.priority} />
                    <StatusBadge status={ticket.status} />
                  </div>
                  <h2 className="text-base font-semibold text-mc-text">{ticket.title}</h2>
                  <p className="line-clamp-2 text-sm text-mc-text-secondary">
                    {ticket.description}
                  </p>
                </div>

                <div className="flex flex-col gap-1 text-xs text-mc-text-muted sm:items-end sm:text-right">
                  {ticket.siteArea && (
                    <span className="inline-flex items-center gap-1 font-medium text-mc-text-secondary">
                      <MapPin className="h-3.5 w-3.5 text-mc-primary" />
                      {ticket.siteArea}
                    </span>
                  )}
                  <span>
                    Assignee:{' '}
                    <strong className="font-semibold text-mc-text">
                      {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                    </strong>
                  </span>
                  <span className="text-[11px] text-mc-text-muted">
                    Updated {new Date(ticket.updatedAt).toLocaleString()}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* New Ticket Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-palette-navy/40 p-4 backdrop-blur-sm dark:bg-black/70">
          <div className="w-full max-w-lg rounded-2xl border border-mc-border bg-mc-surface p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-mc-deep">Create Operational Ticket</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-mc-text-muted hover:bg-mc-subtle hover:text-mc-deep"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-mc-text-secondary">
                  Title
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-mc-border bg-mc-bg px-3 py-2 text-sm text-mc-text focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                  placeholder="e.g. Crusher feeder hydraulic leak"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-mc-text-secondary">
                    Site Area / Location
                  </label>
                  <input
                    type="text"
                    value={siteArea}
                    onChange={(e) => setSiteArea(e.target.value)}
                    className="w-full rounded-lg border border-mc-border bg-mc-bg px-3 py-2 text-sm text-mc-text focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                    placeholder="e.g. Pit Sector B"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-mc-text-secondary">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full rounded-lg border border-mc-border bg-mc-bg px-3 py-2 text-sm text-mc-text focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                  >
                    {Object.values(TicketPriority).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-mc-text-secondary">
                  Description
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-mc-border bg-mc-bg px-3 py-2 text-sm text-mc-text focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                  placeholder="Describe observations, equipment ID, and immediate actions taken..."
                />
              </div>

              {formError && (
                <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-mc-border bg-mc-surface px-4 py-2 text-xs font-semibold text-mc-text-secondary hover:bg-mc-hover"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-mc-primary px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-mc-primary-hover disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Create Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
