'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Download, FileText, Image as ImageIcon, Printer } from 'lucide-react';
import {
  PERMISSIONS,
  RosterCalendarResponseDto,
  RosterPositionGroup,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import {
  getRosterCellVisual,
  ROSTER_GROUP_META,
  ROSTER_LEGEND_ITEMS,
} from '@/components/workforce/workforce-helpers';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

type ExportFormat = 'png' | 'pdf';

function RosterPrintContent() {
  const { user, isLoading, hasPermission } = useAuth();
  const { runWithProgress, toast } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();

  const sheetRef = useRef<HTMLDivElement | null>(null);

  const [roster, setRoster] = useState<RosterCalendarResponseDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<'counter' | 'shift'>('counter');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [hdScale, setHdScale] = useState<2 | 3>(2);
  const [exporting, setExporting] = useState(false);

  const canRead = hasPermission(PERMISSIONS.WORKFORCE_READ);

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/');
    }
  }, [isLoading, user, canRead, router]);

  useEffect(() => {
    if (!user || !canRead) return;
    const qs = new URLSearchParams();
    const periodId = searchParams.get('periodId');
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const days = searchParams.get('days');
    const scheduleCategory = searchParams.get('scheduleCategory');

    if (periodId) qs.set('periodId', periodId);
    else if (from && to) {
      qs.set('from', from);
      qs.set('to', to);
    } else {
      qs.set('days', days || '31');
    }
    if (scheduleCategory) qs.set('scheduleCategory', scheduleCategory);

    apiFetch<RosterCalendarResponseDto>(`/workforce/roster?${qs.toString()}`)
      .then(setRoster)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load roster'));
  }, [user, canRead, searchParams]);

  const handleExport = async () => {
    const el = sheetRef.current;
    if (!el || !roster || exporting) return;

    setExporting(true);
    const safePeriod = (roster.period?.code || `${roster.from}_${roster.to}`)
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .toLowerCase();
    const baseFilename = `minecolabs-roster-${safePeriod}`;

    try {
      await runWithProgress(
        exportFormat === 'png'
          ? t(`Merender gambar HD PNG (${hdScale}x)…`, `Rendering HD PNG (${hdScale}x)…`)
          : t('Menyusun file PDF A4 Landscape…', 'Generating A4 Landscape PDF…'),
        async (setStep) => {
          setStep(30, t('Menangkap seluruh kolom roster & legend…', 'Capturing full roster & legend…'));
          const { toPng } = await import('html-to-image');

          const captureWidth = Math.max(el.scrollWidth, el.offsetWidth);
          const captureHeight = Math.max(el.scrollHeight, el.offsetHeight);

          const dataUrl = await toPng(el, {
            cacheBust: true,
            pixelRatio: hdScale,
            backgroundColor: '#FFFFFF',
            width: captureWidth,
            height: captureHeight,
            // Avoid cross-origin stylesheet font CORS errors while keeping crisp loaded fonts
            fontEmbedCSS: '',
            style: {
              margin: '0',
              boxShadow: 'none',
              borderRadius: '0',
              border: 'none',
              width: `${captureWidth}px`,
              maxWidth: 'none',
              overflow: 'visible',
            },
          });

          if (exportFormat === 'png') {
            setStep(85, t('Menyiapkan unduhan PNG HD…', 'Preparing HD PNG download…'));
            const link = document.createElement('a');
            link.download = `${baseFilename}-${hdScale}x.png`;
            link.href = dataUrl;
            link.click();
          } else {
            setStep(75, t('Menyesuaikan skala 1 halaman A4 Landscape…', 'Fitting to single-page A4 Landscape…'));
            const { jsPDF } = await import('jspdf');
            const pdf = new jsPDF({
              orientation: 'landscape',
              unit: 'mm',
              format: 'a4',
              compress: true,
            });

            const pageW = pdf.internal.pageSize.getWidth(); // 297mm
            const pageH = pdf.internal.pageSize.getHeight(); // 210mm
            const margin = 5;
            const availW = pageW - margin * 2;
            const availH = pageH - margin * 2;

            const ratio = Math.min(availW / captureWidth, availH / captureHeight);
            const drawW = captureWidth * ratio;
            const drawH = captureHeight * ratio;
            const offsetX = (pageW - drawW) / 2;
            const offsetY = (pageH - drawH) / 2;

            pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
            setStep(92, t('Mengunduh file PDF…', 'Downloading PDF file…'));
            pdf.save(`${baseFilename}-a4-landscape.pdf`);
          }
        },
      );

      toast({
        tone: 'success',
        title:
          exportFormat === 'png'
            ? t('HD PNG Berhasil Diunduh', 'HD PNG Downloaded')
            : t('PDF A4 Landscape Berhasil Diunduh', 'A4 Landscape PDF Downloaded'),
        description:
          exportFormat === 'png'
            ? t(
                `Gambar roster resolusi ${hdScale}x siap dibagikan ke WhatsApp / laporan.`,
                `Crisp ${hdScale}x roster image ready to share or archive.`,
              )
            : t(
                'File PDF 1 halaman A4 Landscape 100% identik dengan pratinjau web.',
                'Single-page A4 Landscape PDF matching web preview 100%.',
              ),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      setError(msg);
      toast({
        tone: 'danger',
        title: t('Ekspor Gagal', 'Export Failed'),
        description: msg,
      });
    } finally {
      setExporting(false);
    }
  };

  if (isLoading || !user || !canRead) return null;

  return (
    <div className="min-h-screen bg-[#E2E8F0] p-3 text-[#0F172A] print:bg-white print:p-0">
      {/* Clean fallback @media print for direct printer users (zero scrollbars, fit width) */}
      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 5mm;
          }
          html,
          body {
            background: #ffffff !important;
            color: #0f172a !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .roster-export-scroll {
            overflow: visible !important;
          }
          .roster-export-sheet {
            min-width: 0 !important;
            width: 100% !important;
            max-width: none !important;
            border: 0 !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
          .roster-export-sheet table {
            font-size: 7.5px !important;
          }
        }
      `}</style>

      {/* Non-Exported Liquid Glass Export Control Toolbar */}
      <div className="no-print frosted-dialog mx-auto mb-4 flex max-w-[1360px] flex-wrap items-center justify-between gap-3 rounded-panel px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/workforce">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('Kembali ke Workforce', 'Back to Workforce')}</span>
            </Button>
          </Link>
          <div>
            <div className="text-xs font-bold text-mc-text">
              Roster Export Studio — HD PNG &amp; PDF (A4 Landscape)
            </div>
            <div className="text-[11px] text-mc-text-secondary">
              {t(
                'Hasil ekspor 100% identik dengan pratinjau di bawah (tanpa terpotong & tanpa scrollbar)',
                'Export output matches the preview below 100% (no cutoffs & no scrollbars)',
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Display Mode Toggle: Counter vs Shift Code */}
          <div className="flex rounded-ctrl border border-mc-border bg-mc-surface p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setDisplayMode('counter')}
              className={`rounded px-2 py-1 ${
                displayMode === 'counter' ? 'tactile-btn-primary' : 'text-mc-text-secondary'
              }`}
            >
              Day Counter (1–90)
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('shift')}
              className={`rounded px-2 py-1 ${
                displayMode === 'shift' ? 'tactile-btn-primary' : 'text-mc-text-secondary'
              }`}
            >
              Shift Code
            </button>
          </div>

          {/* 2-Way Export Format Toggle: HD PNG vs PDF A4 */}
          <div
            role="radiogroup"
            aria-label="Export format"
            className="flex rounded-ctrl border border-mc-border-strong bg-mc-surface p-0.5 text-[11px] font-bold"
          >
            <button
              type="button"
              role="radio"
              aria-checked={exportFormat === 'png'}
              onClick={() => setExportFormat('png')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition ${
                exportFormat === 'png'
                  ? 'tactile-btn-primary'
                  : 'text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>HD PNG</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={exportFormat === 'pdf'}
              onClick={() => setExportFormat('pdf')}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 transition ${
                exportFormat === 'pdf'
                  ? 'tactile-btn-primary'
                  : 'text-mc-text-secondary hover:text-mc-text'
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>PDF A4</span>
            </button>
          </div>

          {/* Resolution Selector (2x HD / 3x Ultra) */}
          <div className="flex rounded-ctrl border border-mc-border bg-mc-surface p-0.5 font-mono text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setHdScale(2)}
              className={`rounded px-2 py-1 ${
                hdScale === 2 ? 'bg-mc-accent-soft text-mc-accent' : 'text-mc-text-secondary'
              }`}
              title="2x Retina HD"
            >
              2x HD
            </button>
            <button
              type="button"
              onClick={() => setHdScale(3)}
              className={`rounded px-2 py-1 ${
                hdScale === 3 ? 'bg-mc-accent-soft text-mc-accent' : 'text-mc-text-secondary'
              }`}
              title="3x Ultra HD (Print 300 DPI)"
            >
              3x Ultra
            </button>
          </div>

          {/* Primary 1-Click Direct Download Button */}
          <Button
            variant="primary"
            size="sm"
            disabled={!roster || exporting}
            onClick={handleExport}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {exportFormat === 'png'
                ? t(`Unduh HD PNG (${hdScale}x)`, `Download HD PNG (${hdScale}x)`)
                : t('Unduh PDF A4 Landscape', 'Download A4 Landscape PDF')}
            </span>
          </Button>

          {/* Direct Browser Print fallback icon */}
          <Button
            variant="secondary"
            size="sm"
            disabled={!roster || exporting}
            onClick={() => window.print()}
            title={t('Cetak langsung ke printer', 'Print directly to printer')}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-auto mb-3 max-w-[1360px] rounded border border-red-300 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Horizontally scrollable preview frame on narrow screens; inner A4 Landscape sheet is locked to exact 1280px box with zero overflow */}
      {roster && (
        <div className="roster-export-scroll mx-auto w-full max-w-[1360px] overflow-x-auto pb-4">
          <div
            ref={sheetRef}
            className="roster-export-sheet wo-print-doc mx-auto box-border w-[1280px] overflow-hidden rounded-lg border border-slate-300 bg-white p-5 shadow-sm"
          >
            {/* Official Header */}
            <div className="mb-3 flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-600">
                  MineColabs · Mining FMS Workforce Operations
                </div>
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  OPERATIONAL WORKFORCE ROSTER &amp; COVERAGE MATRIX
                </h1>
                <div className="mt-0.5 font-mono text-[10px] text-slate-700">
                  {t('Periode', 'Period')}:{' '}
                  <strong>{roster.period?.name || 'Custom Roster Range'}</strong> ({roster.from}{' '}
                  {t('s/d', 'to')} {roster.to} · {roster.totalDays} {t('hari', 'days')})
                </div>
              </div>
              <div className="text-right font-mono text-[9px] text-slate-600">
                <div>
                  {t('Dicetak', 'Generated')}: {new Date().toLocaleString('id-ID')}
                </div>
                <div>
                  {t('Oleh', 'By')}: {user.fullName} ({user.role})
                </div>
                <div className="mt-0.5 font-bold text-slate-900">
                  {t('Personel', 'Personnel')}: {roster.rows.length} · Coverage Alert:{' '}
                  {roster.coverageAlertsCount}
                </div>
              </div>
            </div>

            {/* Main Roster + Coverage Table (table-fixed strictly fits 1240px inner A4 Landscape box with ZERO right-edge overflow!) */}
            <table className="w-full table-fixed border-collapse border border-slate-800 text-[8.5px]">
              <colgroup>
                <col className="w-[34px]" />
                <col className="w-[38px]" />
                <col className="w-[22px]" />
                <col className="w-[56px]" />
                <col className="w-[130px]" />
                {roster.dates.map((d) => (
                  <col key={`col-${d}`} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-slate-100">
                  <th
                    rowSpan={2}
                    className="border border-slate-800 px-0.5 py-1 text-center font-bold"
                  >
                    POS
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-800 px-0.5 py-1 text-center text-[7.5px] font-bold"
                  >
                    KIMPER
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-800 px-0.5 py-1 text-center font-bold"
                  >
                    No
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-800 px-1 py-1 text-left font-bold"
                  >
                    JDE
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-800 px-1 py-1 text-left font-bold"
                  >
                    Name
                  </th>
                  {roster.dates.map((d) => {
                    const dt = new Date(`${d}T00:00:00Z`);
                    const dow = dt.getUTCDay();
                    const isWknd = dow === 0 || dow === 6;
                    return (
                      <th
                        key={`d-${d}`}
                        style={{
                          backgroundColor: isWknd ? '#FEF08A' : '#F1F5F9',
                          color: isWknd ? '#713F12' : '#0F172A',
                        }}
                        className="border border-slate-700 px-0 py-0.5 text-center font-mono text-[8px] font-bold tabular-nums"
                      >
                        {Number(d.slice(8))}
                      </th>
                    );
                  })}
                </tr>
                <tr className="bg-slate-50">
                  {roster.dates.map((d) => {
                    const dt = new Date(`${d}T00:00:00Z`);
                    const dow = dt.getUTCDay();
                    const isWknd = dow === 0 || dow === 6;
                    return (
                      <th
                        key={`w-${d}`}
                        style={{
                          backgroundColor: isWknd ? '#FEF08A' : '#F8FAFC',
                          color: isWknd ? '#713F12' : '#334155',
                        }}
                        className="border border-slate-700 px-0 py-0.5 text-center font-mono text-[7px] font-semibold"
                      >
                        {dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {roster.rows.map((row, idx) => {
                  const prev = idx > 0 ? roster.rows[idx - 1] : null;
                  const prevWasStaff =
                    prev &&
                    (prev.rosterGroup === RosterPositionGroup.SPV ||
                      prev.rosterGroup === RosterPositionGroup.FM);
                  const currIsStaff =
                    row.rosterGroup === RosterPositionGroup.SPV ||
                    row.rosterGroup === RosterPositionGroup.FM;
                  const thickTop = Boolean(prevWasStaff && !currIsStaff);

                  return (
                    <tr
                      key={row.employeeId}
                      style={thickTop ? { borderTop: '3px solid #0F172A' } : undefined}
                    >
                      <td className="border border-slate-700 px-0.5 py-0.5 text-center font-mono text-[8px] font-bold">
                        {ROSTER_GROUP_META[row.rosterGroup].code}
                      </td>
                      <td
                        style={{
                          color: row.hasValidKimper ? '#A21CAF' : '#64748B',
                        }}
                        className="border border-slate-700 px-0.5 py-0.5 text-center font-mono text-[8px] font-bold"
                      >
                        {row.hasValidKimper ? 'Y' : 'N'}
                      </td>
                      <td className="border border-slate-700 px-0.5 py-0.5 text-center font-mono text-[8px] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="truncate border border-slate-700 px-1 py-0.5 font-mono text-[8px] font-semibold tabular-nums">
                        {row.employeeCode}
                      </td>
                      <td className="truncate border border-slate-700 px-1 py-0.5 text-[8.5px] font-semibold">
                        {row.fullName}
                      </td>
                      {row.days.map((cell) => {
                        const vis = getRosterCellVisual(cell, displayMode);
                        return (
                          <td
                            key={cell.date}
                            style={{
                              backgroundColor: vis.printBg,
                              color: vis.printText,
                            }}
                            className="overflow-hidden border border-slate-700 px-0 py-0.5 text-center font-mono text-[7px] font-bold leading-none tracking-tighter tabular-nums"
                          >
                            {vis.label}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Spacer Row */}
                <tr>
                  <td colSpan={5 + roster.dates.length} className="h-2 border-0 bg-white" />
                </tr>

                {/* Day Shift Summary Block */}
                <tr className="font-mono font-bold">
                  <td colSpan={4} className="border-0 bg-white" />
                  <td className="border border-slate-800 bg-slate-100 px-1.5 py-0.5 text-left">
                    Day Shift
                  </td>
                  {roster.coverage.map((cov) => (
                    <td
                      key={`p-ds-tot-${cov.date}`}
                      className="border border-slate-700 bg-slate-50 px-0.5 py-0.5 text-center tabular-nums"
                    >
                      {cov.dayShift.total}
                    </td>
                  ))}
                </tr>
                {(
                  [
                    { key: 'spv', label: 'SPV', isKimper: false },
                    { key: 'fm', label: 'FM', isKimper: false },
                    { key: 'nst', label: 'NST', isKimper: false },
                    { key: 'kimper', label: 'KIMPER', isKimper: true },
                  ] as const
                ).map((m) => (
                  <tr key={`p-ds-${m.key}`} className="font-mono">
                    <td colSpan={4} className="border-0 bg-white" />
                    <td
                      style={
                        m.isKimper
                          ? { backgroundColor: '#EC4899', color: '#FFFFFF' }
                          : undefined
                      }
                      className="border border-slate-800 px-1.5 py-0.5 text-left font-bold"
                    >
                      {m.label}
                    </td>
                    {roster.coverage.map((cov) => {
                      const val = cov.dayShift[m.key];
                      const alert = m.isKimper && cov.dayShift.total > 0 && val === 0;
                      return (
                        <td
                          key={`p-ds-${m.key}-${cov.date}`}
                          style={
                            alert
                              ? { backgroundColor: '#FECDD3', color: '#BE123C' }
                              : undefined
                          }
                          className="border border-slate-700 px-0.5 py-0.5 text-center font-semibold tabular-nums"
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}

                {/* Spacer Row */}
                <tr>
                  <td colSpan={5 + roster.dates.length} className="h-2 border-0 bg-white" />
                </tr>

                {/* Night Shift Summary Block */}
                <tr className="font-mono font-bold">
                  <td colSpan={4} className="border-0 bg-white" />
                  <td className="border border-slate-800 bg-slate-100 px-1.5 py-0.5 text-left">
                    Night Shift
                  </td>
                  {roster.coverage.map((cov) => {
                    const low = cov.nightShift.total > 0 && cov.nightShift.total <= 2;
                    return (
                      <td
                        key={`p-ns-tot-${cov.date}`}
                        style={
                          low ? { backgroundColor: '#F97316', color: '#FFFFFF' } : undefined
                        }
                        className="border border-slate-700 px-0.5 py-0.5 text-center tabular-nums"
                      >
                        {cov.nightShift.total}
                      </td>
                    );
                  })}
                </tr>
                {(
                  [
                    { key: 'spv', label: 'SPV', kind: 'normal' },
                    { key: 'fm', label: 'FM', kind: 'normal' },
                    { key: 'nst', label: 'NST', kind: 'normal' },
                    { key: 'kimper', label: 'KIMPER', kind: 'kimper' },
                    { key: 'pengawas', label: 'PENGAWAS', kind: 'pengawas' },
                  ] as const
                ).map((m) => (
                  <tr key={`p-ns-${m.key}`} className="font-mono">
                    <td colSpan={4} className="border-0 bg-white" />
                    <td
                      style={
                        m.kind === 'kimper'
                          ? { backgroundColor: '#EC4899', color: '#FFFFFF' }
                          : undefined
                      }
                      className="border border-slate-800 px-1.5 py-0.5 text-left font-bold"
                    >
                      {m.label}
                    </td>
                    {roster.coverage.map((cov) => {
                      const val = cov.nightShift[m.key];
                      const alert =
                        (m.kind === 'pengawas' || m.kind === 'kimper') &&
                        cov.nightShift.total > 0 &&
                        val === 0;
                      return (
                        <td
                          key={`p-ns-${m.key}-${cov.date}`}
                          style={
                            alert
                              ? { backgroundColor: '#FECDD3', color: '#BE123C' }
                              : undefined
                          }
                          className="border border-slate-700 px-0.5 py-0.5 text-center font-semibold tabular-nums"
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Legend & Approval Signature Section */}
            <div className="print-avoid-break mt-4 grid grid-cols-12 gap-4 border-t border-slate-300 pt-3">
              {/* Legend Box */}
              <div className="col-span-7 rounded border border-slate-400 p-2.5">
                <div className="mb-1.5 text-[9px] font-extrabold uppercase tracking-wider text-slate-900">
                  Legend / {t('Keterangan Kode & Warna Roster', 'Roster Code & Color Guide')}
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[8.5px]">
                  {ROSTER_LEGEND_ITEMS.map((item) => (
                    <div key={item.code} className="flex items-center gap-1.5">
                      <span
                        style={{
                          backgroundColor: item.printBg,
                          color: item.printText,
                        }}
                        className="inline-block min-w-[44px] rounded border border-slate-600 px-1 py-0.5 text-center font-mono text-[8px] font-bold"
                      >
                        {item.code}
                      </span>
                      <span className="text-slate-700">
                        <strong>{item.label}:</strong> {item.desc}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: '#EC4899', color: '#FFFFFF' }}
                      className="inline-block min-w-[44px] rounded border border-slate-600 px-1 py-0.5 text-center font-mono text-[8px] font-bold"
                    >
                      KIMPER
                    </span>
                    <span className="text-slate-700">
                      {t(
                        'Pemegang HSE-KIMPER valid (sinkron Training Matrix)',
                        'Valid HSE-KIMPER holder (synced with Training Matrix)',
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: '#FECDD3', color: '#BE123C' }}
                      className="inline-block min-w-[44px] rounded border border-slate-600 px-1 py-0.5 text-center font-mono text-[8px] font-bold"
                    >
                      ALERT 0
                    </span>
                    <span className="text-slate-700">
                      {t(
                        'Peringatan kritis: Pengawas (SPV+FM) atau KIMPER = 0',
                        'Critical alert: Supervisor (SPV+FM) or KIMPER = 0',
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* Official Signature Block */}
              <div className="col-span-5 grid grid-cols-3 gap-2 text-center text-[8.5px]">
                {[
                  { role: 'Prepared By', title: 'Foreman / Roster Planner' },
                  { role: 'Reviewed By', title: 'Supervisor (SPV)' },
                  { role: 'Approved By', title: 'Dept Head / Site Manager' },
                ].map((sig) => (
                  <div
                    key={sig.role}
                    className="flex flex-col justify-between rounded border border-slate-400 p-2"
                  >
                    <div className="font-bold text-slate-900">{sig.role}</div>
                    <div className="my-5 border-b border-dashed border-slate-400" />
                    <div className="text-[8px] font-semibold text-slate-600">{sig.title}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WorkforcePrintPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-600">
          Menyiapkan Roster Export Studio (HD PNG &amp; PDF A4 Landscape)...
        </div>
      }
    >
      <RosterPrintContent />
    </Suspense>
  );
}
