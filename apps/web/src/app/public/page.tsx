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
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/15 text-sky-300">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">
              MineColabs — Public / Guest Board
            </h1>
            <p className="text-sm text-slate-400">
              Ringkasan organisasi dan status operasional hanya-baca (akses publik / Guest)
            </p>
          </div>
        </div>

        <Link
          href="/login"
          className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-200 hover:border-amber-500/50 hover:text-white"
        >
          Masuk dengan Akun Operasional
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-8 text-center text-sm text-slate-400">
          Memuat ringkasan publik...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Organization KPIs */}
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Ringkasan Organisasi
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Site Aktif</span>
                  <MapPin className="h-4 w-4 text-amber-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.organization.activeSites}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Departemen</span>
                  <Building2 className="h-4 w-4 text-sky-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.organization.activeDepartments}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Section / Crew</span>
                  <Layers className="h-4 w-4 text-indigo-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.organization.activeSections}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Karyawan Aktif</span>
                  <Users className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.organization.activeEmployees}
                </div>
              </div>
            </div>
          </div>

          {/* Operations Summary */}
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Status Operasional Tiket
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Open</span>
                  <Clock className="h-4 w-4 text-sky-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.operations.openTickets}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>In Progress</span>
                  <Clock className="h-4 w-4 text-amber-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.operations.inProgressTickets}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Pending Approval</span>
                  <CheckCircle2 className="h-4 w-4 text-purple-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-white">
                  {data.operations.pendingApprovalTickets}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Critical Aktif</span>
                  <AlertTriangle className="h-4 w-4 text-red-400" />
                </div>
                <div className="mt-2 text-2xl font-bold text-red-300">
                  {data.operations.activeCriticalTickets}
                </div>
              </div>
            </div>
          </div>

          {/* Department Directory Summary */}
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5">
            <h2 className="mb-4 text-sm font-semibold text-white">
              Direktori Departemen Aktif
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.organization.departments.map((dept) => (
                <div
                  key={dept.code}
                  className="rounded-lg border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div className="font-mono text-xs font-semibold text-amber-400">
                    {dept.code}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-white">{dept.name}</div>
                  {dept.siteName && (
                    <div className="mt-1 text-xs text-slate-400">{dept.siteName}</div>
                  )}
                  <div className="mt-3 flex gap-4 text-xs text-slate-300">
                    <span>{dept.sectionCount} Section</span>
                    <span>{dept.employeeCount} Personel</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 text-[11px] text-slate-500">
              Diperbarui: {new Date(data.generatedAt).toLocaleString()} · Data pribadi karyawan
              disembunyikan pada mode Public/Guest.
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
