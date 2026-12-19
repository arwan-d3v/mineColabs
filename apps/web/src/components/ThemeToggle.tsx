'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme-context';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-pressed={isDark}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`tactile-btn-secondary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-ctrl text-xs font-semibold text-mc-text ${
        compact ? 'h-8 w-8 p-0' : 'h-8 px-2.5'
      }`}
    >
      {isDark ? (
        <>
          <Sun className="h-3.5 w-3.5 text-status-warning" aria-hidden="true" />
          {!compact && <span className="hidden sm:inline">Light</span>}
        </>
      ) : (
        <>
          <Moon className="h-3.5 w-3.5 text-mc-accent" aria-hidden="true" />
          {!compact && <span className="hidden sm:inline">Dark</span>}
        </>
      )}
    </button>
  );
}
