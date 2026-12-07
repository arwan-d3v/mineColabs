'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  Layers,
  MapPin,
  Users,
} from 'lucide-react';
import { PublicOverviewDto } from '@minecolabs/shared';
import { AppShell } from '@/components/AppShell';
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
    <AppShell>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-mc-soft text-mc-deep ring-1 ring-mc-border">
            <Globe className="h-5 w-5 text-mc-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-mc-text">
              MineColabs — Public / Guest Board
            </h1>
            <p className="text-sm text-mc-text-muted">
              Ringkasan organisasi dan status operasional hanya-baca (akses publik / Guest)
            </p>
          </div>
        </div>

        <Link
          href="/login"
          className="inline-flex items-center justify-center rounded-lg bg-mc-primary px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-mc-primary-hover"
        >
          Masuk dengan Akun Operasional
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-xl border border-mc-border bg-mc-surface p-8 text-center text-sm text-mc-text-muted shadow-sm">
          Memuat ringkasan publik...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Organization KPIs */}
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-muted">
              Ringkasan Organisasi
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Site Aktif</span>
                  <MapPin className="h-4 w-4 text-mc-primary" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-deep">
                  {data.organization.activeSites}
                </div>
              </div>
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Departemen</span>
                  <Building2 className="h-4 w-4 text-mc-primary" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-deep">
                  {data.organization.activeDepartments}
                </div>
              </div>
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Section / Crew</span>
                  <Layers className="h-4 w-4 text-mc-primary" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-deep">
                  {data.organization.activeSections}
                </div>
              </div>
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Karyawan Aktif</span>
                  <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-deep">
                  {data.organization.activeEmployees}
                </div>
              </div>
            </div>
          </div>

          {/* Operations Summary */}
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-mc-text-muted">
              Status Operasional Tiket
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Open</span>
                  <Clock className="h-4 w-4 text-mc-primary" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-text">
                  {data.operations.openTickets}
                </div>
              </div>
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>In Progress</span>
                  <Clock className="h-4 w-4 text-blue-600 dark:text-palette-sky" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-text">
                  {data.operations.inProgressTickets}
                </div>
              </div>
              <div className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Pending Approval</span>
                  <CheckCircle2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-mc-text">
                  {data.operations.pendingApprovalTickets}
                </div>
              </div>
              <div className="rounded-xl border border-red-200 bg-mc-surface p-4 shadow-sm dark:border-red-500/30">
                <div className="flex items-center justify-between text-xs font-medium text-mc-text-secondary">
                  <span>Critical Aktif</span>
                  <AlertTriangle className="h-4 w-4 text-red-500 dark:text-red-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-red-600 dark:text-red-300">
                  {data.operations.activeCriticalTickets}
                </div>
              </div>
            </div>
          </div>

          {/* Department Directory Summary */}
          <div className="rounded-xl border border-mc-border bg-mc-surface p-5 shadow-sm">
            <h2 className="mb-4 text-sm font-bold text-mc-deep">
              Direktori Departemen Aktif
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.organization.departments.map((dept) => (
                <div
                  key={dept.code}
                  className="rounded-xl border border-mc-border bg-mc-subtle/40 p-4 transition hover:border-mc-primary"
                >
                  <div className="font-mono text-xs font-bold text-mc-primary">
                    {dept.code}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-mc-text">
                    {dept.name}
                  </div>
                  {dept.siteName && (
                    <div className="mt-1 text-xs text-mc-text-muted">{dept.siteName}</div>
                  )}
                  <div className="mt-3 flex gap-4 text-xs font-medium text-mc-text-secondary">
                    <span>{dept.sectionCount} Section</span>
                    <span>{dept.employeeCount} Personel</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 text-[11px] text-mc-text-muted">
              Diperbarui: {new Date(data.generatedAt).toLocaleString()} · Data pribadi
              karyawan disembunyikan pada mode Public/Guest.
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
