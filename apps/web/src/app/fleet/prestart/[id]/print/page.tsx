'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Printer, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  PrestartCheckResult,
  PrestartInspectionDto,
  PrestartOverallStatus,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function PrintPrestartPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [inspection, setInspection] = useState<PrestartInspectionDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !user) router.replace('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !params.id) return;
    apiFetch<PrestartInspectionDto>(`/fleet/prestarts/${params.id}`)
      .then((data) => setInspection(data))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load P2H form'),
      );
  }, [user, params.id]);

  if (isLoading || !user) return null;

  return (
    <div className="min-h-screen bg-[#E9EEF4] px-4 py-6 text-[#0F172A] print:bg-white print:p-0">
      {/* Screen-only toolbar */}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-panel border border-[#DCE3EB] bg-white px-4 py-3 shadow-sm">
        <Link
          href="/fleet"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172333] hover:text-[#2478D4]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Kembali ke Fleet &amp; P2H</span>
        </Link>
        <Button variant="primary" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Print / Save PDF (A4)</span>
        </Button>
      </div>

      {error && (
        <div className="mx-auto max-w-[210mm] rounded-card border border-red-300 bg-red-50 p-4 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {!inspection ? (
        <div className="mx-auto max-w-[210mm] rounded-card bg-white p-8 text-center text-sm text-slate-500">
          Memuat formulir P2H…
        </div>
      ) : (
        <article className="mx-auto max-w-[210mm] rounded-card border border-slate-300 bg-white p-6 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
          {/* Header */}
          <header className="flex items-start justify-between gap-4 border-b-2 border-[#172333] pb-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#2478D4]">
                MineColabs Mining Operations · HSE &amp; Fleet Control
              </div>
              <h1 className="mt-0.5 text-xl font-bold uppercase tracking-tight text-[#0F172A]">
                Formulir Pemeriksaan Harian Sarana (P2H)
              </h1>
              <div className="mt-1 font-mono text-xs text-slate-600">
                No. P2H: <strong>{inspection.code}</strong> · Template:{' '}
                {inspection.template?.code ?? 'STD'}
              </div>
            </div>

            <div
              className={`rounded border-2 px-3 py-2 text-right font-mono text-xs font-bold ${
                inspection.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO
                  ? 'border-red-700 bg-red-50 text-red-800'
                  : inspection.overallStatus === PrestartOverallStatus.PASS_WITH_MINOR
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-emerald-700 bg-emerald-50 text-emerald-800'
              }`}
            >
              <div className="flex items-center justify-end gap-1.5">
                {inspection.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO ? (
                  <ShieldAlert className="h-4 w-4" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>
                  {inspection.overallStatus === PrestartOverallStatus.GROUNDED_NO_GO
                    ? 'GROUNDED — DO NOT OPERATE'
                    : inspection.overallStatus === PrestartOverallStatus.PASS_WITH_MINOR
                      ? 'PASS WITH MINOR NOTES'
                      : 'PASS — READY TO OPERATE'}
                </span>
              </div>
              <div className="mt-0.5 text-[10px] font-normal">
                {new Date(inspection.inspectedAt).toLocaleString()}
              </div>
            </div>
          </header>

          {/* Unit & Driver Metadata */}
          <section className="mt-4 grid grid-cols-2 gap-3 rounded border border-slate-300 bg-slate-50 p-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                No. Lambung / Hull
              </div>
              <div className="font-mono text-sm font-bold text-[#0F172A]">
                {inspection.vehicle.hullNumber}
              </div>
              <div className="text-[11px] text-slate-600">
                {inspection.vehicle.plateNumber || '—'} · {inspection.vehicle.vehicleType}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Odometer / HM
              </div>
              <div className="font-mono font-bold tabular-nums">
                {inspection.odometerKm?.toLocaleString('id-ID') ?? '—'} KM
              </div>
              <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                HM: {inspection.hourMeter ?? '—'} · Shift: {inspection.shiftLabel || '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Driver / Operator
              </div>
              <div className="font-semibold text-[#0F172A]">
                {inspection.driverEmployee?.fullName ||
                  inspection.submittedBy?.fullName ||
                  '—'}
              </div>
              <div className="font-mono text-[11px] text-slate-600">
                {inspection.driverEmployee?.employeeCode || ''}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-slate-500">
                Status SIMPER / KIMPER
              </div>
              <div
                className={`font-mono text-sm font-bold ${
                  inspection.simperStatus === 'VALID'
                    ? 'text-emerald-700'
                    : inspection.simperStatus === 'EXPIRED'
                      ? 'text-red-700'
                      : 'text-amber-700'
                }`}
              >
                {inspection.simperStatus}
              </div>
              <div className="font-mono text-[10px] text-slate-600">
                {inspection.simperExpiresAt
                  ? `Exp: ${inspection.simperExpiresAt.slice(0, 10)}`
                  : 'Cek Training Matrix'}
              </div>
            </div>
          </section>

          {/* Checklist Table */}
          <section className="mt-4">
            <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
              1. Hasil Pemeriksaan Checklist P2H
            </h2>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-left">
                  <th className="w-8 border border-slate-300 px-2 py-1.5 text-center">No</th>
                  <th className="w-32 border border-slate-300 px-2 py-1.5">Section</th>
                  <th className="border border-slate-300 px-2 py-1.5">Item Pemeriksaan</th>
                  <th className="w-28 border border-slate-300 px-2 py-1.5">Severity</th>
                  <th className="w-20 border border-slate-300 px-2 py-1.5 text-center">Hasil</th>
                  <th className="w-40 border border-slate-300 px-2 py-1.5">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {(inspection.answers ?? []).map((ans, idx) => (
                  <tr
                    key={ans.id}
                    className={
                      ans.result === PrestartCheckResult.FAIL ? 'bg-red-50/70' : ''
                    }
                  >
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10.5px]">
                      {ans.section}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium">
                      {ans.itemLabel}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10px]">
                      {ans.severity}
                    </td>
                    <td
                      className={`border border-slate-300 px-2 py-1.5 text-center font-mono font-bold ${
                        ans.result === PrestartCheckResult.FAIL
                          ? 'text-red-700'
                          : ans.result === PrestartCheckResult.PASS
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {ans.result}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-[11px] text-slate-600">
                      {ans.note || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Linked Defect & Auto-WO */}
          {inspection.defects && inspection.defects.length > 0 && (
            <section className="mt-4 rounded border border-red-300 bg-red-50/60 p-3 text-xs">
              <div className="font-bold uppercase tracking-wider text-red-800">
                2. Defect Report &amp; Auto-Generated Work Order
              </div>
              {inspection.defects.map((d) => (
                <div key={d.id} className="mt-1.5 text-red-900">
                  <strong>{d.code}</strong> ({d.severity}) — {d.title}
                  {d.ticket && (
                    <span className="ml-2 font-mono font-bold">
                      [WO: {d.ticket.code} · {d.ticket.status}]
                    </span>
                  )}
                </div>
              ))}
            </section>
          )}

          {/* Photo Evidence */}
          {inspection.attachments && inspection.attachments.length > 0 && (
            <section className="mt-4">
              <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                3. Dokumentasi Foto Lapangan ({inspection.attachments.length})
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                {inspection.attachments.slice(0, 6).map((att) => (
                  <div
                    key={att.id}
                    className="overflow-hidden rounded border border-slate-300 p-1 text-[10px]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.thumbUrl || att.url}
                      alt={att.caption || att.originalFilename}
                      className="h-24 w-full object-cover"
                    />
                    <div className="mt-1 truncate font-mono text-slate-700">
                      {att.caption || att.originalFilename}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Sign-off Block */}
          <section className="mt-6">
            <h2 className="mb-3 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
              Pengesahan &amp; Tanda Tangan
            </h2>
            <div className="grid grid-cols-3 gap-4">
              {[
                {
                  title: 'Driver / Operator',
                  name:
                    inspection.driverEmployee?.fullName ||
                    inspection.submittedBy?.fullName ||
                    '________________',
                },
                { title: 'Foreman / Pengawas', name: '________________' },
                { title: 'Mekanik / HSE Officer', name: '________________' },
              ].map((sig) => (
                <div
                  key={sig.title}
                  className="flex h-28 flex-col justify-between rounded border border-slate-300 p-2.5 text-center text-[11px]"
                >
                  <div className="font-bold uppercase tracking-wide text-slate-700">
                    {sig.title}
                  </div>
                  <div className="border-t border-slate-400 pt-1">
                    <div className="font-semibold text-[#0F172A]">{sig.name}</div>
                    <div className="text-[10px] text-slate-500">Tgl: ____/____/20__</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </article>
      )}
    </div>
  );
}
