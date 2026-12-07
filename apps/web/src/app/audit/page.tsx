'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { AuditLogDto, PERMISSIONS, SOCKET_EVENTS } from '@minecolabs/shared';
import { AppShell } from '@/components/AppShell';
import { RoleBadge } from '@/components/StatusBadges';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { createRealtimeSocket } from '@/lib/socket';

export default function AuditLogPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const router = useRouter();
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveConnected, setLiveConnected] = useState(false);

  const canReadAudit = hasPermission(PERMISSIONS.AUDIT_READ);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!canReadAudit) {
        router.replace('/');
      }
    }
  }, [isLoading, user, canReadAudit, router]);

  useEffect(() => {
    if (!user || !canReadAudit) return;

    apiFetch<AuditLogDto[]>('/audit?limit=100')
      .then((data) => setLogs(data))
      .finally(() => setLoading(false));

    const socket = createRealtimeSocket();
    if (!socket) return;

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on(SOCKET_EVENTS.AUDIT_LOGGED, (entry: AuditLogDto) => {
      setLogs((prev) => [entry, ...prev].slice(0, 100));
    });

    return () => {
      socket.disconnect();
    };
  }, [user, canReadAudit]);

  if (isLoading || !user || !canReadAudit) return null;

  return (
    <AppShell liveConnected={liveConnected}>
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-mc-soft text-mc-deep ring-1 ring-mc-border">
          <ShieldCheck className="h-5 w-5 text-mc-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-mc-text">Operational Audit Log</h1>
          <p className="text-sm text-mc-text-muted">
            Immutable record of ticket, employee, organization, RBAC, and access events
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-mc-border bg-mc-surface shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-mc-text-muted">Loading audit trail...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-mc-text-muted">No audit entries recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-mc-border bg-mc-subtle/70 uppercase tracking-wider text-mc-deep">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Entity</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mc-border/60">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-mc-hover/60">
                    <td className="whitespace-nowrap px-4 py-3 text-mc-text-muted">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-mc-primary">
                      {entry.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {entry.actor ? (
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-mc-text">{entry.actor.fullName}</span>
                          <RoleBadge role={entry.actor.role} />
                        </div>
                      ) : (
                        <span className="text-mc-text-muted">System</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-mc-text-secondary">
                      {entry.entityType}
                    </td>
                    <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-mc-text-muted">
                      {entry.metadata ? JSON.stringify(entry.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
