'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme-context';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={theme === 'light' ? 'Aktifkan Dark Mode' : 'Aktifkan Light Mode (Blue–White)'}
      aria-label="Toggle color theme"
      className="inline-flex items-center gap-1.5 rounded-lg border border-mc-border bg-mc-surface px-2.5 py-1.5 text-xs font-medium text-mc-text-secondary transition hover:border-mc-primary hover:bg-mc-hover hover:text-mc-deep"
    >
      {theme === 'light' ? (
        <>
          <Moon className="h-3.5 w-3.5 text-palette-navy" />
          <span className="hidden sm:inline">Dark</span>
        </>
      ) : (
        <>
          <Sun className="h-3.5 w-3.5 text-palette-sky" />
          <span className="hidden sm:inline">Light</span>
        </>
      )}
    </button>
  );
}
