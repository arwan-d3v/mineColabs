'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { ClayCard } from '@/components/ui/Surface';
import { useI18n } from '@/lib/i18n-context';

interface InstructionCalloutProps {
  tone?: 'info' | 'warning' | 'critical';
  title: string;
  summary?: string;
  steps?: Array<{ label: string; detail: string }>;
  collapsible?: boolean;
  defaultOpen?: boolean;
  className?: string;
}

export function InstructionCallout({
  tone = 'info',
  title,
  summary,
  steps,
  collapsible = true,
  defaultOpen = false,
  className = '',
}: InstructionCalloutProps) {
  const [open, setOpen] = useState(defaultOpen);
  const { t } = useI18n();

  const toneStyles =
    tone === 'critical'
      ? {
          wrap: 'border-status-critical-border bg-status-critical-bg/75',
          title: 'text-status-critical',
          icon: ShieldAlert,
        }
      : tone === 'warning'
        ? {
            wrap: 'border-status-warning-border bg-status-warning-bg/75',
            title: 'text-status-warning',
            icon: AlertTriangle,
          }
        : {
            wrap: 'border-status-info-border bg-status-info-bg/65',
            title: 'text-status-info',
            icon: BookOpen,
          };

  const Icon = toneStyles.icon;

  return (
    <div
      className={`rounded-card border px-3.5 py-2.5 text-xs transition-all duration-200 ${toneStyles.wrap} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Icon className={`h-4 w-4 shrink-0 ${toneStyles.title}`} aria-hidden="true" />
          <div className="min-w-0">
            <span className={`font-bold ${toneStyles.title}`}>{title}</span>
            {summary && (
              <span className="ml-1.5 text-[11px] text-mc-text-secondary">{summary}</span>
            )}
          </div>
        </div>
        {collapsible && steps && steps.length > 0 && (
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="tactile-btn-secondary inline-flex shrink-0 items-center gap-1 rounded-ctrl px-2 py-1 text-[10px] font-semibold text-mc-text"
          >
            <span>
              {open
                ? t('Tutup Panduan', 'Hide Guide')
                : t('Lihat Panduan', 'Show Guide')}
            </span>
            {open ? (
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {(!collapsible || open) && steps && steps.length > 0 && (
        <div className="mc-tab-enter mt-2.5 grid gap-2 border-t border-mc-border/60 pt-2.5 sm:grid-cols-2">
          {steps.map((s, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-ctrl border border-mc-border/70 bg-mc-surface/85 px-2.5 py-2"
            >
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-mc-accent-soft font-mono text-[10px] font-bold text-mc-accent">
                {idx + 1}
              </span>
              <div className="min-w-0 text-[11px] leading-snug">
                <div className="font-bold text-mc-text">{s.label}</div>
                <div className="mt-0.5 text-mc-text-secondary">{s.detail}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RosterSkeleton({ mobile = false }: { mobile?: boolean }) {
  if (mobile) {
    return (
      <div className="space-y-2.5" aria-label="Memuat jadwal roster">
        {[1, 2, 3].map((k) => (
          <ClayCard key={k} className="space-y-3 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-1.5">
                <div className="mc-shimmer h-3.5 w-28 rounded" />
                <div className="mc-shimmer h-4 w-44 rounded" />
              </div>
              <div className="mc-shimmer h-7 w-16 rounded-ctrl" />
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="mc-shimmer h-12 rounded-ctrl" />
              ))}
            </div>
          </ClayCard>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2 p-4" aria-label="Memuat matriks roster">
      <div className="flex items-center gap-2 text-xs text-mc-text-secondary">
        <Info className="h-3.5 w-3.5 animate-pulse text-mc-accent" aria-hidden="true" />
        <span>Menghitung counter on-site, KIMPER &amp; coverage matrix…</span>
      </div>
      {[1, 2, 3, 4, 5].map((r) => (
        <div key={r} className="flex items-center gap-2">
          <div className="mc-shimmer h-8 w-12 rounded-ctrl" />
          <div className="mc-shimmer h-8 w-12 rounded-ctrl" />
          <div className="mc-shimmer h-8 w-44 rounded-ctrl" />
          <div className="grid flex-1 grid-cols-12 gap-1">
            {Array.from({ length: 12 }).map((_, c) => (
              <div key={c} className="mc-shimmer h-8 rounded-[4px]" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
