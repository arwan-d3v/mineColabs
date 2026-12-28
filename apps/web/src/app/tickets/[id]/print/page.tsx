'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Camera, FileText, MapPin, Printer } from 'lucide-react';
import {
  groupMediaAttachmentsForPrint,
  MediaAttachmentDto,
  MediaEntityType,
  TicketDto,
} from '@minecolabs/shared';
import { Button } from '@/components/ui/Button';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

/**
 * Printable A4 usable content height at 96 DPI:
 * 297mm - 24mm (12mm top + 12mm bottom @page margin) = 273mm ≈ 1031.8px.
 * Use 1000px safe threshold so slight printer/font variance never orphans signatures or photos.
 */
const A4_SINGLE_PAGE_MAX_PX = 1000;

type PaginationMode = 'auto' | 'single' | 'split-final';
type PhotoGridCols = 2 | 3;

const STAGE_PRINT_META: Record<
  'BEFORE' | 'PROGRESS' | 'AFTER' | 'DOCUMENT',
  { title: string; badgeClass: string }
> = {
  BEFORE: {
    title: 'BEFORE — Pre-Work / Initial Condition',
    badgeClass: 'border-amber-400 bg-amber-50 text-amber-900',
  },
  PROGRESS: {
    title: 'PROGRESS — Execution & Repair Steps',
    badgeClass: 'border-blue-400 bg-blue-50 text-blue-900',
  },
  AFTER: {
    title: 'AFTER — Post-Work Verification & Completion',
    badgeClass: 'border-emerald-400 bg-emerald-50 text-emerald-900',
  },
  DOCUMENT: {
    title: 'DOCUMENT — Supporting Visual Evidence',
    badgeClass: 'border-slate-400 bg-slate-100 text-slate-800',
  },
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

function PrintWorkOrderContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [media, setMedia] = useState<MediaAttachmentDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Print customization controls
  const [paginationMode, setPaginationMode] = useState<PaginationMode>('auto');
  const [includeMediaAppendix, setIncludeMediaAppendix] = useState(true);
  const [photoCols, setPhotoCols] = useState<PhotoGridCols>(2);
  const [useFilteredMediaIds, setUseFilteredMediaIds] = useState(true);

  // Smart A4 page-count measurement
  const topFlowRef = useRef<HTMLDivElement | null>(null);
  const closingBlockRef = useRef<HTMLDivElement | null>(null);
  const mediaAppendixRef = useRef<HTMLDivElement | null>(null);
  const [autoMultiPageClosing, setAutoMultiPageClosing] = useState(false);
  const [autoBreakMediaAppendix, setAutoBreakMediaAppendix] = useState(false);
  const [estimatedPages, setEstimatedPages] = useState(1);

  const requestedMediaIds = useMemo(() => {
    const raw = searchParams.get('mediaIds');
    if (!raw) return null;
    const ids = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return ids.length > 0 ? new Set(ids) : null;
  }, [searchParams]);

  const activeMedia = useMemo(() => {
    if (!includeMediaAppendix) return [];
    if (requestedMediaIds && useFilteredMediaIds) {
      return media.filter((m) => requestedMediaIds.has(m.id));
    }
    return media;
  }, [media, includeMediaAppendix, requestedMediaIds, useFilteredMediaIds]);

  const groupedMedia = useMemo(
    () => groupMediaAttachmentsForPrint(activeMedia),
    [activeMedia],
  );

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
    const mediaH = mediaAppendixRef.current
      ? mediaAppendixRef.current.getBoundingClientRect().height
      : 0;

    const mainCombined = topH + closingH + 20;
    const closingNeedsBreak = mainCombined > A4_SINGLE_PAGE_MAX_PX;
    setAutoMultiPageClosing(closingNeedsBreak);

    let pagesBeforeMedia = 1;
    let remainingOnLastMainPage = A4_SINGLE_PAGE_MAX_PX - mainCombined;
    if (closingNeedsBreak) {
      const pagesForTop = Math.max(1, Math.ceil(topH / A4_SINGLE_PAGE_MAX_PX));
      const pagesForClosing = Math.max(1, Math.ceil(closingH / A4_SINGLE_PAGE_MAX_PX));
      pagesBeforeMedia = pagesForTop + pagesForClosing;
      remainingOnLastMainPage =
        pagesForClosing * A4_SINGLE_PAGE_MAX_PX - closingH;
    }

    if (mediaH <= 0) {
      setAutoBreakMediaAppendix(false);
      setEstimatedPages(pagesBeforeMedia);
      return;
    }

    // Put Section 6 Appendix on its own dedicated page whenever it wouldn't fit comfortably below Section 5
    const mediaNeedsBreak = mediaH + 24 > remainingOnLastMainPage;
    setAutoBreakMediaAppendix(mediaNeedsBreak);

    if (mediaNeedsBreak) {
      const pagesForMedia = Math.max(1, Math.ceil(mediaH / A4_SINGLE_PAGE_MAX_PX));
      setEstimatedPages(pagesBeforeMedia + pagesForMedia);
    } else {
      setEstimatedPages(pagesBeforeMedia);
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
  }, [ticket, activeMedia, photoCols, includeMediaAppendix, measureLayout]);

  const pushClosingToFinalPage =
    paginationMode === 'split-final' ||
    (paginationMode === 'auto' && autoMultiPageClosing);

  const pushMediaToAppendixPage =
    groupedMedia.totalCount > 0 &&
    (paginationMode === 'split-final' ||
      (paginationMode === 'auto' && autoBreakMediaAppendix));

  const totalManHours = useMemo(() => {
    return (ticket?.manpower ?? []).reduce((sum, m) => sum + (Number(m.manHours) || 0), 0);
  }, [ticket]);

  if (isLoading || !user) return null;

  let runningFigureNo = 0;

  return (
    <div className="min-h-screen bg-[#E9EEF4] px-4 py-6 text-[#0F172A] print:bg-white print:p-0">
      {/* Screen-only Action Toolbar */}
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-panel border border-[#DCE3EB] bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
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
              {estimatedPages === 1
                ? '1 A4 Page (Proportional)'
                : `~${estimatedPages} A4 Pages${
                    pushMediaToAppendixPage ? ' · Sec 6 Photo Appendix' : ''
                  }`}
            </span>
          )}

          {requestedMediaIds && (
            <button
              type="button"
              onClick={() => setUseFilteredMediaIds((prev) => !prev)}
              className="rounded-ctrl border border-[#2478D4]/40 bg-[#EDF5FE] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#1D63B8] hover:bg-[#DCEBFC]"
            >
              {useFilteredMediaIds
                ? `Checklist Filter (${activeMedia.length}/${media.length}) · Show All`
                : `Showing All (${media.length}) · Use Checklist`}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {media.length > 0 && (
            <>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-ctrl border border-[#C2CDD9] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#172333]">
                <input
                  type="checkbox"
                  checked={includeMediaAppendix}
                  onChange={(e) => setIncludeMediaAppendix(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#2478D4]"
                />
                <Camera className="h-3.5 w-3.5 text-[#2478D4]" aria-hidden="true" />
                <span>Lampiran ({media.length})</span>
              </label>

              {includeMediaAppendix && groupedMedia.photos.length > 0 && (
                <select
                  value={photoCols}
                  onChange={(e) => setPhotoCols(Number(e.target.value) as PhotoGridCols)}
                  aria-label="Photo grid columns"
                  className="rounded-ctrl border border-[#C2CDD9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172333]"
                >
                  <option value={2}>Foto: 2 Kolom (Besar / Jelas)</option>
                  <option value={3}>Foto: 3 Kolom (Ringkas)</option>
                </select>
              )}
            </>
          )}

          <select
            value={paginationMode}
            onChange={(e) => setPaginationMode(e.target.value as PaginationMode)}
            aria-label="Print pagination mode"
            className="rounded-ctrl border border-[#C2CDD9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172333]"
          >
            <option value="auto">Pagination: Auto (Smart A4)</option>
            <option value="single">Force Continuous</option>
            <option value="split-final">Force Split Final &amp; Appendix</option>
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

          {/* Screen-only Page Break Preview Divider for Sec 4 & 5 */}
          {pushClosingToFinalPage && (
            <div className="no-print my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[#2478D4]">
              <div className="h-px flex-1 border-t border-dashed border-[#2478D4]" />
              <span>A4 Page Break — Sections 4 &amp; 5 (Materials &amp; Signatures)</span>
              <div className="h-px flex-1 border-t border-dashed border-[#2478D4]" />
            </div>
          )}

          {/* CLOSING BLOCK: 4. List Material + 5. Authorization & Approval */}
          <div
            ref={closingBlockRef}
            className={pushClosingToFinalPage ? 'print-break-before-page' : ''}
          >
            {pushClosingToFinalPage && (
              <div className="mb-4 flex items-center justify-between border-b border-slate-400 pb-2 text-xs">
                <div className="font-bold uppercase tracking-wider text-[#172333]">
                  MineColabs · Work Order Materials &amp; Authorization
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
          </div>

          {/* 6. FIELD PHOTO & DOCUMENT EVIDENCE APPENDIX
              Grouped cleanly by stage (BEFORE -> PROGRESS -> AFTER -> DOCUMENT),
              with dedicated A4 page break & per-card break-inside: avoid so NO photo is sliced! */}
          {groupedMedia.totalCount > 0 && (
            <>
              {pushMediaToAppendixPage && (
                <div className="no-print my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[#2478D4]">
                  <div className="h-px flex-1 border-t border-dashed border-[#2478D4]" />
                  <span>
                    A4 Page Break — Section 6 Photo &amp; Document Evidence Appendix ({groupedMedia.totalCount} Files)
                  </span>
                  <div className="h-px flex-1 border-t border-dashed border-[#2478D4]" />
                </div>
              )}

              <div
                ref={mediaAppendixRef}
                className={pushMediaToAppendixPage ? 'print-break-before-page' : 'mt-6'}
              >
                {pushMediaToAppendixPage && (
                  <div className="mb-4 flex items-center justify-between border-b-2 border-[#172333] pb-2 text-xs">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-widest text-[#2478D4]">
                        MineColabs · Field Documentation Appendix
                      </div>
                      <div className="font-bold uppercase tracking-wider text-[#172333]">
                        Work Order Photo &amp; Document Evidence
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-[#0F172A]">{ticket.code}</div>
                      <div className="text-[10.5px] text-slate-600">
                        {ticket.equipment ? ticket.equipment.assetCode : 'GENERAL'} ·{' '}
                        {groupedMedia.photos.length} Photo(s) · {groupedMedia.documents.length} PDF
                      </div>
                    </div>
                  </div>
                )}

                <section>
                  <h2 className="wo-print-stage-heading mb-3 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-[#172333]">
                    6. Field Photo &amp; Document Evidence ({groupedMedia.totalCount} Attached)
                  </h2>

                  {/* Photo Evidence Stages (BEFORE -> PROGRESS -> AFTER -> DOCUMENT) */}
                  <div className="space-y-4">
                    {groupedMedia.photoStages.map((group) => {
                      const stageMeta = STAGE_PRINT_META[group.stage];
                      return (
                        <div key={group.stage} className="space-y-2">
                          <div className="wo-print-stage-heading flex items-center justify-between border-b border-slate-200 pb-1">
                            <span
                              className={`inline-block rounded border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${stageMeta.badgeClass}`}
                            >
                              {stageMeta.title}
                            </span>
                            <span className="font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                              {group.items.length} photo(s)
                            </span>
                          </div>

                          <div
                            className={`grid gap-3 ${
                              photoCols === 3 ? 'grid-cols-3' : 'grid-cols-2'
                            }`}
                          >
                            {group.items.map((att) => {
                              runningFigureNo += 1;
                              const figNo = runningFigureNo;
                              return (
                                <figure
                                  key={att.id}
                                  className="wo-print-photo-card flex flex-col overflow-hidden rounded border border-slate-300 bg-white"
                                >
                                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[9.5px] font-bold text-[#172333]">
                                    <span>
                                      FIG {figNo} · {att.category}
                                    </span>
                                    <span className="font-normal text-slate-500 tabular-nums">
                                      {new Date(att.capturedAt || att.createdAt).toLocaleString()}
                                    </span>
                                  </div>

                                  <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-slate-100">
                                    {/* Full-resolution eager image so actual A4 paper print is sharp & never blank */}
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={att.url}
                                      alt={att.caption || att.originalFilename}
                                      loading="eager"
                                      onLoad={measureLayout}
                                      className="h-full w-full object-contain"
                                    />
                                  </div>

                                  <figcaption className="space-y-1 border-t border-slate-200 bg-white p-2 text-[10.5px] leading-snug">
                                    <div className="font-semibold text-[#0F172A]">
                                      {att.caption || att.originalFilename}
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[9.5px] text-slate-500 tabular-nums">
                                      <span>
                                        By: {att.uploadedBy?.fullName ?? '—'} ·{' '}
                                        {formatFileSize(att.sizeBytes)}
                                      </span>
                                      {att.gpsLat !== null && att.gpsLng !== null && (
                                        <span className="inline-flex items-center gap-0.5 text-slate-700">
                                          <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                                          {att.gpsLat.toFixed(5)}, {att.gpsLng.toFixed(5)}
                                        </span>
                                      )}
                                    </div>
                                  </figcaption>
                                </figure>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Structured Table for Attached PDF Documents */}
                  {groupedMedia.documents.length > 0 && (
                    <div className="mt-5">
                      <h3 className="wo-print-stage-heading mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                        Attached PDF / Technical Documents ({groupedMedia.documents.length})
                      </h3>
                      <table className="w-full border-collapse border border-slate-300 text-xs">
                        <thead>
                          <tr className="bg-slate-100 text-left">
                            <th className="w-8 border border-slate-300 px-2 py-1.5 text-center">
                              No
                            </th>
                            <th className="border border-slate-300 px-2 py-1.5">Filename</th>
                            <th className="border border-slate-300 px-2 py-1.5">
                              Description / Caption
                            </th>
                            <th className="w-20 border border-slate-300 px-2 py-1.5 text-right">
                              Size
                            </th>
                            <th className="border border-slate-300 px-2 py-1.5">Uploaded By</th>
                            <th className="w-36 border border-slate-300 px-2 py-1.5">
                              Timestamp
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {groupedMedia.documents.map((doc, idx) => (
                            <tr key={doc.id}>
                              <td className="border border-slate-300 px-2 py-1.5 text-center font-mono tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono font-semibold text-[#0F172A]">
                                {doc.originalFilename}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5">
                                {doc.caption || '—'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 text-right font-mono tabular-nums">
                                {formatFileSize(doc.sizeBytes)}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5">
                                {doc.uploadedBy?.fullName ?? '—'}
                              </td>
                              <td className="border border-slate-300 px-2 py-1.5 font-mono text-[10.5px] tabular-nums">
                                {new Date(doc.capturedAt || doc.createdAt).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            </>
          )}
        </article>
      )}
    </div>
  );
}

export default function PrintWorkOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#E9EEF4] px-4 py-10 text-center text-sm text-slate-500">
          Preparing printable Work Order sheet...
        </div>
      }
    >
      <PrintWorkOrderContent />
    </Suspense>
  );
}
