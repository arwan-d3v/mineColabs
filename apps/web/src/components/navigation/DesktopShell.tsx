'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ChevronRight,
  Eye,
  LogOut,
  Menu,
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

export interface ShellViewProps {
  children: React.ReactNode;
  liveConnected?: boolean;
  breadcrumb?: string;
}

export default function DesktopShell({
  children,
  liveConnected = false,
  breadcrumb,
}: ShellViewProps) {
  const { user, hasPermission, logout, povPreview, clearPovPreview } = useAuth();
  const { setViewOverride } = useDevice();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const navGroups = buildNavGroups(hasPermission);
  const allVisibleItems = navGroups.flatMap((g) => g.items);
  const activeNavHref = resolveActiveNavHref(pathname, allVisibleItems);
  const currentItem = allVisibleItems.find((item) => item.href === activeNavHref);
  const activeLabel = breadcrumb || currentItem?.label || 'MineColabs';

  const renderSidebarContent = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-mc-border px-4 py-4">
        <Link
          href={hasPermission(PERMISSIONS.TICKET_READ) ? '/' : '/public'}
          onClick={onNavigate}
          className="flex items-center gap-3"
        >
          <div className="tactile-btn-primary flex h-9 w-9 items-center justify-center rounded-ctrl text-sm font-bold">
            MC
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-mc-text">
              MineColabs
            </div>
            <div className="text-[11px] font-medium text-mc-text-secondary">
              Mining FMS Platform
            </div>
          </div>
        </Link>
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

      {/* Navigation groups */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.heading}>
            <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-mc-text-secondary">
              {group.heading}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.href === activeNavHref;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-ctrl px-2.5 py-2 text-sm font-medium transition ${
                      active
                        ? 'tactile-nav-active font-semibold'
                        : 'border border-transparent text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom operator card */}
      <div className="border-t border-mc-border p-3">
        {user ? (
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
        ) : (
          <Link href="/login" onClick={onNavigate} className="block">
            <Button variant="primary" size="sm" className="w-full">
              Operator Sign In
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
      {/* Desktop Operational Sidebar */}
      <aside className="hidden w-64 shrink-0 p-3 lg:block">
        <div className="clay-card sticky top-3 h-[calc(100vh-24px)] overflow-hidden rounded-panel">
          {renderSidebarContent()}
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
            {renderSidebarContent(() => setTabletMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Selective Liquid Glass Floating Header */}
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
          {povPreview && (
            <div className="mx-auto mb-2 flex max-w-7xl flex-wrap items-center justify-between gap-2 rounded-panel border border-status-warning-border bg-status-warning-bg px-4 py-2 text-xs text-status-warning shadow-sm">
              <div className="flex items-center gap-2 font-semibold">
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {t(
                    `Mode Preview POV Aktif: ${povPreview.label} (${povPreview.permissions.length} izin · Landing: ${povPreview.dashboardConfig.defaultLandingRoute})`,
                    `POV Preview Active: ${povPreview.label} (${povPreview.permissions.length} permissions · Landing: ${povPreview.dashboardConfig.defaultLandingRoute})`,
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={clearPovPreview}
                className="tactile-btn-secondary inline-flex items-center gap-1 rounded-ctrl px-2.5 py-1 text-[11px] font-bold text-mc-text"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Kembali ke Super Admin', 'Exit POV Preview')}</span>
              </button>
            </div>
          )}
          <div className="glass-surface mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-panel px-4 py-2.5">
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

              {/* Bilingual Content Switcher (Default ID; Titles & Menus stay EN) */}
              <LanguageToggle />

              {/* Switch to Split Mobile PWA/APK View */}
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
        </header>

        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 overflow-x-clip px-3 py-6 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
