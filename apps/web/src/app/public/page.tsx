'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  Building2,
  CheckCircle2,
  CircleDot,
  Layers,
  MapPin,
  Users,
  Wrench,
} from 'lucide-react';
import { PublicOverviewDto } from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { StatCard } from '@/components/data/StatCard';
import { Button } from '@/components/ui/Button';
import { Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';

export default function PublicOverviewPage() {
  const [data, setData] = useState<PublicOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<PublicOverviewDto>('/public/overview', {}, false)
      .then((res) => setData(res))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load public overview'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell breadcrumb="Public Board">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            Public / Guest Operational Overview
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            Read-only site organization summary and live ticket metrics (no personal PII exposed)
          </p>
        </div>

        <Link href="/login">
          <Button variant="primary" size="sm">
            Operator Sign In
          </Button>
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

      {loading || !data ? (
        <Panel className="p-8 text-center text-sm text-mc-text-secondary">
          Loading public operational overview...
        </Panel>
      ) : (
        <div className="space-y-6">
          {/* Organization Statistics */}
          <section aria-label="Organization summary">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              Organization Summary
            </h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard
                label="Active Sites"
                value={data.organization.activeSites}
                icon={MapPin}
                tone="info"
              />
              <StatCard
                label="Departments"
                value={data.organization.activeDepartments}
                icon={Building2}
                tone="info"
              />
              <StatCard
                label="Sections / Crews"
                value={data.organization.activeSections}
                icon={Layers}
                tone="neutral"
              />
              <StatCard
                label="Active Personnel"
                value={data.organization.activeEmployees}
                icon={Users}
                tone="success"
              />
            </div>
          </section>

          {/* Operations Summary */}
          <section aria-label="Ticket status overview">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-secondary">
              FMS Operations Status
            </h2>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard
                label="Job Queue"
                value={data.operations.queuedTickets ?? data.operations.openTickets}
                icon={CircleDot}
                tone="info"
              />
              <StatCard
                label="In Progress"
                value={data.operations.inProgressTickets}
                icon={Wrench}
                tone="info"
              />
              <StatCard
                label="Waiting Part / Permit"
                value={data.operations.waitingHoldTickets ?? 0}
                sublabel={`${data.operations.pendingApprovalTickets} pending approval`}
                icon={CheckCircle2}
                tone="warning"
              />
              <StatCard
                label="Active Critical"
                value={data.operations.activeCriticalTickets}
                icon={AlertOctagon}
                tone="critical"
              />
            </div>
          </section>

          {/* Department Directory Panel */}
          <Panel className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-mc-text">
                Active Department Directory
              </h2>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                Updated {new Date(data.generatedAt).toLocaleString()}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.organization.departments.map((dept) => (
                <div
                  key={dept.code}
                  className="rounded-card border border-mc-border bg-mc-secondary/45 p-4"
                >
                  <div className="font-mono text-xs font-bold text-mc-accent">
                    {dept.code}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-mc-text">
                    {dept.name}
                  </div>
                  {dept.siteName && (
                    <div className="mt-1 text-xs text-mc-text-secondary">
                      {dept.siteName}
                    </div>
                  )}
                  <div className="mt-3 flex gap-4 font-mono text-xs font-medium text-mc-text-secondary tabular-nums">
                    <span>{dept.sectionCount} sections</span>
                    <span>{dept.employeeCount} personnel</span>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}
    </AppShell>
  );
}
