'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { ClayCard } from '@/components/ui/Surface';

export type StatTone = 'info' | 'warning' | 'critical' | 'success' | 'neutral';

const TONE_ICON_STYLES: Record<StatTone, string> = {
  info: 'bg-status-info-bg text-status-info border-status-info-border',
  warning: 'bg-status-warning-bg text-status-warning border-status-warning-border',
  critical: 'bg-status-critical-bg text-status-critical border-status-critical-border',
  success: 'bg-status-success-bg text-status-success border-status-success-border',
  neutral: 'bg-status-neutral-bg text-status-neutral border-status-neutral-border',
};

const TONE_VALUE_STYLES: Record<StatTone, string> = {
  info: 'text-mc-text',
  warning: 'text-mc-text',
  critical: 'text-status-critical',
  success: 'text-mc-text',
  neutral: 'text-mc-text',
};

interface StatCardProps {
  label: string;
  value: number | string;
  sublabel?: string;
  icon: LucideIcon;
  tone?: StatTone;
}

export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'info',
}: StatCardProps) {
  return (
    <ClayCard className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-mc-text-secondary">
            {label}
          </div>
          <div
            className={`mt-2 text-[28px] font-bold leading-none tabular-nums ${TONE_VALUE_STYLES[tone]}`}
          >
            {value}
          </div>
          {sublabel && (
            <div className="mt-1.5 text-xs text-mc-text-secondary">{sublabel}</div>
          )}
        </div>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-ctrl border ${TONE_ICON_STYLES[tone]}`}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </ClayCard>
  );
}
