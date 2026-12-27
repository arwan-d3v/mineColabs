'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, FileText, Printer } from 'lucide-react';
import { MediaAttachmentDto, MediaEntityType, TicketDto } from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

/**
 * Printable A4 usable content height at 96 DPI:
 * 297mm - 24mm (12mm top + 12mm bottom @page margin) = 273mm ≈ 1031.8px.
 * Use 1005px safe threshold so slight printer/font variance never orphans Section 5.
 */
const A4_SINGLE_PAGE_MAX_PX = 1005;

type PaginationMode = 'auto' | 'single' | 'split-final';

function WorkOrderCodeMatrix({ code }: { code: string }) {
  const cells = useMemo(() => {
    const grid: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < code.length; i++) {
      hash ^= code.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        const topLeft = r < 3 && c < 3;
        const topRight = r < 3 && c > 5;
        const bottomLeft = r > 5 && c < 3;
        if (topLeft || topRight || bottomLeft) {
          const isBorder =
            r === 0 || r === 2 || r === 6 || r === 8 || c === 0 || c === 2 || c === 6 || c === 8;
          const isCenter = (r === 1 && c === 1) || (r === 1 && c === 7) || (r === 7 && c === 1);
          grid.push(isBorder || isCenter);
        } else {
          hash = Math.imul(hash ^ (r * 31 + c * 17), 2246822519);
          grid.push(((hash >>> 24) & 1) === 1);
        }
      }
    }
    return grid;
  }, [code]);

  return (
    <svg
      width="68"
      height="68"
      viewBox="0 0 90 90"
      role="img"
      aria-label={`Work Order Matrix ${code}`}
      className="border border-slate-300 bg-white p-1"
    >
      {cells.map((on, idx) =>
        on ? (
          <rect
            key={idx}
            x={(idx % 9) * 10}
            y={Math.floor(idx / 9) * 10}
            width="10"
            height="10"
            fill="#0f172a"
          />
        ) : null,
      )}
    </svg>
  );
}

export default function PrintWorkOrderPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [media, setMedia] = useState<MediaAttachmentDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Smart A4 page-count measurement
  const topFlowRef = useRef<HTMLDivElement | null>(null);
  const closingBlockRef = useRef<HTMLDivElement | null>(null);
  const [autoMultiPage, setAutoMultiPage] = useState(false);
  const [estimatedPages, setEstimatedPages] = useState(1);
  const [paginationMode, setPaginationMode] = useState<PaginationMode>('auto');

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user || !params.id) return;
    Promise.all([
      apiFetch<TicketDto>(`/tickets/${params.id}`),
      apiFetch<MediaAttachmentDto[]>(
        `/media?entityType=${MediaEntityType.TICKET}&entityId=${encodeURIComponent(params.id)}`,
      ).catch(() => [] as MediaAttachmentDto[]),
    ])
      .then(([data, files]) => {
        setTicket(data);
        setMedia(files);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load work order'),
      );
  }, [user, params.id]);

  const measureLayout = useCallback(() => {
    if (!topFlowRef.current || !closingBlockRef.current) return;
    const topH = topFlowRef.current.getBoundingClientRect().height;
    const closingH = closingBlockRef.current.getBoundingClientRect().height;
    const combinedH = topH + closingH + 20; // gap between top flow & closing block

    if (combinedH <= A4_SINGLE_PAGE_MAX_PX) {
      setAutoMultiPage(false);
      setEstimatedPages(1);
    } else {
      setAutoMultiPage(true);
      const pagesForTop = Math.max(1, Math.ceil(topH / A4_SINGLE_PAGE_MAX_PX));
      const pagesForClosing = Math.max(1, Math.ceil(closingH / A4_SINGLE_PAGE_MAX_PX));
      setEstimatedPages(pagesForTop + pagesForClosing);
    }
  }, []);

  useEffect(() => {
    if (!ticket) return;
    const raf = requestAnimationFrame(measureLayout);
    window.addEventListener('resize', measureLayout);
    window.addEventListener('beforeprint', measureLayout);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measureLayout);
      window.removeEventListener('beforeprint', measureLayout);
    };
  }, [ticket, measureLayout]);

  const pushClosingToFinalPage =
    paginationMode === 'split-final' ||
    (paginationMode === 'auto' && autoMultiPage);

  const totalManHours = useMemo(() => {
    return (ticket?.manpower ?? []).reduce((sum, m) => sum + (Number(m.manHours) || 0), 0);
  }, [ticket]);

  if (isLoading || !user) return null;

  return (
    <div className="min-h-screen bg-[#E9EEF4] px-4 py-6 text-[#0F172A] print:bg-white print:p-0">
      {/* Screen-only Action Toolbar */}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-panel border border-[#DCE3EB] bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <Link
            href={params.id ? `/tickets/${params.id}` : '/'}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172333] hover:text-[#2478D4]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Work Order
          </Link>

          {ticket && (
            <span className="inline-flex items-center gap-1.5 rounded-ctrl border border-[#DCE3EB] bg-[#F2F5F9] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#172333] tabular-nums">
              <FileText className="h-3.5 w-3.5 text-[#2478D4]" aria-hidden="true" />
              {pushClosingToFinalPage
                ? `Multi-Page (~${Math.max(2, estimatedPages)} pg) · Sec 4 & 5 on Final Page`
                : 'Single Page (1 A4 · Proportional)'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={paginationMode}
            onChange={(e) => setPaginationMode(e.target.value as PaginationMode)}
            aria-label="Print pagination mode"
            className="rounded-ctrl border border-[#C2CDD9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172333]"
          >
            <option value="auto">Pagination: Auto (Smart A4)</option>
            <option value="single">Force Continuous (1-Page Fit)</option>
            <option value="split-final">Force Sec 4 &amp; 5 on Final Page</option>
          </select>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              measureLayout();
              window.print();
            }}
            disabled={!ticket}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print / Save PDF (A4)</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-auto max-w-[210mm] rounded-ctrl border border-red-300 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      )}

      {!ticket ? (
        <div className="mx-auto max-w-[210mm] rounded-panel bg-white p-10 text-center text-sm text-slate-500 shadow">
          Preparing printable Work Order sheet...
        </div>
      ) : (
        <article className="wo-print-doc mx-auto max-w-[210mm] bg-white p-8 shadow-md print:max-w-none print:p-0 print:shadow-none">
          {/* TOP FLOW: Header + 1. Job Details + 2. Work Done + 3. Man Power */}
          <div ref={topFlowRef}>
            {/* DOCUMENT HEADER */}
            <header className="flex items-start justify-between gap-4 border-b-2 border-[#172333] pb-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#2478D4]">
                  MineColabs · Mining FMS Operations
                </div>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0F172A]">
                  WORK ORDER / MAINTENANCE JOB CARD
                </h1>
                <div className="mt-1 text-xs text-slate-600">
                  Printed: {new Date().toLocaleString()} · Generated by {user.fullName}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-mono text-lg font-bold text-[#0F172A] tabular-nums">
                    {ticket.code}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold uppercase text-slate-700">
                    {ticket.workType} · {ticket.priority}
                  </div>
                  <div className="mt-0.5 inline-block rounded border border-slate-400 px-2 py-0.5 font-mono text-[11px] font-bold uppercase">
                    {ticket.status.replace(/_/g, ' ')}
                  </div>
                </div>
                <WorkOrderCodeMatrix code={ticket.code} />
              </div>
            </header>

            {/* 1. JOB DETAILS */}
            <section className="mt-5">
              <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                1. Job Details &amp; Asset Identification
              </h2>
              <table className="w-full border-collapse text-xs">
                <tbody>
                  <tr className="border-b border-slate-200">
                    <td className="w-36 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Job Title
                    </td>
                    <td colSpan={3} className="px-2.5 py-1.5 font-bold text-[#0F172A]">
                      {ticket.title}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Equipment / Asset
                    </td>
                    <td className="px-2.5 py-1.5 font-mono">
                      {ticket.equipment
                        ? `${ticket.equipment.assetCode} — ${ticket.equipment.name}`
                        : 'General / Non-Asset'}
                    </td>
                    <td className="w-36 bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Model / Category
                    </td>
                    <td className="px-2.5 py-1.5">
                      {ticket.equipment
                        ? `${ticket.equipment.model ?? '—'} (${ticket.equipment.category})`
                        : '—'}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Site / Department
                    </td>
                    <td className="px-2.5 py-1.5">
                      {ticket.site?.name ?? '—'}
                      {ticket.department ? ` / ${ticket.department.name}` : ''}
                    </td>
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Exact Location
                    </td>
                    <td className="px-2.5 py-1.5">{ticket.siteArea || '—'}</td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Failure Category
                    </td>
                    <td className="px-2.5 py-1.5">
                      {ticket.category
                        ? `${ticket.category.code} — ${ticket.category.name}`
                        : '—'}
                    </td>
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      SLA Target
                    </td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums">
                      {ticket.slaDueAt ? new Date(ticket.slaDueAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                  <tr className="border-b border-slate-200">
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Reported By
                    </td>
                    <td className="px-2.5 py-1.5">
                      {ticket.reporter.fullName} ({new Date(ticket.createdAt).toLocaleString()})
                    </td>
                    <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                      Active / Hold Time
                    </td>
                    <td className="px-2.5 py-1.5 font-mono tabular-nums">
                      Active: {ticket.activeRepairMinutes}m · Hold: {ticket.holdWaitMinutes}m
                    </td>
                  </tr>
                  {(ticket.permitReference || ticket.holdReason) && (
                    <tr className="border-b border-slate-200">
                      <td className="bg-slate-50 px-2.5 py-1.5 font-semibold text-slate-700">
                        Permit / Hold Note
                      </td>
                      <td colSpan={3} className="px-2.5 py-1.5">
                        {ticket.permitReference ? `Ref: ${ticket.permitReference} — ` : ''}
                        {ticket.holdReason || '—'}
                      </td>
                    </tr>
                  )}
                  <tr className="border-b border-slate-200">
                    <td className="bg-slate-50 px-2.5 py-1.5 align-top font-semibold text-slate-700">
                      Fault / Scope
                    </td>
                    <td colSpan={3} className="whitespace-pre-wrap px-2.5 py-1.5 leading-relaxed">
                      {ticket.description}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* 2. WORK DONE & TECHNICAL VERIFICATION */}
            <section className="mt-5">
              <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                2. Work Done, Root Cause &amp; Commissioning Results
              </h2>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="w-12 border border-slate-300 px-2 py-1.5 text-center">Step</th>
                    <th className="border border-slate-300 px-2 py-1.5">Work Performed</th>
                    <th className="border border-slate-300 px-2 py-1.5">Root Cause / Action</th>
                    <th className="border border-slate-300 px-2 py-1.5">Verification / Test</th>
                  </tr>
                </thead>
                <tbody>
                  {ticket.workDone && ticket.workDone.length > 0 ? (
                    ticket.workDone.map((wd) => (
                      <tr key={wd.id}>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-mono font-bold tabular-nums">
                          {wd.stepNumber}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-medium">
                          {wd.description}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5">
                          {wd.rootCause && (
                            <div>
                              <strong>RC:</strong> {wd.rootCause}
                            </div>
                          )}
                          {wd.actionTaken && (
                            <div>
                              <strong>Action:</strong> {wd.actionTaken}
                            </div>
                          )}
                          {!wd.rootCause && !wd.actionTaken && '—'}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5">
                          {wd.testResult || '—'}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={4}
                        className="border border-slate-300 px-2 py-3 text-center text-slate-500"
                      >
                        Work done checklist pending field completion.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>

            {/* 3. MAN POWER ALLOCATION */}
            <section className="mt-5">
              <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                3. Man Power Allocation
              </h2>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="w-8 border border-slate-300 px-2 py-1.5 text-center">No</th>
                    <th className="w-24 border border-slate-300 px-2 py-1.5">NIK</th>
                    <th className="border border-slate-300 px-2 py-1.5">Personnel Name</th>
                    <th className="border border-slate-300 px-2 py-1.5">Role in Job</th>
                    <th className="border border-slate-300 px-2 py-1.5">Task Notes</th>
                    <th className="w-24 border border-slate-300 px-2 py-1.5 text-right">
                      Man-Hours
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ticket.manpower && ticket.manpower.length > 0 ? (
                    ticket.manpower.map((mp, i) => (
                      <tr key={mp.id}>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                          {i + 1}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono font-semibold tabular-nums">
                          {mp.employee.employeeCode}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                          {mp.employee.fullName}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px]">
                          {mp.roleInJob}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5">
                          {mp.notes || '—'}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                          {Number(mp.manHours).toFixed(1)} h
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={6}
                        className="border border-slate-300 px-2 py-3 text-center text-slate-500"
                      >
                        No manpower recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={5} className="border border-slate-300 px-2 py-1.5 text-right">
                      Total Man-Hours
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                      {totalManHours.toFixed(1)} h
                    </td>
                  </tr>
                </tfoot>
              </table>
            </section>
          </div>

          {/* Visual Page-Break Divider on Screen ONLY when Multi-Page Final-Page Split is Active */}
          {pushClosingToFinalPage && (
            <div className="no-print my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[#2478D4]">
              <div className="h-px flex-1 border-t border-dashed border-[#2478D4]" />
              <span>Page Break — Sections 4 &amp; 5 Placed on Final Page</span>
              <div className="h-px flex-1 border-t border-dashed border-[#2478D4]" />
            </div>
          )}

          {/* CLOSING BLOCK: 4. List Material + 5. Authorization & Approval
              Automatically starts on the final A4 page if document > 1 page;
              stays proportional on Page 1 when everything fits on 1 page. */}
          <div
            ref={closingBlockRef}
            className={pushClosingToFinalPage ? 'print-break-before-page' : ''}
          >
            {/* Compact continuation header visible ONLY when Sections 4 & 5 move to final page */}
            {pushClosingToFinalPage && (
              <div className="mb-4 flex items-center justify-between border-b border-slate-400 pb-2 text-xs">
                <div className="font-bold uppercase tracking-wider text-[#172333]">
                  MineColabs · Work Order Final Page — Materials &amp; Approval
                </div>
                <div className="font-mono font-bold text-[#0F172A] tabular-nums">
                  {ticket.code} · {ticket.equipment?.assetCode ?? 'GEN'}
                </div>
              </div>
            )}

            {/* 4. LIST MATERIAL / SPAREPART */}
            <section className={pushClosingToFinalPage ? 'mt-2' : 'mt-5'}>
              <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                4. List Material &amp; Spareparts
              </h2>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100 text-left">
                    <th className="w-8 border border-slate-300 px-2 py-1.5 text-center">No</th>
                    <th className="border border-slate-300 px-2 py-1.5">Part Number</th>
                    <th className="border border-slate-300 px-2 py-1.5">Description</th>
                    <th className="w-16 border border-slate-300 px-2 py-1.5 text-right">Req</th>
                    <th className="w-16 border border-slate-300 px-2 py-1.5 text-right">Used</th>
                    <th className="w-14 border border-slate-300 px-2 py-1.5">Unit</th>
                    <th className="border border-slate-300 px-2 py-1.5">MR / PR No.</th>
                    <th className="border border-slate-300 px-2 py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ticket.materials && ticket.materials.length > 0 ? (
                    ticket.materials.map((m, i) => (
                      <tr key={m.id}>
                        <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                          {i + 1}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono font-semibold">
                          {m.partNumber}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5">{m.name}</td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                          {m.qtyRequested}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 text-right font-mono font-bold tabular-nums">
                          {m.qtyUsed}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5">{m.unit}</td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono">
                          {m.mrNumber || '—'}
                        </td>
                        <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px]">
                          {m.status}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={8}
                        className="border border-slate-300 px-2 py-3 text-center text-slate-500"
                      >
                        No materials or spareparts required / recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>

            {/* 5. AUTHORIZATION & APPROVAL */}
            <section className="print-avoid-break mt-6">
              <h2 className="mb-3 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                5. Authorization &amp; Approval
              </h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { title: 'Reported By', name: ticket.reporter?.fullName ?? '________________' },
                  {
                    title: 'Lead Technician',
                    name: ticket.assignee?.fullName ?? '________________',
                  },
                  { title: 'HSE / Permit Officer', name: '________________' },
                  {
                    title: 'Supervisor / Approver',
                    name: ticket.approver?.fullName ?? '________________',
                  },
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
                      <div className="text-[10px] text-slate-500">Date: ____/____/20__</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 6. FIELD PHOTO EVIDENCE APPENDIX (Rendered when attachments exist) */}
            {media.length > 0 && (
              <section className="print-avoid-break mt-6">
                <h2 className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                  6. Field Photo &amp; Document Evidence ({media.length})
                </h2>
                <div className="grid grid-cols-3 gap-2.5">
                  {media.slice(0, 6).map((att) => (
                    <div
                      key={att.id}
                      className="overflow-hidden rounded border border-slate-300 bg-slate-50 p-1.5 text-[10px]"
                    >
                      {att.mimeType === 'application/pdf' ? (
                        <div className="flex h-24 items-center justify-center bg-slate-100 font-mono text-[10px] font-semibold text-slate-600">
                          PDF: {att.originalFilename}
                        </div>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={att.thumbUrl || att.url}
                          alt={att.caption || att.originalFilename}
                          className="h-24 w-full object-cover"
                        />
                      )}
                      <div className="mt-1 flex items-center justify-between gap-1 font-mono font-bold text-[#172333]">
                        <span>{att.category}</span>
                        {att.gpsLat !== null && att.gpsLng !== null && (
                          <span className="text-[9px] text-slate-500">
                            {att.gpsLat.toFixed(4)}, {att.gpsLng.toFixed(4)}
                          </span>
                        )}
                      </div>
                      {att.caption && (
                        <div className="truncate text-slate-600">{att.caption}</div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
