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
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/40 bg-indigo-500/15 text-indigo-300">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Operational Audit Log</h1>
          <p className="text-sm text-slate-400">
            Immutable record of ticket, employee, organization, RBAC, and access events
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a]">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading audit trail...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No audit entries recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/80 uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-900/50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-amber-300">
                      {entry.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {entry.actor ? (
                        <div className="flex items-center gap-2">
                          <span className="text-slate-200">{entry.actor.fullName}</span>
                          <RoleBadge role={entry.actor.role} />
                        </div>
                      ) : (
                        <span className="text-slate-500">System</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-300">
                      {entry.entityType}
                    </td>
                    <td className="max-w-md truncate px-4 py-3 font-mono text-[11px] text-slate-400">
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
