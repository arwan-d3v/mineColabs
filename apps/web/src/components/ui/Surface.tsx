'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useDevice } from '@/lib/device-context';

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

function acquireBodyScrollLock() {
  if (typeof document === 'undefined') return;
  const current = Number(document.body.dataset.mcScrollLocks || '0');
  if (current === 0) {
    document.body.dataset.mcPrevOverflow = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';
  }
  document.body.dataset.mcScrollLocks = String(current + 1);
}

function releaseBodyScrollLock() {
  if (typeof document === 'undefined') return;
  const current = Math.max(0, Number(document.body.dataset.mcScrollLocks || '1') - 1);
  if (current === 0) {
    document.body.style.overflow = document.body.dataset.mcPrevOverflow || '';
    delete document.body.dataset.mcScrollLocks;
    delete document.body.dataset.mcPrevOverflow;
  } else {
    document.body.dataset.mcScrollLocks = String(current);
  }
}

interface GlassModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  dialogClassName?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export function GlassModal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  dialogClassName = '',
  bodyClassName = '',
  children,
}: GlassModalProps) {
  const { isMobileLayout } = useDevice();
  const [mounted, setMounted] = useState(false);
  const prevFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock background scroll & restore focus cleanly on open/close
  useEffect(() => {
    if (!open) return;
    prevFocusedRef.current = document.activeElement as HTMLElement | null;
    acquireBodyScrollLock();
    return () => {
      releaseBodyScrollLock();
      prevFocusedRef.current?.focus?.();
    };
  }, [open]);

  // Escape closes modal ONLY if no Frosted Confirm Pop-Up is active above it
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.body.dataset.mcConfirmOpen === 'true') return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const content = isMobileLayout ? (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="mc-backdrop-in fixed inset-0 z-[60] flex items-end justify-center bg-[#0D1520]/60 backdrop-blur-[5px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`glass-sheet mc-sheet-up safe-pb flex w-full max-w-xl flex-col rounded-t-[20px] ${
          dialogClassName.includes('max-h-') ? '' : 'max-h-[92dvh]'
        } ${dialogClassName}`}
      >
        <div className="flex justify-center pb-1 pt-2">
          <span className="h-1 w-10 rounded-full bg-mc-border-strong" aria-hidden="true" />
        </div>
        <div
          className={`flex items-start justify-between gap-3 border-b border-mc-border px-4 ${
            subtitle ? 'pb-3 pt-1' : 'pb-2 pt-0.5'
          }`}
        >
          <div className="min-w-0">
            <h2 className="text-base font-bold text-mc-text">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-[11px] leading-snug text-mc-text-secondary">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl text-mc-text-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className={bodyClassName || 'flex-1 overflow-y-auto px-4 py-4'}>{children}</div>
      </div>
    </div>
  ) : (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="mc-backdrop-in fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#0D1520]/55 p-4 backdrop-blur-[5px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`frosted-dialog mc-modal-pop my-4 max-h-[92vh] w-full ${maxWidthClass} flex flex-col rounded-overlay ${dialogClassName}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-mc-border px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-mc-text">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-mc-text-secondary">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-ctrl border border-transparent p-1.5 text-mc-text-secondary transition hover:border-mc-border hover:bg-mc-secondary hover:text-mc-text"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className={bodyClassName || 'overflow-y-auto px-6 py-5'}>{children}</div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
