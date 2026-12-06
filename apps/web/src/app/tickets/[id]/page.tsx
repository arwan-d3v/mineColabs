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
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Operations Board
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {!ticket ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-8 text-center text-sm text-slate-400">
          Loading ticket details...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Main details & comments */}
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-6">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-amber-400">
                  {ticket.code}
                </span>
                <PriorityBadge priority={ticket.priority} />
                <StatusBadge status={ticket.status} />
              </div>

              <h1 className="text-xl font-bold text-white">{ticket.title}</h1>
              {ticket.siteArea && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-300">
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  {ticket.siteArea}
                </div>
              )}

              <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                {ticket.description}
              </p>
            </div>

            {/* Comments */}
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-6">
              <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-400">
                Field Notes &amp; Updates ({ticket.comments?.length ?? 0})
              </h2>

              <div className="mb-5 space-y-3">
                {ticket.comments && ticket.comments.length > 0 ? (
                  ticket.comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">
                            {c.author.fullName}
                          </span>
                          <RoleBadge role={c.author.role} />
                        </div>
                        <span className="text-[11px] text-slate-500">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300">{c.body}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500">No field notes yet.</p>
                )}
              </div>

              {canComment && (
                <form onSubmit={handleComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Add an operational update or inspection note..."
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || !commentBody.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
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
            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Workflow Actions
              </h2>

              <div className="space-y-2">
                {canUpdate && ticket.status === TicketStatus.OPEN && (
                  <button
                    disabled={busy}
                    onClick={() => updateStatus(TicketStatus.IN_PROGRESS)}
                    className="w-full rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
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
                      className="w-full rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-2 text-xs font-semibold text-purple-300 hover:bg-purple-500/25"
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
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Approve Ticket
                    </button>
                  )}

                {canClose && ticket.status !== TicketStatus.CLOSED && (
                  <button
                    disabled={busy}
                    onClick={() => updateStatus(TicketStatus.CLOSED)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Close Ticket
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5 text-xs">
              <h2 className="mb-3 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
                <UserCheck className="h-3.5 w-3.5" />
                Assignment &amp; Metadata
              </h2>

              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-slate-400">Assignee</label>
                  {canAssign ? (
                    <select
                      disabled={busy}
                      value={ticket.assignee?.id ?? ''}
                      onChange={(e) => handleAssign(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.role})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="font-medium text-slate-200">
                      {ticket.assignee ? ticket.assignee.fullName : 'Unassigned'}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-slate-400">Reported By</div>
                  <div className="font-medium text-slate-200">
                    {ticket.reporter.fullName}
                  </div>
                </div>

                {ticket.approver && (
                  <div>
                    <div className="text-slate-400">Approved By</div>
                    <div className="font-medium text-emerald-300">
                      {ticket.approver.fullName}
                    </div>
                    {ticket.approvedAt && (
                      <div className="text-[11px] text-slate-500">
                        {new Date(ticket.approvedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-slate-400">Created</div>
                  <div className="text-slate-300">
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
