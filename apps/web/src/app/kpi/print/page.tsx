'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Printer,
} from 'lucide-react';
import { KpiDashboardDto, PERMISSIONS } from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { apiFetch, apiFetchBlob } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

type ExportFormat = 'png' | 'pdf';

function ExecutiveBarChartSvg({
  title,
  items,
  maxValue = 100,
  unit = '%',
}: {
  title: string;
  items: Array<{ label: string; value: number; color: string }>;
  maxValue?: number;
  unit?: string;
}) {
  const rowHeight = 24;
  const labelWidth = 148;
  const chartWidth = 220;
  const valueWidth = 48;
  const width = labelWidth + chartWidth + valueWidth + 16;
  const height = Math.max(80, items.length * rowHeight + 34);

  return (
    <div className="rounded border border-slate-300 bg-white p-3">
      <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#172333]">
        {title}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={title}
      >
        {items.map((item, idx) => {
          const y = 8 + idx * rowHeight;
          const safeVal = Number.isFinite(item.value) ? Math.max(0, item.value) : 0;
          const pct = maxValue > 0 ? Math.min(1, safeVal / maxValue) : 0;
          const barW = Math.max(2, Math.round(pct * chartWidth));
          return (
            <g key={item.label}>
              <text
                x={0}
                y={y + 13}
                fontSize="10"
                fill="#172333"
                fontFamily="IBM Plex Sans, sans-serif"
                fontWeight="600"
              >
                {item.label.length > 22 ? `${item.label.slice(0, 21)}…` : item.label}
              </text>
              <rect
                x={labelWidth}
                y={y + 3}
                width={chartWidth}
                height={13}
                rx={3}
                fill="#E9EEF4"
              />
              <rect
                x={labelWidth}
                y={y + 3}
                width={barW}
                height={13}
                rx={3}
                fill={item.color}
              />
              <text
                x={labelWidth + chartWidth + 8}
                y={y + 13}
                fontSize="10"
                fill="#0F172A"
                fontFamily="IBM Plex Mono, monospace"
                fontWeight="700"
              >
                {safeVal.toFixed(1)}
                {unit}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function KpiPrintStudioContent() {
  const { user, isLoading, hasPermission } = useAuth();
  const { runWithProgress, toast } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();

  const sheetRef = useRef<HTMLDivElement | null>(null);
  const days = searchParams.get('days') || '30';
  const departmentId = searchParams.get('departmentId') || '';

  const canRead = hasPermission(PERMISSIONS.KPI_READ);

  const [kpi, setKpi] = useState<KpiDashboardDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const [hdScale, setHdScale] = useState<2 | 3>(2);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/');
    }
  }, [isLoading, user, canRead, router]);

  useEffect(() => {
    if (!user || !canRead) return;
    const qs = new URLSearchParams({ days });
    if (departmentId) qs.set('departmentId', departmentId);
    apiFetch<KpiDashboardDto>(`/kpi/dashboard?${qs.toString()}`)
      .then(setKpi)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load KPI report'),
      );
  }, [user, canRead, days, departmentId]);

  const handleExportGraphic = async () => {
    const el = sheetRef.current;
    if (!el || !kpi || exporting) return;
    setExporting(true);
    const filename = `MineColabs-Executive-KPI-${days}d-${kpi.period.to}`;

    try {
      await runWithProgress(
        exportFormat === 'png'
          ? t(`Merender HD PNG (${hdScale}x)…`, `Rendering HD PNG (${hdScale}x)…`)
          : t('Menyusun PDF A4 Landscape…', 'Generating A4 Landscape PDF…'),
        async (setStep) => {
          setStep(30);
          const { toPng } = await import('html-to-image');
          const dataUrl = await toPng(el, {
            pixelRatio: hdScale,
            backgroundColor: '#FFFFFF',
            cacheBust: true,
          });
          setStep(75);

          if (exportFormat === 'png') {
            const link = document.createElement('a');
            link.download = `${filename}.png`;
            link.href = dataUrl;
            link.click();
          } else {
            const { jsPDF } = await import('jspdf');
            const pdf = new jsPDF({
              orientation: 'landscape',
              unit: 'mm',
              format: 'a4',
            });
            const pageW = pdf.internal.pageSize.getWidth();
            const pageH = pdf.internal.pageSize.getHeight();
            const imgProps = pdf.getImageProperties(dataUrl);
            const margin = 8;
            const availW = pageW - margin * 2;
            const availH = pageH - margin * 2;
            const ratio = Math.min(availW / imgProps.width, availH / imgProps.height);
            const renderW = imgProps.width * ratio;
            const renderH = imgProps.height * ratio;
            pdf.addImage(
              dataUrl,
              'PNG',
              (pageW - renderW) / 2,
              margin,
              renderW,
              renderH,
            );
            pdf.save(`${filename}.pdf`);
          }
        },
      );
      toast({
        tone: 'success',
        title:
          exportFormat === 'png'
            ? t('HD PNG Berhasil Diunduh', 'HD PNG Downloaded')
            : t('PDF Eksekutif Berhasil Diunduh', 'Executive PDF Downloaded'),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Ekspor Laporan', 'Export Failed'),
        description: err instanceof Error ? err.message : 'Export error',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportXlsx = async () => {
    if (!kpi) return;
    try {
      const qs = new URLSearchParams({ days });
      if (departmentId) qs.set('departmentId', departmentId);
      const blob = await apiFetchBlob(`/kpi/export/xlsx?${qs.toString()}`);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MineColabs-Executive-KPI-${days}d-${kpi.period.to}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast({
        tone: 'danger',
        title: 'Excel Export Failed',
        description: err instanceof Error ? err.message : 'Error',
      });
    }
  };

  if (isLoading || !user || !canRead) return null;

  const s = kpi?.summary;
  const maxStatusCount = Math.max(
    1,
    ...(kpi?.statusBreakdown.map((b) => b.count) ?? [1]),
  );

  return (
    <div className="min-h-screen bg-[#E9EEF4] px-4 py-6 text-[#0F172A] print:bg-white print:p-0">
      {/* Screen-only Export Studio Toolbar */}
      <div className="no-print mx-auto mb-4 flex max-w-[297mm] flex-wrap items-center justify-between gap-3 rounded-panel border border-[#DCE3EB] bg-white px-4 py-3 shadow-sm">
        <Link
          href="/kpi"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172333] hover:text-[#2478D4]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to KPI Dashboard</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-ctrl border border-[#DCE3EB] bg-[#F2F5F9] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setExportFormat('pdf')}
              className={`inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 font-semibold ${
                exportFormat === 'pdf'
                  ? 'bg-[#2478D4] text-white'
                  : 'text-[#66768A]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              PDF A4
            </button>
            <button
              type="button"
              onClick={() => setExportFormat('png')}
              className={`inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 font-semibold ${
                exportFormat === 'png'
                  ? 'bg-[#2478D4] text-white'
                  : 'text-[#66768A]'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              HD PNG
            </button>
          </div>

          <select
            value={hdScale}
            onChange={(e) => setHdScale(Number(e.target.value) as 2 | 3)}
            className="rounded-ctrl border border-[#DCE3EB] bg-white px-2 py-1 text-xs font-semibold"
            aria-label="Export resolution scale"
          >
            <option value={2}>2x HD</option>
            <option value={3}>3x Ultra HD</option>
          </select>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleExportXlsx}
            disabled={!kpi}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Excel (.xlsx)</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={handleExportGraphic}
            disabled={!kpi || exporting}
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportFormat === 'pdf' ? 'Download PDF' : 'Download PNG'}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => window.print()}
            disabled={!kpi}
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-auto max-w-[297mm] rounded-card border border-red-300 bg-red-50 p-4 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      {!kpi || !s ? (
        <div className="mx-auto max-w-[297mm] rounded-card bg-white p-10 text-center text-sm text-slate-500">
          Memuat laporan eksekutif KPI…
        </div>
      ) : (
        <div
          ref={sheetRef}
          className="mx-auto max-w-[297mm] rounded-card border border-slate-300 bg-white p-6 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
        >
          {/* Executive Report Header */}
          <header className="flex items-start justify-between gap-4 border-b-2 border-[#172333] pb-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#2478D4]">
                MineColabs Mining Operations · Executive BI Report
              </div>
              <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#0F172A]">
                Operational KPI, Fleet Reliability &amp; Workforce Scorecard
              </h1>
              <div className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                Period: <strong>{kpi.period.from}</strong> → <strong>{kpi.period.to}</strong> ({kpi.period.days} days) · Generated {new Date().toLocaleString()}
              </div>
            </div>

            <div className="rounded border-2 border-[#172333] bg-[#F2F5F9] px-4 py-2 text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Performance Ratio Index
              </div>
              <div className="font-mono text-2xl font-extrabold text-[#2478D4] tabular-nums">
                {s.performanceRatioIndex}%
              </div>
            </div>
          </header>

          {/* Headline Metrics Strip */}
          <section className="mt-4 grid grid-cols-5 gap-2.5 text-xs">
            {[
              { label: 'Attendance Ratio', val: `${s.attendanceRatioPct}%`, sub: `Punctuality ${s.punctualityRatePct}%` },
              { label: 'WO Completion', val: `${s.issuedCompletionPct}%`, sub: `${s.completedWorkOrders}/${s.issuedWorkOrders} WO` },
              { label: 'First-Time Fix', val: `${s.firstTimeFixRatePct}%`, sub: `Redo ${s.redoJobsCount} (${s.redoJobsIndexPct}%)` },
              { label: 'Fleet Availability', val: `${s.fleetAvailabilityPct}%`, sub: `MTTR ${s.avgMttrActiveHours}h · Hold ${s.avgHoldWaitHours}h` },
              { label: 'Training Compliance', val: `${s.trainingCompliancePct}%`, sub: `Exp: ${s.expiredCertsCount} · Soon: ${s.expiringCertsCount}` },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded border border-slate-300 bg-slate-50 p-2.5"
              >
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  {card.label}
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                  {card.val}
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-600">
                  {card.sub}
                </div>
              </div>
            ))}
          </section>

          {/* SVG Executive Charts Row */}
          <section className="mt-4 grid grid-cols-2 gap-4">
            <ExecutiveBarChartSvg
              title="Core Operational KPI Indices (%)"
              maxValue={100}
              unit="%"
              items={[
                { label: 'Performance Ratio', value: s.performanceRatioIndex, color: '#2478D4' },
                { label: 'Attendance Ratio', value: s.attendanceRatioPct, color: '#1F9D55' },
                { label: 'WO Completion', value: s.issuedCompletionPct, color: '#2478D4' },
                { label: 'First-Time Fix (FTFR)', value: s.firstTimeFixRatePct, color: '#1F9D55' },
                { label: 'SLA On-Time', value: s.slaOnTimePct, color: '#0284C7' },
                { label: 'Fleet Availability', value: s.fleetAvailabilityPct, color: '#0F766E' },
                { label: 'Wrench Time Util.', value: s.wrenchTimeUtilizationPct, color: '#D97706' },
                { label: 'Training Compliance', value: s.trainingCompliancePct, color: '#1F9D55' },
              ]}
            />

            <ExecutiveBarChartSvg
              title="Work Order Status Distribution (Count)"
              maxValue={maxStatusCount}
              unit=""
              items={kpi.statusBreakdown.map((st) => ({
                label: st.status.replace(/_/g, ' '),
                value: st.count,
                color:
                  st.status === 'CLOSED' || st.status === 'APPROVED'
                    ? '#1F9D55'
                    : st.status === 'WAITING_PART' || st.status === 'WAITING_PERMIT'
                      ? '#D97706'
                      : st.status === 'REWORK_REQUIRED'
                        ? '#DC2626'
                        : '#2478D4',
              }))}
            />
          </section>

          {/* Compact Tables: Equipment Reliability & Top Technicians */}
          <section className="mt-4 grid grid-cols-2 gap-4 text-[11px]">
            <div>
              <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                Equipment Reliability (MTTR / MTBF / Availability)
              </h2>
              <table className="w-full table-fixed border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#172333] text-left text-white">
                    <th className="w-20 border border-slate-300 px-2 py-1">Asset</th>
                    <th className="border border-slate-300 px-2 py-1">Name</th>
                    <th className="w-14 border border-slate-300 px-1.5 py-1 text-right">MTTR</th>
                    <th className="w-14 border border-slate-300 px-1.5 py-1 text-right">MTBF</th>
                    <th className="w-16 border border-slate-300 px-1.5 py-1 text-right">Avail%</th>
                  </tr>
                </thead>
                <tbody>
                  {kpi.equipment.slice(0, 10).map((eq) => (
                    <tr key={eq.equipmentId}>
                      <td className="truncate border border-slate-300 px-2 py-1 font-mono font-bold">
                        {eq.assetCode}
                      </td>
                      <td className="truncate border border-slate-300 px-2 py-1">{eq.name}</td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono tabular-nums">
                        {eq.mttrHours}h
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono tabular-nums">
                        {eq.mtbfHours}h
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono font-bold tabular-nums">
                        {eq.availabilityPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="mb-1.5 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                Technician Performance Scorecard (Top 10)
              </h2>
              <table className="w-full table-fixed border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-[#172333] text-left text-white">
                    <th className="w-20 border border-slate-300 px-2 py-1">NIK</th>
                    <th className="border border-slate-300 px-2 py-1">Personnel</th>
                    <th className="w-14 border border-slate-300 px-1.5 py-1 text-right">Att%</th>
                    <th className="w-14 border border-slate-300 px-1.5 py-1 text-right">WO</th>
                    <th className="w-16 border border-slate-300 px-1.5 py-1 text-right">Index</th>
                  </tr>
                </thead>
                <tbody>
                  {kpi.technicians.slice(0, 10).map((tech) => (
                    <tr key={tech.employeeId}>
                      <td className="truncate border border-slate-300 px-2 py-1 font-mono font-bold">
                        {tech.employeeCode}
                      </td>
                      <td className="truncate border border-slate-300 px-2 py-1">
                        {tech.fullName}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono tabular-nums">
                        {tech.attendanceRatioPct}%
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono tabular-nums">
                        {tech.ticketsCompleted}/{tech.ticketsIssued}
                      </td>
                      <td className="border border-slate-300 px-1.5 py-1 text-right font-mono font-bold text-[#2478D4] tabular-nums">
                        {tech.performanceRatioIndex}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Executive Sign-Off */}
          <footer className="mt-5 grid grid-cols-3 gap-4 border-t border-slate-300 pt-4 text-center text-[11px]">
            {[
              'Prepared By — Maintenance Planner',
              'Reviewed By — Maintenance Superintendent',
              'Approved By — Site Operations Manager',
            ].map((role) => (
              <div key={role} className="rounded border border-slate-300 p-2">
                <div className="font-bold text-slate-700">{role}</div>
                <div className="mt-10 border-t border-slate-400 pt-1 text-[10px] text-slate-500">
                  Name / Signature / Date
                </div>
              </div>
            ))}
          </footer>
        </div>
      )}
    </div>
  );
}

export default function KpiPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Executive BI Export Studio…
        </div>
      }
    >
      <KpiPrintStudioContent />
    </Suspense>
  );
}
