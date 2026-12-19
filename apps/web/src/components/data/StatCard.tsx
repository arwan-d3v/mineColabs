'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { ClayCard } from '@/components/ui/Surface';
import { useDevice } from '@/lib/device-context';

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
  const { isMobileLayout } = useDevice();

  return (
    <ClayCard className={`min-w-0 overflow-hidden ${isMobileLayout ? 'p-3' : 'p-4'}`}>
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div
            className={`break-words font-semibold uppercase tracking-wide text-mc-text-secondary ${
              isMobileLayout ? 'text-[10px] leading-tight' : 'text-xs'
            }`}
          >
            {label}
          </div>
          <div
            className={`mt-1.5 truncate font-bold leading-none tabular-nums ${
              isMobileLayout ? 'text-[22px]' : 'text-[28px]'
            } ${TONE_VALUE_STYLES[tone]}`}
          >
            {value}
          </div>
          {sublabel && (
            <div
              className={`mt-1.5 break-words text-mc-text-secondary ${
                isMobileLayout ? 'text-[10px] leading-snug' : 'text-xs'
              }`}
            >
              {sublabel}
            </div>
          )}
        </div>
        <div
          className={`flex shrink-0 items-center justify-center rounded-ctrl border ${
            isMobileLayout ? 'h-7 w-7' : 'h-9 w-9'
          } ${TONE_ICON_STYLES[tone]}`}
          aria-hidden="true"
        >
          <Icon className={isMobileLayout ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        </div>
      </div>
    </ClayCard>
  );
}
