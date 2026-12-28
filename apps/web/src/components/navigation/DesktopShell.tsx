'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Eye,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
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
import {
  buildNavGroups,
  resolveActiveNavHref,
  resolveOpenNavGroups,
  ShellActionItem,
} from './navConfig';

const NAV_GROUPS_STORAGE_KEY = 'mc_nav_groups_open';
const SIDEBAR_COLLAPSED_KEY = 'mc_sidebar_collapsed';

export interface ShellViewProps {
  children: React.ReactNode;
  liveConnected?: boolean;
  breadcrumb?: string;
  /** Module-specific functional actions pinned in the Sticky Desktop Bar & Mobile Floating Rail */
  actions?: ShellActionItem[];
}

function getActionToneClass(variant: ShellActionItem['variant'] = 'secondary') {
  switch (variant) {
    case 'primary':
      return 'tactile-btn-primary';
    case 'danger':
      return 'border border-status-critical-border bg-status-critical-bg text-status-critical hover:brightness-95';
    case 'success':
      return 'border border-status-success-border bg-status-success-bg text-status-success hover:brightness-95';
    default:
      return 'tactile-btn-secondary text-mc-text';
  }
}

export default function DesktopShell({
  children,
  liveConnected = false,
  breadcrumb,
  actions,
}: ShellViewProps) {
  const { user, hasPermission, logout, povPreview, clearPovPreview } = useAuth();
  const { setViewOverride } = useDevice();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const navGroups = useMemo(() => buildNavGroups(hasPermission), [hasPermission]);
  const allVisibleItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
  const activeNavHref = resolveActiveNavHref(pathname, allVisibleItems);
  const currentItem = allVisibleItems.find((item) => item.href === activeNavHref);
  const activeLabel = breadcrumb || currentItem?.label || 'MineColabs';

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    resolveOpenNavGroups(navGroups, activeNavHref),
  );

  // Hydrate persisted collapsible dropdown & sidebar compact-rail state
  useEffect(() => {
    try {
      const savedCollapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (savedCollapsed === '1') setSidebarCollapsed(true);

      const rawGroups = localStorage.getItem(NAV_GROUPS_STORAGE_KEY);
      const parsed = rawGroups ? (JSON.parse(rawGroups) as Record<string, boolean>) : null;
      setOpenGroups(resolveOpenNavGroups(navGroups, activeNavHref, parsed));
    } catch {
      setOpenGroups(resolveOpenNavGroups(navGroups, activeNavHref));
    }
  }, [navGroups, activeNavHref]);

  const toggleGroup = (groupId: string) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      try {
        localStorage.setItem(NAV_GROUPS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  const toggleSidebarRail = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const visibleActions = useMemo(
    () => (actions ?? []).filter((a) => !a.hidden),
    [actions],
  );

  // Quick "+ WO" shortcut in desktop sticky bar when on another module and user can create tickets
  const showGlobalQuickWo =
    Boolean(user) &&
    hasPermission(PERMISSIONS.TICKET_CREATE) &&
    pathname !== '/tickets' &&
    !visibleActions.some((a) => a.id === 'create-wo' || a.id === 'dash-new-wo');

  const homeHref =
    hasPermission(PERMISSIONS.DASHBOARD_VIEW) ||
    hasPermission(PERMISSIONS.TICKET_READ) ||
    hasPermission(PERMISSIONS.FLEET_READ) ||
    hasPermission(PERMISSIONS.WORKFORCE_ROSTER_VIEW)
      ? '/'
      : '/public';

  const renderSidebarContent = (onNavigate?: () => void, compactRail = false) => (
    <div className="flex h-full flex-col">
      {/* Brand header + Compact Rail Toggle */}
      <div
        className={`flex items-center border-b border-mc-border py-3.5 ${
          compactRail ? 'flex-col justify-center gap-2 px-2' : 'justify-between px-4'
        }`}
      >
        <Link
          href={homeHref}
          onClick={onNavigate}
          className="flex items-center gap-3"
          title="MineColabs — Mining FMS Platform"
        >
          <div className="tactile-btn-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-ctrl text-sm font-bold">
            MC
          </div>
          {!compactRail && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-mc-text">
                MineColabs
              </div>
              <div className="truncate text-[11px] font-medium text-mc-text-secondary">
                Mining FMS Platform
              </div>
            </div>
          )}
        </Link>

        {!onNavigate && (
          <button
            type="button"
            onClick={toggleSidebarRail}
            title={
              compactRail
                ? t('Perluas sidebar menu', 'Expand sidebar')
                : t('Ringkas sidebar ke mode ikon', 'Collapse sidebar to icon rail')
            }
            aria-label={compactRail ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-ctrl border border-transparent p-1.5 text-mc-text-secondary transition hover:border-mc-border hover:bg-mc-secondary hover:text-mc-text"
          >
            {compactRail ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}

        {onNavigate && (
          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="rounded-ctrl p-1.5 text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Collapsible Dropdown Module Groups */}
      <nav
        aria-label="Primary navigation"
        className={`flex-1 overflow-y-auto py-3 ${compactRail ? 'space-y-3 px-2' : 'space-y-2.5 px-3'}`}
      >
        {navGroups.map((group) => {
          const GroupIcon = group.icon;
          const isOpen = compactRail ? true : Boolean(openGroups[group.id]);
          const hasActiveChild = group.items.some((i) => i.href === activeNavHref);

          return (
            <div key={group.id} className={compactRail ? '' : 'rounded-card'}>
              {!compactRail ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  className={`flex w-full items-center justify-between gap-2 rounded-ctrl px-2.5 py-2 text-left text-[11px] font-bold uppercase tracking-wider transition ${
                    hasActiveChild
                      ? 'bg-mc-secondary/70 text-mc-text'
                      : 'text-mc-text-secondary hover:bg-mc-secondary/50 hover:text-mc-text'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <GroupIcon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        hasActiveChild ? 'text-mc-accent' : 'text-mc-text-secondary'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{group.heading}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="rounded-full border border-mc-border bg-mc-surface px-1.5 py-0.2 font-mono text-[9.5px] font-bold text-mc-text-secondary tabular-nums">
                      {group.items.length}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isOpen ? 'rotate-0' : '-rotate-90'
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </button>
              ) : (
                <div className="mb-1 flex justify-center">
                  <span className="h-px w-6 bg-mc-border-strong" aria-hidden="true" />
                </div>
              )}

              {isOpen && (
                <div
                  className={
                    compactRail
                      ? 'space-y-1.5'
                      : 'mt-1 space-y-0.5 border-l border-mc-border pl-2 ml-2.5'
                  }
                >
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = item.href === activeNavHref;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={onNavigate}
                        title={compactRail ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center rounded-ctrl text-sm font-medium transition ${
                          compactRail
                            ? 'h-10 w-full justify-center px-0'
                            : 'gap-2.5 px-2.5 py-2'
                        } ${
                          active
                            ? 'tactile-nav-active font-semibold'
                            : 'border border-transparent text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!compactRail && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom operator card */}
      <div className={`border-t border-mc-border ${compactRail ? 'p-2' : 'p-3'}`}>
        {user ? (
          compactRail ? (
            <div className="flex flex-col items-center gap-2">
              <Link href="/profile" title={`${user.fullName} (${user.email})`}>
                <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-ctrl p-1.5 text-mc-text-secondary hover:bg-mc-secondary hover:text-status-critical"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="rounded-card border border-mc-border bg-mc-secondary/60 p-3">
              <Link
                href="/profile"
                onClick={onNavigate}
                title={t('Buka & edit profil pribadi', 'Open & edit personal profile')}
                className="group flex items-center gap-2.5 rounded-ctrl p-0.5 transition hover:bg-mc-surface/70"
              >
                <UserAvatar fullName={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-mc-text group-hover:text-mc-accent">
                    {user.fullName}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10.5px] text-mc-text-secondary">
                    {user.employee?.employeeCode
                      ? `${user.employee.employeeCode} · `
                      : ''}
                    {user.email}
                  </div>
                </div>
              </Link>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <RoleBadge role={user.role} />
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="inline-flex items-center gap-1 rounded-ctrl px-2 py-1 text-[11px] font-semibold text-mc-text-secondary transition hover:bg-mc-surface hover:text-status-critical"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Exit</span>
                </button>
              </div>
            </div>
          )
        ) : (
          <Link href="/login" onClick={onNavigate} className="block">
            <Button variant="primary" size="sm" className="w-full">
              {compactRail ? 'In' : 'Operator Sign In'}
            </Button>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div
      data-mc-shell="desktop"
      className="flex min-h-screen w-full max-w-full overflow-x-clip bg-mc-bg text-mc-text"
    >
      {/* Desktop Operational Sidebar (Expandable / Compact Rail) */}
      <aside
        className={`hidden shrink-0 p-3 transition-[width] duration-200 lg:block ${
          sidebarCollapsed ? 'w-[84px]' : 'w-64'
        }`}
      >
        <div className="clay-card sticky top-3 h-[calc(100vh-24px)] overflow-hidden rounded-panel">
          {renderSidebarContent(undefined, sidebarCollapsed)}
        </div>
      </aside>

      {/* Tablet Slide-over Navigation Drawer */}
      {tabletMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0D1520]/55 backdrop-blur-[3px]"
            onClick={() => setTabletMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="glass-surface relative z-10 w-72 max-w-[85vw] rounded-r-overlay">
            {renderSidebarContent(() => setTabletMenuOpen(false), false)}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Desktop Navigation + Contextual Module Action Bar */}
        <header className="sticky top-0 z-30 space-y-1.5 px-3 pt-3 sm:px-6">
          {povPreview && (
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-panel border border-status-warning-border bg-status-warning-bg px-4 py-2 text-xs text-status-warning shadow-sm">
              <div className="flex items-center gap-2 font-semibold">
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {t(
                    `Mode Preview POV Aktif: ${povPreview.label} (${povPreview.permissions.length} izin · Landing: ${povPreview.dashboardConfig.defaultLandingRoute})`,
                    `POV Preview Active: ${povPreview.label} (${povPreview.permissions.length} permissions · Landing: ${povPreview.dashboardConfig.defaultLandingRoute})`,
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {pathname !== '/' && (
                  <Link
                    href="/"
                    className="tactile-btn-primary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 text-[11px] font-bold"
                  >
                    <span>{t('Lihat Main Dashboard', 'View Main Dashboard')}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={clearPovPreview}
                  className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Kembali ke Super Admin', 'Exit POV Preview')}</span>
                </button>
              </div>
            </div>
          )}

          <div className="glass-surface mx-auto max-w-7xl overflow-hidden rounded-panel">
            {/* Row 1: Global Sticky Navigation Bar */}
            <div className="flex items-center justify-between gap-3 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setTabletMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="tactile-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-ctrl text-mc-text lg:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="flex min-w-0 items-center gap-1.5 text-xs text-mc-text-secondary">
                  <span className="hidden font-semibold text-mc-text-secondary sm:inline">
                    MineColabs
                  </span>
                  <ChevronRight
                    className="hidden h-3.5 w-3.5 text-mc-text-secondary sm:inline"
                    aria-hidden="true"
                  />
                  <span className="truncate text-sm font-semibold text-mc-text">
                    {activeLabel}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {showGlobalQuickWo && (
                  <Link
                    href="/tickets?newWo=1"
                    className="tactile-btn-primary hidden h-8 items-center gap-1 rounded-ctrl px-2.5 text-xs font-semibold xl:inline-flex"
                    title={t('Buat Work Order baru dengan cepat', 'Quick create new Work Order')}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('Buat WO', 'New WO')}</span>
                  </Link>
                )}

                {user && hasPermission(PERMISSIONS.TICKET_READ) && (
                  <div
                    role="status"
                    className={`inline-flex items-center gap-1.5 rounded-ctrl border px-2.5 py-1 text-xs font-semibold ${
                      liveConnected
                        ? 'border-status-success-border bg-status-success-bg text-status-success'
                        : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                    }`}
                    title="Real-time WebSocket connection status"
                  >
                    {liveConnected ? (
                      <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {liveConnected ? 'Live Sync' : 'Offline / Syncing'}
                    </span>
                  </div>
                )}

                {user && <NotificationBell />}
                {user && <SyncStatusPill />}

                <LanguageToggle />

                <button
                  type="button"
                  onClick={() => setViewOverride('mobile')}
                  title={t(
                    'Beralih ke tampilan Mobile Split (PWA / APK)',
                    'Switch to Mobile Split View (PWA / APK layout)',
                  )}
                  className="tactile-btn-secondary inline-flex h-8 items-center gap-1.5 rounded-ctrl px-2.5 text-xs font-semibold text-mc-text-secondary hover:text-mc-text"
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Mobile View</span>
                </button>

                <ThemeToggle />

                {!user && (
                  <Link href="/login">
                    <Button variant="primary" size="sm">
                      Sign In
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {/* Row 2: Sticky Module-Specific Contextual Action Bar (stays visible while scrolling!) */}
            {visibleActions.length > 0 && (
              <div
                aria-label="Module quick actions"
                className="flex flex-wrap items-center justify-between gap-2 border-t border-mc-border/80 bg-mc-secondary/45 px-4 py-1.5"
              >
                <span className="hidden font-mono text-[10.5px] font-bold uppercase tracking-wider text-mc-text-secondary md:inline">
                  {t('Aksi Cepat Modul:', 'Module Actions:')}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {visibleActions.map((act) => {
                    const Icon = act.icon;
                    const cls = `inline-flex h-8 items-center gap-1.5 rounded-ctrl px-2.5 text-xs font-semibold transition disabled:opacity-50 ${getActionToneClass(
                      act.variant,
                    )}`;
                    if (act.href) {
                      return (
                        <Link key={act.id} href={act.href} className={cls}>
                          {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                          <span>{act.label}</span>
                        </Link>
                      );
                    }
                    return (
                      <button
                        key={act.id}
                        type="button"
                        disabled={act.disabled}
                        onClick={act.onClick}
                        className={cls}
                      >
                        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        <span>{act.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-clip px-3 py-5 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
