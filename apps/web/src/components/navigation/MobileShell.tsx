'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  Download,
  Eye,
  Grid2x2,
  LogOut,
  Monitor,
  MoreHorizontal,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';
import { useAuth } from '@/lib/auth-context';
import { triggerHaptic } from '@/lib/capacitor-bridge';
import { useDevice } from '@/lib/device-context';
import { useI18n } from '@/lib/i18n-context';
import { usePwa } from '@/lib/pwa-context';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { LanguageToggle } from '@/components/LanguageToggle';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { SyncStatusPill } from '@/components/offline/SyncStatusPill';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';
import {
  buildNavGroups,
  resolveActiveNavHref,
  resolveOpenNavGroups,
  ShellActionItem,
} from './navConfig';
import type { ShellViewProps } from './DesktopShell';

const NAV_GROUPS_STORAGE_KEY = 'mc_nav_groups_open';

function getMobileActionTone(variant: ShellActionItem['variant'] = 'secondary') {
  switch (variant) {
    case 'primary':
      return 'tactile-btn-primary';
    case 'danger':
      return 'border border-status-critical-border bg-status-critical-bg text-status-critical';
    case 'success':
      return 'border border-status-success-border bg-status-success-bg text-status-success';
    default:
      return 'tactile-btn-secondary text-mc-text';
  }
}

export default function MobileShell({
  children,
  liveConnected = false,
  breadcrumb,
  actions,
}: ShellViewProps) {
  const { user, hasPermission, logout, povPreview, clearPovPreview } = useAuth();
  const { runtime, viewport, viewOverride, setViewOverride } = useDevice();
  const { t } = useI18n();
  const { canInstall, isIosSafari, promptInstall } = usePwa();
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [extraActionsOpen, setExtraActionsOpen] = useState(false);

  const navGroups = useMemo(() => buildNavGroups(hasPermission), [hasPermission]);
  const allVisibleItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
  const primaryTabs = useMemo(
    () => allVisibleItems.filter((i) => i.primaryMobile).slice(0, 4),
    [allVisibleItems],
  );
  const activeNavHref = resolveActiveNavHref(pathname, allVisibleItems);
  const currentItem = allVisibleItems.find((item) => item.href === activeNavHref);
  const activeLabel = breadcrumb || currentItem?.shortLabel || currentItem?.label || 'MineColabs';

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    resolveOpenNavGroups(navGroups, activeNavHref),
  );

  useEffect(() => {
    try {
      const raw = localStorage.getItem(NAV_GROUPS_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : null;
      setOpenGroups(resolveOpenNavGroups(navGroups, activeNavHref, parsed));
    } catch {
      setOpenGroups(resolveOpenNavGroups(navGroups, activeNavHref));
    }
  }, [navGroups, activeNavHref]);

  const toggleGroup = (groupId: string) => {
    void triggerHaptic('light');
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Close sheets cleanly on Escape / Android hardware back button
  useEffect(() => {
    if (!moreOpen && !extraActionsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setMoreOpen(false);
        setExtraActionsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen, extraActionsOpen]);

  const visibleActions = useMemo(
    () => (actions ?? []).filter((a) => !a.hidden),
    [actions],
  );

  const { inlineMobileActions, overflowMobileActions } = useMemo(() => {
    if (visibleActions.length <= 2) {
      return { inlineMobileActions: visibleActions, overflowMobileActions: [] as ShellActionItem[] };
    }
    const pinned = visibleActions.filter((a) => a.primaryMobile);
    const chosen = pinned.length >= 2 ? pinned.slice(0, 2) : visibleActions.slice(0, 2);
    const chosenIds = new Set(chosen.map((a) => a.id));
    return {
      inlineMobileActions: chosen,
      overflowMobileActions: visibleActions.filter((a) => !chosenIds.has(a.id)),
    };
  }, [visibleActions]);

  const handleLogout = async () => {
    setMoreOpen(false);
    await logout();
    router.push('/login');
  };

  const handleInstallPwa = async () => {
    void triggerHaptic('medium');
    const result = await promptInstall();
    if (result === 'accepted') {
      setMoreOpen(false);
    }
  };

  const shellTag =
    runtime === 'apk'
      ? 'APK'
      : runtime === 'pwa'
        ? 'PWA'
        : viewOverride === 'mobile'
          ? 'MOBILE'
          : null;

  const dockGridClass =
    primaryTabs.length === 1
      ? 'grid-cols-2'
      : primaryTabs.length === 2
        ? 'grid-cols-3'
        : primaryTabs.length === 3
          ? 'grid-cols-4'
          : 'grid-cols-5';

  return (
    <div className="flex min-h-[100dvh] w-full max-w-full flex-col overflow-x-clip bg-mc-bg text-mc-text">
      {/* Native-Feel Safe-Area Liquid Glass Top App Bar (Clean 3-action rail for 360px phones) */}
      <header className="safe-pt sticky top-0 z-30 w-full max-w-full px-2.5 pb-1.5">
        {povPreview && (
          <div className="mx-auto mb-1.5 flex w-full max-w-xl items-center justify-between gap-2 rounded-panel border border-status-warning-border bg-status-warning-bg px-3 py-1.5 text-[11px] font-semibold text-status-warning">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">POV: {povPreview.label}</span>
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {pathname !== '/' && (
                <Link
                  href="/"
                  className="rounded-ctrl border border-status-warning-border bg-mc-accent px-2 py-0.5 text-[10.5px] font-bold text-white"
                >
                  Home
                </Link>
              )}
              <button
                type="button"
                onClick={clearPovPreview}
                className="shrink-0 rounded-ctrl border border-status-warning-border bg-mc-surface px-2 py-0.5 text-[10.5px] font-bold text-mc-text"
              >
                {t('Keluar', 'Exit')}
              </button>
            </div>
          </div>
        )}
        <div className="glass-surface mx-auto flex w-full max-w-xl items-center justify-between gap-2 overflow-hidden rounded-panel px-2.5 py-2">
          <Link
            href={
              hasPermission(PERMISSIONS.DASHBOARD_VIEW) ||
              hasPermission(PERMISSIONS.TICKET_READ) ||
              hasPermission(PERMISSIONS.FLEET_READ) ||
              hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW)
                ? '/'
                : '/public'
            }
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
              <div className="flex items-center gap-1.5 truncate text-[10px] font-medium text-mc-text-secondary">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    liveConnected ? 'bg-[var(--mc-success)]' : 'bg-[var(--mc-neutral)]'
                  }`}
                />
                <span className="truncate">
                  {liveConnected
                    ? t('Live Sync Aktif', 'Live Sync Active')
                    : 'MineColabs FMS Mobile'}
                </span>
              </div>
            </div>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5">
            {user && <NotificationBell compact />}
            {user && <SyncStatusPill compact />}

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

      {/* Main Mobile Workspace */}
      <main
        className={`mx-auto w-full min-w-0 max-w-xl flex-1 overflow-x-clip px-3 pt-2 ${
          visibleActions.length > 0 ? 'pb-40' : 'pb-28'
        }`}
      >
        {children}
      </main>

      {/* Floating Contextual Module Action Rail for Mobile PWA & Capacitor APK */}
      {visibleActions.length > 0 && (
        <div
          aria-label="Mobile module quick actions"
          className="mobile-safe-offset pointer-events-none fixed inset-x-0 z-[38] px-3"
        >
          <div className="mx-auto max-w-xl space-y-2">
            {extraActionsOpen && overflowMobileActions.length > 0 && (
              <div className="frosted-dialog mc-toast-in pointer-events-auto flex flex-wrap gap-1.5 rounded-card p-2 shadow-xl">
                {overflowMobileActions.map((act) => {
                  const Icon = act.icon;
                  const cls = `inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-ctrl px-3 text-xs font-bold transition active:scale-[0.98] disabled:opacity-50 ${getMobileActionTone(
                    act.variant,
                  )}`;
                  if (act.href) {
                    return (
                      <Link
                        key={act.id}
                        href={act.href}
                        onClick={() => {
                          void triggerHaptic('light');
                          setExtraActionsOpen(false);
                        }}
                        className={cls}
                      >
                        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                        <span className="truncate">{act.shortLabel || act.label}</span>
                      </Link>
                    );
                  }
                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={act.disabled}
                      onClick={() => {
                        void triggerHaptic('light');
                        setExtraActionsOpen(false);
                        act.onClick?.();
                      }}
                      className={cls}
                    >
                      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                      <span className="truncate">{act.shortLabel || act.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="glass-dock pointer-events-auto flex items-center gap-1.5 rounded-[14px] p-1.5 shadow-lg">
              {inlineMobileActions.map((act) => {
                const Icon = act.icon;
                const cls = `inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[10px] px-3 text-xs font-bold transition active:scale-[0.97] disabled:opacity-50 ${getMobileActionTone(
                  act.variant,
                )}`;
                if (act.href) {
                  return (
                    <Link
                      key={act.id}
                      href={act.href}
                      onClick={() => void triggerHaptic('light')}
                      className={cls}
                    >
                      {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      <span className="truncate">{act.shortLabel || act.label}</span>
                    </Link>
                  );
                }
                return (
                  <button
                    key={act.id}
                    type="button"
                    disabled={act.disabled}
                    onClick={() => {
                      void triggerHaptic('light');
                      act.onClick?.();
                    }}
                    className={cls}
                  >
                    {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{act.shortLabel || act.label}</span>
                  </button>
                );
              })}

              {overflowMobileActions.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    void triggerHaptic('light');
                    setExtraActionsOpen((prev) => !prev);
                  }}
                  aria-label="More module actions"
                  aria-expanded={extraActionsOpen}
                  className={`inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[10px] transition ${
                    extraActionsOpen
                      ? 'tactile-btn-primary'
                      : 'tactile-btn-secondary text-mc-text'
                  }`}
                >
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating Liquid Glass Bottom Navigation Dock (Thumb-Reach PWA / APK Standard) */}
      <nav
        aria-label="Mobile primary navigation"
        className="safe-pb pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2.5 pt-1"
      >
        <div
          className={`glass-dock pointer-events-auto mx-auto grid max-w-xl ${dockGridClass} items-center gap-1 rounded-[16px] p-1.5`}
        >
          {primaryTabs.map((item) => {
            const Icon = item.icon;
            const active = item.href === activeNavHref;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => void triggerHaptic('light')}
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
            onClick={() => {
              void triggerHaptic('light');
              setMoreOpen(true);
            }}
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

      {/* Slide-Up Liquid Glass "More & Account" Bottom Sheet with Collapsible Module Groups */}
      {moreOpen && (
        <div
          data-mc-sheet="open"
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
                className="tactile-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-ctrl text-mc-text-secondary"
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
                      className="tactile-btn-secondary inline-flex min-h-[38px] items-center rounded-ctrl px-3 py-1.5 text-xs font-semibold text-mc-accent"
                    >
                      {t('Edit Profil & Foto', 'Edit Profile & Photo')}
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-3 py-1.5 text-xs font-semibold text-status-critical"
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

              {/* PWA Install Banner or iOS Tip */}
              {runtime === 'web' && canInstall && (
                <div className="clay-card flex items-center justify-between gap-3 rounded-card border border-status-info-border p-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-mc-text">
                      {t('Instal MineColabs ke Layar Utama', 'Install MineColabs App')}
                    </div>
                    <p className="mt-0.5 text-[11px] text-mc-text-secondary">
                      {t(
                        'Akses lebih cepat, layar penuh tanpa address bar, dan mode offline lapangan.',
                        'Faster full-screen launch and seamless offline field queue.',
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleInstallPwa}
                    className="tactile-btn-primary inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-ctrl px-3 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('Instal', 'Install')}</span>
                  </button>
                </div>
              )}

              {runtime === 'web' && !canInstall && isIosSafari && (
                <div className="rounded-card border border-status-info-border bg-status-info-bg/60 p-3 text-xs text-mc-text">
                  <div className="flex items-center gap-1.5 font-bold text-status-info">
                    <Share className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('Tambahkan ke Home Screen (iOS)', 'Add to Home Screen (iOS)')}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-mc-text-secondary">
                    {t(
                      'Ketuk ikon Share di bar bawah Safari lalu pilih "Add to Home Screen" untuk pengalaman aplikasi penuh.',
                      'Tap the Share icon in Safari and select "Add to Home Screen" for full-screen PWA mode.',
                    )}
                  </p>
                </div>
              )}

              {/* Collapsible Dropdown Module Groups (Synced with Desktop Sidebar) */}
              <div className="space-y-2.5">
                {navGroups.map((group) => {
                  const GroupIcon = group.icon;
                  const isOpen = Boolean(openGroups[group.id]);
                  const hasActiveChild = group.items.some((i) => i.href === activeNavHref);
                  return (
                    <div
                      key={group.id}
                      className="overflow-hidden rounded-card border border-mc-border bg-mc-surface/70"
                    >
                      <button
                        type="button"
                        onClick={() => toggleGroup(group.id)}
                        aria-expanded={isOpen}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-bold uppercase tracking-wider ${
                          hasActiveChild ? 'bg-mc-accent-soft/60 text-mc-accent' : 'text-mc-text'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <GroupIcon className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                          <span>{group.heading}</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="rounded-full border border-mc-border bg-mc-surface px-1.5 py-0.5 font-mono text-[10px] font-bold text-mc-text-secondary tabular-nums">
                            {group.items.length}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform duration-200 ${
                              isOpen ? 'rotate-0' : '-rotate-90'
                            }`}
                            aria-hidden="true"
                          />
                        </span>
                      </button>

                      {isOpen && (
                        <div className="grid grid-cols-2 gap-2 border-t border-mc-border p-2.5">
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = item.href === activeNavHref;
                            return (
                              <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => {
                                  void triggerHaptic('light');
                                  setMoreOpen(false);
                                }}
                                className={`flex min-h-[46px] items-center gap-2 rounded-card px-3 py-2 text-xs font-semibold transition active:scale-[0.98] ${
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
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Preferences & Render Mode */}
              <div className="space-y-2.5 rounded-card border border-mc-border bg-mc-secondary/45 p-3 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-mc-text-secondary">
                  {t('Preferensi Perangkat', 'Device Preferences')}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-mc-text">
                    {t('Bahasa & Tema', 'Language & Theme')}
                  </span>
                  <div className="flex items-center gap-2">
                    <LanguageToggle />
                    <ThemeToggle />
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-mc-border pt-2.5">
                  <span className="font-medium text-mc-text">
                    {t('Mode Tampilan', 'Render Mode')}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setViewOverride('auto');
                        setMoreOpen(false);
                      }}
                      className={`min-h-[34px] rounded-ctrl px-2.5 py-1 text-[11px] font-semibold ${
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
                      className={`min-h-[34px] rounded-ctrl px-2.5 py-1 text-[11px] font-semibold ${
                        viewOverride === 'desktop'
                          ? 'tactile-btn-primary'
                          : 'tactile-btn-secondary'
                      }`}
                    >
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewOverride('mobile');
                        setMoreOpen(false);
                      }}
                      className={`min-h-[34px] rounded-ctrl px-2.5 py-1 text-[11px] font-semibold ${
                        viewOverride === 'mobile'
                          ? 'tactile-btn-primary'
                          : 'tactile-btn-secondary'
                      }`}
                    >
                      Mobile
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
