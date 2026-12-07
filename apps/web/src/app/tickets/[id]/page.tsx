'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, MapPin, Send, UserCheck } from 'lucide-react';
import {
  PERMISSIONS,
  SOCKET_EVENTS,
  TicketDto,
  TicketStatus,
  UserSummary,
} from '@minecolabs/shared';
import { AppShell } from '@/components/AppShell';
import { PriorityBadge, RoleBadge, StatusBadge } from '@/components/StatusBadges';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { createRealtimeSocket } from '@/lib/socket';

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading, hasPermission } = useAuth();

  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canAssign = hasPermission(PERMISSIONS.TICKET_ASSIGN);
  const canApprove = hasPermission(PERMISSIONS.TICKET_APPROVE);
  const canClose = hasPermission(PERMISSIONS.TICKET_CLOSE);
  const canUpdate = hasPermission(PERMISSIONS.TICKET_UPDATE);
  const canComment = hasPermission(PERMISSIONS.TICKET_COMMENT);

  const loadData = useCallback(async () => {
    if (!params.id) return;
    try {
      const [t, u] = await Promise.all([
        apiFetch<TicketDto>(`/tickets/${params.id}`),
        apiFetch<UserSummary[]>('/users').catch(() => [] as UserSummary[]),
      ]);
      setTicket(t);
      setUsers(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ticket');
    }
  }, [params.id]);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    loadData();

    const socket = createRealtimeSocket();
    if (!socket) return;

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
      socket.disconnect();
    };
  }, [user, params.id, loadData]);

  const updateStatus = async (status: TicketStatus) => {
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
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

  const handleApprove = async () => {
    if (!ticket) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/tickets/${ticket.id}/approve`, { method: 'POST' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    } finally {
      setBusy(false);
    }
  };

  const handleComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!ticket || !commentBody.trim()) return;
    setBusy(true);
    try {
      await apiFetch(`/tickets/${ticket.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentBody }),
      });
      setCommentBody('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post comment');
    } finally {
      setBusy(false);
    }
  };

  if (isLoading || !user) return null;

  return (
    <AppShell liveConnected={liveConnected}>
      <div className="mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-mc-text-secondary hover:text-mc-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Operations Board
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
          {error}
        </div>
      )}

      {!ticket ? (
        <div className="rounded-xl border border-mc-border bg-mc-surface p-8 text-center text-sm text-mc-text-muted shadow-sm">
          Loading ticket details...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main details & comments */}
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-xl border border-mc-border bg-mc-surface p-6 shadow-sm">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-mc-primary">
                  {ticket.code}
                </span>
                <PriorityBadge priority={ticket.priority} />
                <StatusBadge status={ticket.status} />
              </div>

              <h1 className="text-xl font-bold text-mc-text">{ticket.title}</h1>
              {ticket.siteArea && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-mc-text-secondary">
                  <MapPin className="h-3.5 w-3.5 text-mc-primary" />
                  {ticket.siteArea}
                </div>
              )}

              <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-mc-text-secondary">
                {ticket.description}
              </p>
            </div>

            {/* Comments */}
            <div className="rounded-xl border border-mc-border bg-mc-surface p-6 shadow-sm">
              <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-mc-text-muted">
                Field Notes &amp; Updates ({ticket.comments?.length ?? 0})
              </h2>

              <div className="mb-5 space-y-3">
                {ticket.comments && ticket.comments.length > 0 ? (
                  ticket.comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-mc-border bg-mc-subtle/40 p-3.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-mc-text">
                            {c.author.fullName}
                          </span>
                          <RoleBadge role={c.author.role} />
                        </div>
                        <span className="text-[11px] text-mc-text-muted">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-mc-text-secondary">{c.body}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-mc-text-muted">No field notes yet.</p>
                )}
              </div>

              {canComment && (
                <form onSubmit={handleComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Add an operational update or inspection note..."
                    className="flex-1 rounded-lg border border-mc-border bg-mc-bg px-3.5 py-2 text-sm text-mc-text placeholder-mc-text-muted focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                  />
                  <button
                    type="submit"
                    disabled={busy || !commentBody.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-mc-primary px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-mc-primary-hover disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Post
                  </button>
                </form>
              )}
            </div>
          </div>

          {/* Workflow sidebar */}
          <div className="space-y-4">
            <div className="rounded-xl border border-mc-border bg-mc-surface p-5 shadow-sm">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-mc-text-muted">
                Workflow Actions
              </h2>

              <div className="space-y-2">
                {canUpdate && ticket.status === TicketStatus.OPEN && (
                  <button
                    disabled={busy}
                    onClick={() => updateStatus(TicketStatus.IN_PROGRESS)}
                    className="w-full rounded-lg border border-mc-border-strong bg-mc-soft px-3 py-2 text-xs font-semibold text-mc-deep transition hover:bg-mc-primary hover:text-white"
                  >
                    Start Work (In Progress)
                  </button>
                )}

                {canUpdate &&
                  (ticket.status === TicketStatus.OPEN ||
                    ticket.status === TicketStatus.IN_PROGRESS) && (
                    <button
                      disabled={busy}
                      onClick={() => updateStatus(TicketStatus.PENDING_APPROVAL)}
                      className="w-full rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/30"
                    >
                      Submit for Supervisor Approval
                    </button>
                  )}

                {canApprove &&
                  ticket.status !== TicketStatus.APPROVED &&
                  ticket.status !== TicketStatus.CLOSED && (
                    <button
                      disabled={busy}
                      onClick={handleApprove}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Ticket
                    </button>
                  )}

                {canClose && ticket.status !== TicketStatus.CLOSED && (
                  <button
                    disabled={busy}
                    onClick={() => updateStatus(TicketStatus.CLOSED)}
                    className="w-full rounded-lg border border-mc-border bg-mc-subtle/50 px-3 py-2 text-xs font-semibold text-mc-text-secondary transition hover:border-mc-primary hover:bg-mc-hover hover:text-mc-deep"
                  >
                    Close Ticket
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-mc-border bg-mc-surface p-5 text-xs shadow-sm">
              <h2 className="mb-3 flex items-center gap-1.5 font-bold uppercase tracking-wider text-mc-text-muted">
                <UserCheck className="h-3.5 w-3.5 text-mc-primary" />
                Assignment &amp; Metadata
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block font-medium text-mc-text-muted">Assignee</label>
                  {canAssign ? (
                    <select
                      disabled={busy}
                      value={ticket.assignee?.id ?? ''}
                      onChange={(e) => handleAssign(e.target.value)}
                      className="w-full rounded-lg border border-mc-border bg-mc-bg px-2.5 py-2 text-xs text-mc-text focus:border-mc-primary focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.role})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="font-semibold text-mc-text">
                      {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-mc-text-muted">Reported By</div>
                  <div className="font-semibold text-mc-text">
                    {ticket.reporter.fullName}
                  </div>
                </div>

                {ticket.approver && (
                  <div>
                    <div className="text-mc-text-muted">Approved By</div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                      {ticket.approver.fullName}
                    </div>
                    {ticket.approvedAt && (
                      <div className="text-[11px] text-mc-text-muted">
                        {new Date(ticket.approvedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-mc-text-muted">Created</div>
                  <div className="text-mc-text-secondary">
                    {new Date(ticket.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
