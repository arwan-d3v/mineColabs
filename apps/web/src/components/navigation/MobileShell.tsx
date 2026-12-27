'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Grid2x2,
  LogOut,
  Monitor,
  Radio,
  Smartphone,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';
import { useI18n } from '@/lib/i18n-context';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { LanguageToggle } from '@/components/LanguageToggle';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { SyncStatusPill } from '@/components/offline/SyncStatusPill';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { buildNavGroups, resolveActiveNavHref } from './navConfig';
import type { ShellViewProps } from './DesktopShell';

export default function MobileShell({
  children,
  liveConnected = false,
  breadcrumb,
}: ShellViewProps) {
  const { user, hasPermission, logout } = useAuth();
  const { runtime, viewport, viewOverride, setViewOverride } = useDevice();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  const handleLogout = async () => {
    setMoreOpen(false);
    await logout();
    router.push('/login');
  };

  const navGroups = buildNavGroups(hasPermission);
  const allVisibleItems = navGroups.flatMap((g) => g.items);
  const primaryTabs = allVisibleItems.filter((i) => i.primaryMobile).slice(0, 4);
  const activeNavHref = resolveActiveNavHref(pathname, allVisibleItems);
  const currentItem = allVisibleItems.find((item) => item.href === activeNavHref);
  const activeLabel = breadcrumb || currentItem?.shortLabel || currentItem?.label || 'MineColabs';

  const shellTag =
    runtime === 'apk'
      ? 'APK'
      : runtime === 'pwa'
        ? 'PWA'
        : viewOverride === 'mobile'
          ? 'MOBILE'
          : null;

  return (
    <div className="flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-clip bg-mc-bg text-mc-text">
      {/* Native-Feel Safe-Area Liquid Glass Top App Bar */}
      <header className="safe-pt sticky top-0 z-30 w-full max-w-full px-2.5 pb-1.5">
        <div className="glass-surface mx-auto flex w-full max-w-xl items-center justify-between gap-2 overflow-hidden rounded-panel px-2.5 py-2">
          <Link
            href={hasPermission(PERMISSIONS.TICKET_READ) ? '/' : '/public'}
            className="flex min-w-0 flex-1 items-center gap-2"
          >
            <div className="tactile-btn-primary flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl text-xs font-bold">
              MC
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1">
                <span className="truncate text-[13px] font-bold tracking-tight text-mc-text">
                  {activeLabel}
                </span>
                {shellTag && (
                  <span className="shrink-0 rounded-ctrl border border-mc-border-strong bg-mc-accent-soft px-1 py-0.2 font-mono text-[8px] font-bold uppercase text-mc-accent">
                    {shellTag}
                  </span>
                )}
              </div>
              <div className="truncate text-[10px] font-medium text-mc-text-secondary">
                MineColabs FMS Mobile
              </div>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1">
            {user && hasPermission(PERMISSIONS.TICKET_READ) && (
              <div
                role="status"
                title={
                  liveConnected
                    ? t('Sinkronisasi real-time aktif', 'Live Sync active')
                    : t('Offline / menyinkronkan', 'Offline / Syncing')
                }
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl border ${
                  liveConnected
                    ? 'border-status-success-border bg-status-success-bg text-status-success'
                    : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                }`}
              >
                {liveConnected ? (
                  <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </div>
            )}

            {user && <NotificationBell compact />}
            {user && <SyncStatusPill compact />}

            <LanguageToggle compact />

            {viewport !== 'mobile' && (
              <button
                type="button"
                onClick={() => setViewOverride('desktop')}
                title={t('Kembali ke tampilan Desktop', 'Back to Desktop layout')}
                aria-label="Switch to Desktop layout"
                className="tactile-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-ctrl text-mc-text"
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <ThemeToggle compact />
            {user && (
              <Link
                href="/profile"
                aria-label="My Profile"
                className="shrink-0 rounded-full transition active:scale-95"
              >
                <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size="xs" />
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Mobile Workspace — strict min-w-0 & overflow-x-clip prevents mobile viewport zoom/clip */}
      <main className="mx-auto w-full min-w-0 max-w-xl flex-1 overflow-x-clip px-3 pb-28 pt-2">
        {children}
      </main>

      {/* Floating Liquid Glass Bottom Navigation Dock (Thumb-Reach PWA / APK Standard) */}
      <nav
        aria-label="Mobile primary navigation"
        className="safe-pb pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 pt-1"
      >
        <div className="glass-dock pointer-events-auto mx-auto grid max-w-xl grid-cols-5 items-center gap-1 rounded-[16px] p-1.5">
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const active = item.href === activeNavHref;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1 text-[10px] font-semibold transition active:scale-[0.96] ${
                  active
                    ? 'tactile-nav-active text-mc-accent'
                    : 'text-mc-text-secondary hover:text-mc-text'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.shortLabel}</span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open menu and account"
            className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-[10px] px-1 py-1 text-[10px] font-semibold transition active:scale-[0.96] ${
              moreOpen
                ? 'tactile-nav-active text-mc-accent'
                : 'text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            <Grid2x2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Menu</span>
          </button>
        </div>
      </nav>

      {/* Slide-Up Liquid Glass "More & Account" Bottom Sheet */}
      {moreOpen && (
        <div
          className="mc-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#0D1520]/60 backdrop-blur-[5px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMoreOpen(false);
          }}
        >
          <div className="glass-sheet mc-sheet-up safe-pb flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-[20px]">
            <div className="flex justify-center pb-1 pt-2.5">
              <span className="h-1 w-10 rounded-full bg-mc-border-strong" aria-hidden="true" />
            </div>

            <div className="flex items-center justify-between border-b border-mc-border px-4 pb-3 pt-1">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <span className="text-sm font-bold text-mc-text">
                  Navigation &amp; Operator Profile
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close menu"
                className="tactile-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-ctrl text-mc-text-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {/* Operator Clay Card */}
              {user ? (
                <div className="clay-card rounded-card p-3.5">
                  <Link
                    href="/profile"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center justify-between gap-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-mc-text">
                          {user.fullName}
                        </div>
                        <div className="mt-0.5 truncate font-mono text-[11px] text-mc-text-secondary">
                          {user.employee?.employeeCode
                            ? `${user.employee.employeeCode} · `
                            : ''}
                          {user.email}
                        </div>
                      </div>
                    </div>
                    <RoleBadge role={user.role} />
                  </Link>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-mc-border pt-2.5">
                    <Link
                      href="/profile"
                      onClick={() => setMoreOpen(false)}
                      className="tactile-btn-secondary rounded-ctrl px-2.5 py-1 text-[11px] font-semibold text-mc-accent"
                    >
                      {t('Edit Profil & Foto', 'Edit Profile & Photo')}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2.5 py-1 text-[11px] font-semibold text-status-critical"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              ) : (
                <Link href="/login" onClick={() => setMoreOpen(false)} className="block">
                  <Button variant="primary" className="w-full">
                    Operator Sign In
                  </Button>
                </Link>
              )}

              {/* Grouped Modules Grid */}
              {navGroups.map((group) => (
                <div key={group.heading}>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-mc-text-secondary">
                    {group.heading}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = item.href === activeNavHref;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMoreOpen(false)}
                          className={`flex min-h-[48px] items-center gap-2.5 rounded-card px-3 py-2.5 text-xs font-semibold transition active:scale-[0.98] ${
                            active
                              ? 'tactile-nav-active text-mc-accent'
                              : 'clay-chip text-mc-text'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-mc-accent" aria-hidden="true" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Desktop / Auto Layout Toggle */}
              <div className="flex items-center justify-between rounded-card border border-mc-border bg-mc-secondary/50 px-3 py-2.5 text-xs">
                <span className="font-medium text-mc-text-secondary">
                  {t('Mode Tampilan', 'Render Mode')}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setViewOverride('auto');
                      setMoreOpen(false);
                    }}
                    className={`rounded-ctrl px-2 py-1 text-[11px] font-semibold ${
                      viewOverride === 'auto'
                        ? 'tactile-btn-primary'
                        : 'tactile-btn-secondary'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setViewOverride('desktop');
                      setMoreOpen(false);
                    }}
                    className={`rounded-ctrl px-2 py-1 text-[11px] font-semibold ${
                      viewOverride === 'desktop'
                        ? 'tactile-btn-primary'
                        : 'tactile-btn-secondary'
                    }`}
                  >
                    Desktop
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
