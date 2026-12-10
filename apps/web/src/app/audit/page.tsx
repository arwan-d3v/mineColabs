'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuditLogDto, PERMISSIONS, SOCKET_EVENTS } from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { Panel } from '@/components/ui/Surface';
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
    <AppShell liveConnected={liveConnected} breadcrumb="Audit Trail">
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
          Operational Audit Trail
        </h1>
        <p className="mt-1 text-sm text-mc-text-secondary">
          Immutable log of ticket workflows, personnel updates, organizational changes, and RBAC governance
        </p>
      </div>

      {/* Dense Opaque Operational Table */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-mc-border bg-mc-secondary/45 px-4 py-3">
          <h2 className="text-sm font-semibold text-mc-text">Recent Audit Records</h2>
          <span className="font-mono text-xs font-semibold text-mc-text-secondary tabular-nums">
            {logs.length} events
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-mc-text-secondary">
            Loading audit records...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-mc-text-secondary">
            No audit events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Entity</th>
                  <th className="px-4 py-3 font-semibold">Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-mc-border">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-mc-secondary/35">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-mc-text-secondary tabular-nums">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-mc-accent">
                      {entry.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {entry.actor ? (
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-mc-text">
                            {entry.actor.fullName}
                          </span>
                          <RoleBadge role={entry.actor.role} />
                        </div>
                      ) : (
                        <span className="text-mc-text-secondary">System</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-mc-text-secondary">
                      {entry.entityType}
                    </td>
                    <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-mc-text-secondary">
                      {entry.metadata ? JSON.stringify(entry.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </AppShell>
  );
}
