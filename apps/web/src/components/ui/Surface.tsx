'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function ClayCard({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`clay-card rounded-card ${className}`}>{children}</div>;
}

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`panel-surface rounded-panel ${className}`}>{children}</div>;
}

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function GlassModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
}: GlassModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0D1520]/55 p-4 backdrop-blur-[4px]"
    >
      <div
        className={`glass-surface my-6 w-full ${maxWidthClass} rounded-overlay p-6`}
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-mc-border pb-3">
          <div>
            <h2 className="text-lg font-semibold text-mc-text">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-mc-text-secondary">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-ctrl border border-transparent p-1.5 text-mc-text-secondary transition hover:border-mc-border hover:bg-mc-secondary hover:text-mc-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
