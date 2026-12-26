'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Download, FileText, Image as ImageIcon, Printer } from 'lucide-react';
import {
  formatIdr,
  HrPayrollSummaryDto,
  PayrollStatementDto,
  PERMISSIONS,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

type ExportFormat = 'png' | 'pdf';
type PrintMode = 'self' | 'hr-employee' | 'hr';

function fmtNum(val: number, decimals = 2): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(val) ? val : 0);
}

function fmtDateId(iso: string): string {
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function CompensationPrintContent() {
  const { user, isLoading, hasPermission } = useAuth();
  const { runWithProgress, toast } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();

  const sheetRef = useRef<HTMLDivElement | null>(null);

  const rawMode = (searchParams.get('mode') || 'self') as PrintMode;
  const mode: PrintMode =
    rawMode === 'hr' || rawMode === 'hr-employee' ? rawMode : 'self';
  const employeeId = searchParams.get('employeeId') || '';

  const canSelf = hasPermission(PERMISSIONS.PAYROLL_SELF);
  const canAdmin = hasPermission(PERMISSIONS.PAYROLL_ADMIN);
  const authorized = mode === 'self' ? canSelf : canAdmin;

  const [statement, setStatement] = useState<PayrollStatementDto | null>(null);
  const [hrSummary, setHrSummary] = useState<HrPayrollSummaryDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [hdScale, setHdScale] = useState<2 | 3>(2);
  const [exporting, setExporting] = useState(false);

  const isLandscape = mode === 'hr';

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!authorized) router.replace(canSelf ? '/compensation' : '/');
    }
  }, [isLoading, user, authorized, canSelf, router]);

  useEffect(() => {
    if (!user || !authorized) return;
    setError(null);
    const qs = new URLSearchParams();
    const periodId = searchParams.get('periodId');
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const departmentId = searchParams.get('departmentId');
    const includeThr = searchParams.get('includeThr');
    const dataMode = searchParams.get('dataMode');

    if (periodId) qs.set('periodId', periodId);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    if (includeThr === 'true') qs.set('includeThr', 'true');
    if (dataMode) qs.set('dataMode', dataMode);
    if (departmentId && mode === 'hr') qs.set('departmentId', departmentId);

    if (mode === 'hr') {
      apiFetch<HrPayrollSummaryDto>(`/payroll/hr/summary?${qs.toString()}`)
        .then(setHrSummary)
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load HR summary'));
    } else if (mode === 'hr-employee') {
      if (!employeeId) {
        setError('Missing employeeId parameter');
        return;
      }
      apiFetch<PayrollStatementDto>(
        `/payroll/hr/employee/${employeeId}/statement?${qs.toString()}`,
      )
        .then(setStatement)
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load payslip'));
    } else {
      apiFetch<PayrollStatementDto>(`/payroll/me/statement?${qs.toString()}`)
        .then(setStatement)
        .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load payslip'));
    }
  }, [user, authorized, mode, employeeId, searchParams]);

  const ready = mode === 'hr' ? Boolean(hrSummary) : Boolean(statement);

  const handleExport = async () => {
    const el = sheetRef.current;
    if (!el || !ready || exporting) return;

    setExporting(true);
    const baseFilename =
      mode === 'hr' && hrSummary
        ? `minecolabs-hr-payroll-${hrSummary.period.from}_${hrSummary.period.to}`
        : statement
          ? `minecolabs-payslip-${statement.employee.employeeCode}-${statement.period.from}_${statement.period.to}`
          : 'minecolabs-compensation';
    const safeName = baseFilename.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase();

    try {
      await runWithProgress(
        exportFormat === 'png'
          ? t(`Merender dokumen HD PNG (${hdScale}x)…`, `Rendering HD PNG (${hdScale}x)…`)
          : isLandscape
            ? t('Menyusun PDF A4 Landscape…', 'Generating A4 Landscape PDF…')
            : t('Menyusun PDF A4 Portrait…', 'Generating A4 Portrait PDF…'),
        async (setStep) => {
          setStep(30, t('Menangkap layout penuh tanpa potongan…', 'Capturing full layout with zero cutoff…'));
          const { toPng } = await import('html-to-image');

          const captureWidth = Math.max(el.scrollWidth, el.offsetWidth);
          const captureHeight = Math.max(el.scrollHeight, el.offsetHeight);

          const dataUrl = await toPng(el, {
            cacheBust: true,
            pixelRatio: hdScale,
            backgroundColor: '#FFFFFF',
            width: captureWidth,
            height: captureHeight,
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
            link.download = `${safeName}-${hdScale}x.png`;
            link.href = dataUrl;
            link.click();
          } else {
            setStep(
              75,
              isLandscape
                ? t('Menyesuaikan skala 1 halaman A4 Landscape…', 'Fitting to single-page A4 Landscape…')
                : t('Menyesuaikan skala 1 halaman A4 Portrait…', 'Fitting to single-page A4 Portrait…'),
            );
            const { jsPDF } = await import('jspdf');
            const pdf = new jsPDF({
              orientation: isLandscape ? 'landscape' : 'portrait',
              unit: 'mm',
              format: 'a4',
              compress: true,
            });

            const pageW = pdf.internal.pageSize.getWidth();
            const pageH = pdf.internal.pageSize.getHeight();
            const margin = 6;
            const availW = pageW - margin * 2;
            const availH = pageH - margin * 2;

            const ratio = Math.min(availW / captureWidth, availH / captureHeight);
            const drawW = captureWidth * ratio;
            const drawH = captureHeight * ratio;
            const offsetX = (pageW - drawW) / 2;
            const offsetY = (pageH - drawH) / 2;

            pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
            setStep(92, t('Mengunduh file PDF…', 'Downloading PDF file…'));
            pdf.save(`${safeName}-a4-${isLandscape ? 'landscape' : 'portrait'}.pdf`);
          }
        },
      );

      toast({
        tone: 'success',
        title:
          exportFormat === 'png'
            ? t('HD PNG Berhasil Diunduh', 'HD PNG Downloaded')
            : t('PDF A4 Berhasil Diunduh', 'A4 PDF Downloaded'),
        description:
          exportFormat === 'png'
            ? t(
                `Dokumen resolusi ${hdScale}x siap disimpan atau dibagikan.`,
                `Crisp ${hdScale}x image ready to save or share.`,
              )
            : t(
                'File PDF 1 halaman A4 100% identik dengan pratinjau web.',
                'Single-page A4 PDF matching web preview 100%.',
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

  if (isLoading || !user || !authorized) return null;

  const backHref = mode === 'self' ? '/compensation' : '/compensation/hr';
  const backLabel =
    mode === 'self'
      ? t('Kembali ke My Compensation', 'Back to My Compensation')
      : t('Kembali ke HR Payroll Summary', 'Back to HR Payroll Summary');

  return (
    <div className="min-h-screen bg-[#E2E8F0] p-3 text-[#0F172A] print:bg-white print:p-0">
      <style jsx global>{`
        @media print {
          @page {
            size: A4 ${isLandscape ? 'landscape' : 'portrait'};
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
          .comp-export-scroll {
            overflow: visible !important;
          }
          .comp-export-sheet {
            min-width: 0 !important;
            width: 100% !important;
            max-width: none !important;
            border: 0 !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
        }
      `}</style>

      {/* Non-Exported Liquid Glass Export Control Toolbar (Matches Roster Export Studio) */}
      <div
        className={`no-print frosted-dialog mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 rounded-panel px-4 py-3 ${
          isLandscape ? 'max-w-[1360px]' : 'max-w-[960px]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <Link href={backHref}>
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{backLabel}</span>
            </Button>
          </Link>
          <div>
            <div className="text-xs font-bold text-mc-text">
              {mode === 'hr'
                ? 'HR Payroll Export Studio — HD PNG & PDF (A4 Landscape)'
                : 'Payslip Export Studio — HD PNG & PDF (A4 Portrait)'}
            </div>
            <div className="text-[11px] text-mc-text-secondary">
              {t(
                'Pilih toggle HD PNG atau PDF A4 — hasil unduhan 100% identik dengan pratinjau di bawah',
                'Toggle HD PNG or PDF A4 — downloaded file matches the preview below 100%',
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          <Button variant="primary" size="sm" disabled={!ready || exporting} onClick={handleExport}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>
              {exportFormat === 'png'
                ? t(`Unduh HD PNG (${hdScale}x)`, `Download HD PNG (${hdScale}x)`)
                : isLandscape
                  ? t('Unduh PDF A4 Landscape', 'Download A4 Landscape PDF')
                  : t('Unduh PDF A4 Portrait', 'Download A4 Portrait PDF')}
            </span>
          </Button>

          {/* Direct Browser Print fallback */}
          <Button
            variant="secondary"
            size="sm"
            disabled={!ready || exporting}
            onClick={() => window.print()}
            title={t('Cetak langsung ke printer', 'Print directly to printer')}
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {error && (
        <div
          className={`mx-auto mb-3 rounded border border-red-300 bg-red-50 p-4 text-xs text-red-700 ${
            isLandscape ? 'max-w-[1360px]' : 'max-w-[960px]'
          }`}
        >
          {error}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODE 1 & 2: OFFICIAL PAYSLIP SALARY (A4 PORTRAIT)                 */}
      {/* ================================================================= */}
      {mode !== 'hr' && statement && (
        <div className="comp-export-scroll mx-auto w-full max-w-[960px] overflow-x-auto pb-6">
          <div
            ref={sheetRef}
            className="comp-export-sheet mx-auto box-border w-[840px] overflow-hidden rounded-lg border border-slate-300 bg-white px-6 py-5 text-[#0F172A] shadow-sm"
          >
            {/* Payslip Title Header */}
            <div className="mb-3 flex items-center justify-between border-b-2 border-slate-900 pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  MINECOLABS · MINING FMS HUMAN RESOURCES
                </div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  PAY SLIP SALARY — PERIODE TUTUP BUKU 16–15
                </h1>
              </div>
              <div className="text-right">
                <span
                  style={{
                    backgroundColor: statement.profile.isHrVerified ? '#DCFCE7' : '#FEF3C7',
                    color: statement.profile.isHrVerified ? '#166534' : '#92400E',
                    borderColor: statement.profile.isHrVerified ? '#86EFAC' : '#FCD34D',
                  }}
                  className="inline-block rounded border px-2 py-0.5 font-mono text-[9px] font-bold uppercase"
                >
                  {statement.profile.isHrVerified ? 'HR VERIFIED OFFICIAL' : 'PERSONAL ESTIMATE'}
                </span>
                <div className="mt-1 font-mono text-[9px] text-slate-500">
                  {statement.dataMode === 'forecast'
                    ? 'MODE: FORECAST ROSTER'
                    : statement.dataMode === 'actual_verified'
                      ? 'MODE: ACTUAL & SPV VERIFIED'
                      : 'MODE: SMART ACTUAL + FORECAST'}{' '}
                  · CONFIDENTIAL
                </div>
              </div>
            </div>

            {/* Employee Metadata Grid (2-Column Payslip Style) */}
            <div className="mb-3 grid grid-cols-2 gap-x-8 gap-y-1 border-b border-slate-300 pb-2.5 text-[10.5px]">
              <div className="space-y-0.5">
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">NIK / JDE</span>
                  <span className="mr-2">:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {statement.employee.employeeCode}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">NAMA</span>
                  <span className="mr-2">:</span>
                  <span className="font-bold text-slate-900">{statement.employee.fullName}</span>
                </div>
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">DEPT</span>
                  <span className="mr-2">:</span>
                  <span>{statement.employee.departmentName || '-'}</span>
                </div>
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">GRADE</span>
                  <span className="mr-2">:</span>
                  <span>
                    {statement.profile.gradeLabel} ({statement.profile.contractType})
                  </span>
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">JABATAN</span>
                  <span className="mr-2">:</span>
                  <span className="font-semibold">{statement.employee.positionTitle || '-'}</span>
                </div>
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">STATUS PTKP</span>
                  <span className="mr-2">:</span>
                  <span className="font-mono font-bold">
                    {statement.profile.ptkpStatus} (TER {statement.deductions.pph21TerCategory} ·{' '}
                    {statement.deductions.pph21TerRatePct}%)
                  </span>
                </div>
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">PAYSLIP</span>
                  <span className="mr-2">:</span>
                  <span className="font-mono font-semibold">
                    {fmtDateId(statement.period.from)} – {fmtDateId(statement.period.to)}
                  </span>
                </div>
                <div className="flex">
                  <span className="w-24 font-bold text-slate-600">LOKASI / CAMP</span>
                  <span className="mr-2">:</span>
                  <span>
                    {statement.profile.workLocation} ·{' '}
                    {statement.profile.isCampProvided ? 'Camp Disediakan' : 'Non-Camp'}
                  </span>
                </div>
              </div>
            </div>

            {/* Daily Timesheet & Overtime Breakdown Table */}
            <table className="w-full border-collapse text-[8.5px]">
              <thead>
                <tr className="border-y-2 border-slate-900 bg-slate-100 font-bold text-slate-900">
                  <th className="px-1 py-1 text-left">Date</th>
                  <th className="px-1 py-1 text-center">Status</th>
                  <th className="px-1 py-1 text-center">In</th>
                  <th className="px-1 py-1 text-center">Out</th>
                  <th className="px-1 py-1 text-right">Jam Kerja</th>
                  <th className="px-1 py-1 text-right">Jam Dibayar</th>
                  <th className="px-1 py-1 text-right">Jam Lembur</th>
                  <th className="px-1 py-1 text-right">1.5</th>
                  <th className="px-1 py-1 text-right">2</th>
                  <th className="px-1 py-1 text-right">3</th>
                  <th className="px-1 py-1 text-right">4</th>
                  <th className="px-1 py-1 text-right">Calc Hours</th>
                  <th className="px-1.5 py-1 text-right">Amount</th>
                  <th className="px-1.5 py-1 text-left">Keterangan</th>
                </tr>
              </thead>
              <tbody className="font-mono tabular-nums">
                {statement.dailyRows.map((row) => {
                  const isL = row.statusCode === 'L';
                  const isOff = row.statusCode === 'OFF' || row.statusCode === 'RR';
                  return (
                    <tr
                      key={row.date}
                      style={{
                        backgroundColor: isL
                          ? '#EFF6FF'
                          : isOff
                            ? '#F8FAFC'
                            : '#FFFFFF',
                      }}
                      className="border-b border-slate-200"
                    >
                      <td className="px-1 py-0.5">{fmtDateId(row.date)}</td>
                      <td
                        className={`px-1 py-0.5 text-center font-bold ${
                          isL ? 'text-blue-700' : isOff ? 'text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {row.statusCode}
                      </td>
                      <td className="px-1 py-0.5 text-center">{row.inTime}</td>
                      <td className="px-1 py-0.5 text-center">{row.outTime}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.workHours)}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.paidWorkHours)}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.overtimeHours)}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.idx15)}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.idx20)}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.idx30)}</td>
                      <td className="px-1 py-0.5 text-right">{fmtNum(row.idx40)}</td>
                      <td className="px-1 py-0.5 text-right font-bold">{fmtNum(row.calcHours)}</td>
                      <td className="px-1.5 py-0.5 text-right font-semibold">
                        {fmtNum(row.amount, 0)}
                      </td>
                      <td className="px-1.5 py-0.5 font-sans text-slate-700">{row.remark}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-y-2 border-slate-900 bg-slate-100 font-mono font-extrabold tabular-nums">
                  <td colSpan={4} className="px-1 py-1 font-sans">
                    Total
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.dailyRows.reduce((a, r) => a + r.workHours, 0))}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.dailyRows.reduce((a, r) => a + r.paidWorkHours, 0))}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.attendanceSummary.overtimeHours)}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.dailyRows.reduce((a, r) => a + r.idx15, 0))}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.dailyRows.reduce((a, r) => a + r.idx20, 0))}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.dailyRows.reduce((a, r) => a + r.idx30, 0))}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.dailyRows.reduce((a, r) => a + r.idx40, 0))}
                  </td>
                  <td className="px-1 py-1 text-right">
                    {fmtNum(statement.attendanceSummary.calcHoursTotal)}
                  </td>
                  <td className="px-1.5 py-1 text-right">
                    {fmtNum(statement.earnings.overtimeTotal, 0)}
                  </td>
                  <td className="px-1.5 py-1 font-sans text-[8px] font-semibold text-slate-600">
                    Tarif/Jam: {fmtNum(statement.hourlyOtRate, 2)}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Attendance Summary Strip (4x3 grid matching PT Darma Henwa payslip) */}
            <div className="my-2.5 grid grid-cols-4 gap-x-4 gap-y-0.5 border-b border-slate-300 pb-2 text-[9.5px]">
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Hari Kerja</span>
                <span className="font-mono font-bold">
                  : {statement.attendanceSummary.workDays} Hari
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Absen</span>
                <span className="font-mono font-bold">
                  : {statement.attendanceSummary.absentDays} Hari
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">SWP</span>
                <span className="font-mono">: {statement.attendanceSummary.swpDays} Hari</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">OFF</span>
                <span className="font-mono">: {statement.attendanceSummary.offDays} Hari</span>
              </div>

              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Kerja Malam</span>
                <span className="font-mono font-bold">
                  : {statement.attendanceSummary.nightDays} Hari
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">PWOP</span>
                <span className="font-mono">: {statement.attendanceSummary.pwopDays} Hari</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">PWP</span>
                <span className="font-mono">: {statement.attendanceSummary.pwpDays} Hari</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">R&amp;R</span>
                <span className="font-mono">: {statement.attendanceSummary.rrDays} Hari</span>
              </div>

              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Jam Lembur</span>
                <span className="font-mono font-bold">
                  : {statement.attendanceSummary.overtimeHours} Jam
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">SWOP</span>
                <span className="font-mono">: {statement.attendanceSummary.swopDays} Hari</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Bonus 0 Alpa</span>
                <span className="font-mono font-bold">
                  : {statement.bonusEligibility.accomZeroAlpaEligible ? 'YA' : 'TIDAK'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Bonus 0 A/S/I</span>
                <span className="font-mono font-bold">
                  : {statement.bonusEligibility.fieldZeroAbsenceEligible ? 'YA' : 'TIDAK'}
                </span>
              </div>
            </div>

            {/* 2-Column Pendapatan vs Potongan (Exact Real Payslip Layout) */}
            <div className="grid grid-cols-2 gap-8 text-[10px]">
              {/* Left Column: Pendapatan */}
              <div>
                <div className="mb-1 border-b border-slate-900 pb-0.5 font-extrabold uppercase tracking-wider text-slate-900">
                  Pendapatan
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Gaji Pokok</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.earnings.basicSalary)}
                    </span>
                  </div>
                  {statement.earnings.accomFixed > 0 && (
                    <div className="flex justify-between">
                      <span>
                        Akomodasi Tetap ({statement.profile.accomFixedDays} hari)
                      </span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(statement.earnings.accomFixed)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>
                      Accom Tambahan{' '}
                      {statement.bonusEligibility.accomZeroAlpaEligible ? '(+5rb 0 Alpa)' : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(
                        statement.earnings.accomDaily + statement.earnings.accomZeroAlpaBonus,
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      Jmstek {(statement.profile.jkkRatePct + statement.profile.jkmRatePct).toFixed(2)}%
                    </span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.earnings.jmstekCompanyPassThrough)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>BPJS Kes Perusahaan (Natura)</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.earnings.bpjsKesCompanyNatura)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      Kompensasi U. Lap{' '}
                      {statement.bonusEligibility.fieldZeroAbsenceEligible ? '(+5rb Full)' : ''}
                    </span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.earnings.fieldTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tunj. Kerja Malam ({statement.attendanceSummary.nightDays} NS)</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.earnings.nightShiftTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>Overtime ({fmtNum(statement.attendanceSummary.calcHoursTotal)} idx)</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.earnings.overtimeTotal)}
                    </span>
                  </div>
                  {statement.earnings.naturaTaxAllowance > 0 && (
                    <div className="flex justify-between">
                      <span>Tunj. Pajak Natura</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(statement.earnings.naturaTaxAllowance)}
                      </span>
                    </div>
                  )}
                  {statement.earnings.thrAmount > 0 && (
                    <div className="flex justify-between font-semibold text-blue-700">
                      <span>THR Keagamaan</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(statement.earnings.thrAmount)}
                      </span>
                    </div>
                  )}
                  {statement.earnings.customAllowances.map((item, idx) => (
                    <div key={`ca-${idx}`} className="flex justify-between">
                      <span>{item.label}</span>
                      <span className="font-mono tabular-nums">{fmtNum(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right Column: Potongan */}
              <div>
                <div className="mb-1 border-b border-slate-900 pb-0.5 font-extrabold uppercase tracking-wider text-slate-900">
                  Potongan
                </div>
                <div className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>BPJS Kesehatan Perusahaan</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.bpjsKesCompanyOffset)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Jamsostek {statement.profile.jhtEmpPct}% (JHT)</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.jhtEmployee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>
                      Jmstek {(statement.profile.jkkRatePct + statement.profile.jkmRatePct).toFixed(2)}%
                    </span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.jmstekCompanyOffset)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>BPJS {statement.profile.bpjsKesEmpPct}% Kes</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.bpjsKesEmployee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>BPJS {statement.profile.jpEmpPct}% JP</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.jpEmployee)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>
                      Pajak Penghasilan (PPh21 · TER {statement.deductions.pph21TerCategory}{' '}
                      {statement.deductions.pph21TerRatePct}%)
                    </span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.pph21Amount)}
                    </span>
                  </div>
                  {statement.deductions.naturaTaxOffset > 0 && (
                    <div className="flex justify-between">
                      <span>Pajak Natura</span>
                      <span className="font-mono tabular-nums">
                        {fmtNum(statement.deductions.naturaTaxOffset)}
                      </span>
                    </div>
                  )}
                  {statement.deductions.customDeductions.map((item, idx) => (
                    <div key={`cd-${idx}`} className="flex justify-between">
                      <span>{item.label}</span>
                      <span className="font-mono tabular-nums">{fmtNum(item.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-slate-600">
                    <span>Pembulatan</span>
                    <span className="font-mono tabular-nums">
                      {fmtNum(statement.deductions.roundingAdjustment)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Totals & Net Salary Highlight Row */}
            <div className="mt-2.5 grid grid-cols-2 gap-8 border-y-2 border-slate-900 bg-slate-50 px-2 py-2 text-[11px]">
              <div className="flex items-center justify-between font-extrabold">
                <span>Total Pendapatan</span>
                <span className="font-mono tabular-nums">
                  {fmtNum(statement.earnings.totalGross)}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-700">
                  <span>Total Potongan</span>
                  <span className="font-mono tabular-nums">
                    {fmtNum(statement.deductions.totalDeductions)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-300 pt-1 text-xs font-extrabold text-emerald-800">
                  <span>Gaji Bersih (Take Home Pay)</span>
                  <span className="font-mono text-sm tabular-nums">
                    {formatIdr(statement.netSalary)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bank Transfer & Signature Footer */}
            <div className="mt-3 flex items-end justify-between text-[9.5px]">
              <div>
                <div className="mb-1 text-[9px] text-slate-600">
                  Gaji bersih ditransfer melalui :
                </div>
                <div className="grid grid-cols-3 gap-6">
                  <div>
                    <div className="font-bold text-slate-700">Emp. Bank Acc No</div>
                    <div className="font-mono font-semibold">
                      {statement.profile.bankAccountNo || '-'}
                    </div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-700">Emp. Bank Name</div>
                    <div className="font-semibold">{statement.profile.bankName || '-'}</div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-700">Payment Amount</div>
                    <div className="font-mono font-extrabold text-slate-900">
                      {fmtNum(statement.netSalary)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-center">
                <div className="text-slate-600">
                  {statement.profile.workLocation}, {new Date().toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </div>
                <div className="mt-10 font-bold text-slate-900">
                  ( &nbsp;&nbsp;&nbsp;{statement.employee.fullName}&nbsp;&nbsp;&nbsp; )
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODE 3: OFFICIAL HR PAYROLL SUMMARY REPORT (A4 LANDSCAPE)         */}
      {/* ================================================================= */}
      {mode === 'hr' && hrSummary && (
        <div className="comp-export-scroll mx-auto w-full max-w-[1360px] overflow-x-auto pb-6">
          <div
            ref={sheetRef}
            className="comp-export-sheet mx-auto box-border w-[1280px] overflow-hidden rounded-lg border border-slate-300 bg-white p-5 text-[#0F172A] shadow-sm"
          >
            {/* Header */}
            <div className="mb-3 flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  MINECOLABS · HUMAN RESOURCES &amp; COMPENSATION (CONFIDENTIAL)
                </div>
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  HR PAYROLL SUMMARY &amp; DISBURSEMENT REPORT
                </h1>
                <div className="mt-0.5 font-mono text-[10px] text-slate-700">
                  Periode: <strong>{hrSummary.period.name}</strong> ({hrSummary.period.from} s/d{' '}
                  {hrSummary.period.to} · {hrSummary.period.totalDays} hari)
                </div>
              </div>
              <div className="text-right font-mono text-[9.5px] text-slate-600">
                <div>Dicetak: {new Date().toLocaleString('id-ID')}</div>
                <div>
                  Oleh: {user.fullName} ({user.role})
                </div>
                <div className="mt-0.5 font-bold text-slate-900">
                  Total Karyawan: {hrSummary.totals.employeeCount} · Verified:{' '}
                  {hrSummary.totals.verifiedCount} · Self Input: {hrSummary.totals.selfInputCount}
                </div>
              </div>
            </div>

            {/* 4 Executive Summary Boxes */}
            <div className="mb-4 grid grid-cols-4 gap-3 text-[10px]">
              <div className="rounded border border-slate-300 bg-slate-50 px-3 py-2">
                <div className="text-[9px] font-bold uppercase text-slate-500">
                  Total Gross Payroll
                </div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-slate-900">
                  {formatIdr(hrSummary.totals.totalGross)}
                </div>
                <div className="font-mono text-[8.5px] text-slate-600">
                  Gaji Pokok: {formatIdr(hrSummary.totals.totalBasicSalary)}
                </div>
              </div>
              <div className="rounded border border-slate-300 bg-blue-50/70 px-3 py-2">
                <div className="text-[9px] font-bold uppercase text-blue-700">Total Overtime</div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-blue-900">
                  {formatIdr(hrSummary.totals.totalOvertime)}
                </div>
                <div className="font-mono text-[8.5px] text-slate-600">
                  Tunjangan: {formatIdr(hrSummary.totals.totalAllowances)}
                </div>
              </div>
              <div className="rounded border border-slate-300 bg-rose-50/70 px-3 py-2">
                <div className="text-[9px] font-bold uppercase text-rose-700">
                  Total Deductions
                </div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-rose-900">
                  {formatIdr(hrSummary.totals.totalDeductions)}
                </div>
                <div className="font-mono text-[8.5px] text-slate-600">
                  PPh21: {formatIdr(hrSummary.totals.totalPph21)} · BPJS:{' '}
                  {formatIdr(hrSummary.totals.totalBpjsEmployee)}
                </div>
              </div>
              <div className="rounded border border-emerald-400 bg-emerald-50/80 px-3 py-2">
                <div className="text-[9px] font-bold uppercase text-emerald-800">
                  Total Net Disbursement
                </div>
                <div className="mt-0.5 font-mono text-sm font-extrabold text-emerald-900">
                  {formatIdr(hrSummary.totals.totalNetSalary)}
                </div>
                <div className="font-mono text-[8.5px] text-emerald-700">
                  Take Home Pay ({hrSummary.totals.employeeCount} personel)
                </div>
              </div>
            </div>

            {/* Full Employee Summary Table */}
            <table className="w-full border-collapse border border-slate-800 text-[9px]">
              <thead>
                <tr className="bg-slate-100 font-bold text-slate-900">
                  <th className="border border-slate-700 px-1 py-1 text-center">No</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-left">JDE</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-left">Nama Karyawan</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-left">Dept / Jabatan</th>
                  <th className="border border-slate-700 px-1 py-1 text-center">Grade / PTKP</th>
                  <th className="border border-slate-700 px-1 py-1 text-center">Status</th>
                  <th className="border border-slate-700 px-1 py-1 text-center">H / NS / OT</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">Gaji Pokok</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">Tunjangan</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">Overtime</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">Total Bruto</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">BPJS Emp</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">PPh 21</th>
                  <th className="border border-slate-700 px-1.5 py-1 text-right">Gaji Bersih</th>
                </tr>
              </thead>
              <tbody>
                {hrSummary.rows.map((r, i) => (
                  <tr key={r.employeeId} className={i % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                    <td className="border border-slate-700 px-1 py-1 text-center font-mono">
                      {i + 1}
                    </td>
                    <td className="whitespace-nowrap border border-slate-700 px-1.5 py-1 font-mono font-bold">
                      {r.employeeCode}
                    </td>
                    <td className="whitespace-nowrap border border-slate-700 px-1.5 py-1 font-semibold">
                      {r.fullName}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-[8.5px]">
                      {r.departmentName || '-'} · {r.positionTitle || '-'}
                    </td>
                    <td className="whitespace-nowrap border border-slate-700 px-1 py-1 text-center font-mono text-[8.5px]">
                      {r.gradeLabel} · {r.ptkpStatus}
                    </td>
                    <td className="whitespace-nowrap border border-slate-700 px-1 py-1 text-center font-mono text-[8px] font-bold">
                      <span
                        style={{
                          color: r.isHrVerified ? '#166534' : '#B45309',
                        }}
                      >
                        {r.isHrVerified ? 'VERIFIED' : 'SELF'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap border border-slate-700 px-1 py-1 text-center font-mono tabular-nums">
                      {r.workDays}H / {r.nightDays}NS / {r.overtimeHours}j
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono tabular-nums">
                      {fmtNum(r.basicSalary, 0)}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono tabular-nums">
                      {fmtNum(r.allowancesTotal, 0)}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono font-semibold tabular-nums text-blue-800">
                      {fmtNum(r.overtimeTotal, 0)}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono font-semibold tabular-nums">
                      {fmtNum(r.totalGross, 0)}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono tabular-nums text-rose-700">
                      {fmtNum(r.bpjsEmployeeTotal, 0)}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono tabular-nums text-rose-700">
                      {fmtNum(r.pph21Amount, 0)}
                    </td>
                    <td className="border border-slate-700 px-1.5 py-1 text-right font-mono font-extrabold tabular-nums text-emerald-800">
                      {fmtNum(r.netSalary, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-200 font-mono text-[9.5px] font-extrabold tabular-nums">
                  <td colSpan={7} className="border border-slate-800 px-2 py-1.5 font-sans">
                    GRAND TOTAL ({hrSummary.totals.employeeCount} KARYAWAN)
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right">
                    {fmtNum(hrSummary.totals.totalBasicSalary, 0)}
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right">
                    {fmtNum(hrSummary.totals.totalAllowances, 0)}
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right text-blue-900">
                    {fmtNum(hrSummary.totals.totalOvertime, 0)}
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right">
                    {fmtNum(hrSummary.totals.totalGross, 0)}
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right text-rose-800">
                    {fmtNum(hrSummary.totals.totalBpjsEmployee, 0)}
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right text-rose-800">
                    {fmtNum(hrSummary.totals.totalPph21, 0)}
                  </td>
                  <td className="border border-slate-800 px-1.5 py-1.5 text-right text-emerald-900">
                    {fmtNum(hrSummary.totals.totalNetSalary, 0)}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Approval Signature Block */}
            <div className="mt-4 grid grid-cols-12 gap-4 border-t border-slate-300 pt-3">
              <div className="col-span-6 rounded border border-slate-300 bg-slate-50 p-2.5 text-[8.5px] text-slate-700">
                <div className="mb-1 font-extrabold uppercase text-slate-900">
                  Catatan Perhitungan &amp; Kerahasiaan
                </div>
                <ul className="list-disc space-y-0.5 pl-4">
                  <li>
                    Periode Tutup Buku standar tanggal 16 bulan sebelumnya s/d tanggal 15 bulan
                    berjalan.
                  </li>
                  <li>
                    Perhitungan Lembur mengikuti PP 35/2021 (Tarif/Jam = Dasar Upah / 173; Day 8j
                    reg / Night 7j reg; Hari ke-6 / Libur = L 33–35 calc hours).
                  </li>
                  <li>
                    PPh 21 dihitung menggunakan Tarif Efektif Rata-rata (TER A/B/C) sesuai PP
                    58/2023 berdasarkan status PTKP.
                  </li>
                </ul>
              </div>
              <div className="col-span-6 grid grid-cols-3 gap-2 text-center text-[8.5px]">
                {[
                  { role: 'Prepared By', title: 'HR Payroll Admin' },
                  { role: 'Reviewed By', title: 'Finance & Tax Controller' },
                  { role: 'Approved By', title: 'Site Manager / Director' },
                ].map((sig) => (
                  <div
                    key={sig.role}
                    className="flex flex-col justify-between rounded border border-slate-400 p-2"
                  >
                    <div className="font-bold text-slate-900">{sig.role}</div>
                    <div className="my-6 border-b border-dashed border-slate-400" />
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

export default function CompensationPrintPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-600">
          Menyiapkan Compensation Export Studio (HD PNG &amp; PDF A4)...
        </div>
      }
    >
      <CompensationPrintContent />
    </Suspense>
  );
}
