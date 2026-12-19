'use client';

import { Languages } from 'lucide-react';
import { useI18n } from '@/lib/i18n-context';

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { locale, toggleLocale } = useI18n();
  const isId = locale === 'id';

  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={isId ? 'Switch content language to English' : 'Ubah bahasa isi ke Indonesia'}
      title={
        isId
          ? 'Bahasa isi: Indonesia (klik untuk English — Title & Menu tetap EN)'
          : 'Content language: English (click for Bahasa Indonesia — Titles & Menus stay EN)'
      }
      className={`tactile-btn-secondary inline-flex shrink-0 items-center justify-center gap-1 rounded-ctrl font-mono text-[11px] font-bold text-mc-text ${
        compact ? 'h-8 px-2' : 'h-8 px-2.5'
      }`}
    >
      <Languages className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
      <span className={isId ? 'text-mc-accent' : 'text-mc-text-secondary'}>ID</span>
      <span className="text-mc-border-strong">/</span>
      <span className={!isId ? 'text-mc-accent' : 'text-mc-text-secondary'}>EN</span>
    </button>
  );
}
