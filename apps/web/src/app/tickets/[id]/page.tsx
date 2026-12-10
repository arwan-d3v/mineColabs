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
import { AppShell } from '@/components/navigation/AppShell';
import { PriorityBadge, RoleBadge, StatusBadge } from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { ClayCard, Panel } from '@/components/ui/Surface';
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
    <AppShell
      liveConnected={liveConnected}
      breadcrumb={ticket ? `Ticket ${ticket.code}` : 'Ticket Detail'}
    >
      <div className="mb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-mc-text-secondary transition hover:text-mc-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Operations Control Board
        </Link>
      </div>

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
          Loading ticket details...
        </Panel>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Primary Work Panel & Activity Timeline */}
          <div className="space-y-6 lg:col-span-2">
            <Panel className="p-6">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-mc-accent tabular-nums">
                  {ticket.code}
                </span>
                <PriorityBadge priority={ticket.priority} />
                <StatusBadge status={ticket.status} />
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-mc-text">
                {ticket.title}
              </h1>

              {ticket.siteArea && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-mc-text-secondary">
                  <MapPin className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                  {ticket.siteArea}
                </div>
              )}

              <div className="mt-4 border-t border-mc-border pt-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-mc-text">
                  {ticket.description}
                </p>
              </div>
            </Panel>

            {/* Maintenance Activity Records / Comments */}
            <Panel className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-mc-text">
                  Maintenance Activity &amp; Field Notes
                </h2>
                <span className="font-mono text-xs font-semibold text-mc-text-secondary tabular-nums">
                  {ticket.comments?.length ?? 0} entries
                </span>
              </div>

              <div className="mb-5 space-y-3">
                {ticket.comments && ticket.comments.length > 0 ? (
                  ticket.comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-card border border-mc-border bg-mc-secondary/45 p-3.5"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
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
                  <p className="text-xs text-mc-text-secondary">
                    No field activity recorded yet.
                  </p>
                )}
              </div>

              {canComment && (
                <form onSubmit={handleComment} className="flex gap-2">
                  <TextInput
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Record inspection note, repair step, or handover update..."
                    aria-label="Field activity note"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={busy || !commentBody.trim()}
                    className="shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Post</span>
                  </Button>
                </form>
              )}
            </Panel>
          </div>

          {/* Right Column: Tactile Workflow Controls & Metadata */}
          <div className="space-y-4">
            <ClayCard className="p-5">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
                Workflow Controls
              </h2>

              <div className="space-y-2.5">
                {canUpdate && ticket.status === TicketStatus.OPEN && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busy}
                    onClick={() => updateStatus(TicketStatus.IN_PROGRESS)}
                    className="w-full py-2"
                  >
                    Start Work (In Progress)
                  </Button>
                )}

                {canUpdate &&
                  (ticket.status === TicketStatus.OPEN ||
                    ticket.status === TicketStatus.IN_PROGRESS) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => updateStatus(TicketStatus.PENDING_APPROVAL)}
                      className="w-full py-2"
                    >
                      Submit for Supervisor Approval
                    </Button>
                  )}

                {canApprove &&
                  ticket.status !== TicketStatus.APPROVED &&
                  ticket.status !== TicketStatus.CLOSED && (
                    <Button
                      variant="success"
                      size="sm"
                      disabled={busy}
                      onClick={handleApprove}
                      className="w-full py-2"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Approve &amp; Mark Completed</span>
                    </Button>
                  )}

                {canClose && ticket.status !== TicketStatus.CLOSED && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy}
                    onClick={() => updateStatus(TicketStatus.CLOSED)}
                    className="w-full py-2"
                  >
                    Close Ticket
                  </Button>
                )}
              </div>
            </ClayCard>

            <Panel className="p-5 text-xs">
              <h2 className="mb-3 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-mc-text-secondary">
                <UserCheck className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
                Assignment &amp; Audit Metadata
              </h2>

              <div className="space-y-3">
                <div>
                  <FieldLabel htmlFor="ticket-assignee">Assigned Operator</FieldLabel>
                  {canAssign ? (
                    <SelectInput
                      id="ticket-assignee"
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
                  <div className="text-mc-text-secondary">Reported By</div>
                  <div className="mt-0.5 font-semibold text-mc-text">
                    {ticket.reporter.fullName}
                  </div>
                </div>

                {ticket.approver && (
                  <div>
                    <div className="text-mc-text-secondary">Approved By</div>
                    <div className="mt-0.5 font-semibold text-status-success">
                      {ticket.approver.fullName}
                    </div>
                    {ticket.approvedAt && (
                      <div className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                        {new Date(ticket.approvedAt).toLocaleString()}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-mc-text-secondary">Created Timestamp</div>
                  <div className="mt-0.5 font-mono text-mc-text tabular-nums">
                    {new Date(ticket.createdAt).toLocaleString()}
                  </div>
                </div>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </AppShell>
  );
}
