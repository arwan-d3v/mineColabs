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
      <div className="flex min-h-screen items-center justify-center bg-[#090d16] text-sm text-slate-400">
        Loading workspace...
      </div>
    );
  }

  return (
    <AppShell liveConnected={liveConnected}>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">Live Operations Board</h1>
          <p className="text-sm text-slate-400">
            Real-time field tickets, assignments, and supervisor approvals
          </p>
        </div>

        {canCreateTickets && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            New Ticket
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Open</span>
            <Clock className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{metrics.open}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>In Progress</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{metrics.inProgress}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Pending Approval</span>
            <CheckCircle2 className="h-4 w-4 text-purple-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">{metrics.pendingApproval}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Critical</span>
            <AlertTriangle className="h-4 w-4 text-red-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-red-300">{metrics.critical}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-2">
        {['ALL', ...Object.values(TicketStatus)].map((status) => (
          <button
            key={status}
            onClick={() => setStatusFilter(status)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              statusFilter === status
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            {status.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      {/* Ticket List */}
      {loadingTickets ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-8 text-center text-sm text-slate-400">
          Loading tickets...
        </div>
      ) : filteredTickets.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-8 text-center text-sm text-slate-400">
          No tickets match the current filter.
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredTickets.map((ticket) => (
            <Link
              key={ticket.id}
              href={`/tickets/${ticket.id}`}
              className="block rounded-xl border border-slate-800 bg-[#0f172a] p-4 transition hover:border-amber-500/40 hover:bg-slate-900/90"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-amber-400">
                      {ticket.code}
                    </span>
                    <PriorityBadge priority={ticket.priority} />
                    <StatusBadge status={ticket.status} />
                  </div>
                  <h2 className="text-base font-semibold text-white">{ticket.title}</h2>
                  <p className="line-clamp-2 text-sm text-slate-400">
                    {ticket.description}
                  </p>
                </div>

                <div className="flex flex-col gap-1 text-xs text-slate-400 sm:items-end sm:text-right">
                  {ticket.siteArea && (
                    <span className="inline-flex items-center gap-1 text-slate-300">
                      <MapPin className="h-3.5 w-3.5 text-amber-400" />
                      {ticket.siteArea}
                    </span>
                  )}
                  <span>
                    Assignee:{' '}
                    <strong className="font-medium text-slate-200">
                      {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                    </strong>
                  </span>
                  <span className="text-[11px] text-slate-500">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-[#0f172a] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">Create Operational Ticket</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Title</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  placeholder="e.g. Crusher feeder hydraulic leak"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Site Area / Location
                  </label>
                  <input
                    type="text"
                    value={siteArea}
                    onChange={(e) => setSiteArea(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                    placeholder="e.g. Pit Sector B"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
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
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Description
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                  placeholder="Describe observations, equipment ID, and immediate actions taken..."
                />
              </div>

              {formError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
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
