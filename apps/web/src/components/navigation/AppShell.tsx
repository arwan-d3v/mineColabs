'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  BarChart3,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Database,
  Globe,
  KeyRound,
  LogOut,
  Menu,
  Radio,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';
import { useAuth } from '@/lib/auth-context';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';

interface AppShellProps {
  children: React.ReactNode;
  liveConnected?: boolean;
  breadcrumb?: string;
}

interface NavGroup {
  heading: string;
  items: Array<{
    href: string;
    label: string;
    icon: typeof ClipboardList;
    show: boolean;
  }>;
}

export function AppShell({
  children,
  liveConnected = false,
  breadcrumb,
}: AppShellProps) {
  const { user, hasPermission, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const navGroups: NavGroup[] = [
    {
      heading: 'Operations',
      items: [
        {
          href: '/',
          label: 'FMS Work Orders',
          icon: ClipboardList,
          show: hasPermission(PERMISSIONS.TICKET_READ),
        },
        {
          href: '/kpi',
          label: 'KPI & Performance',
          icon: BarChart3,
          show: hasPermission(PERMISSIONS.KPI_READ),
        },
        {
          href: '/masters',
          label: 'Operational Masters',
          icon: Database,
          show: hasPermission(PERMISSIONS.MASTER_READ),
        },
        {
          href: '/public',
          label: 'Public Board',
          icon: Globe,
          show: true,
        },
      ],
    },
    {
      heading: 'Workforce & Structure',
      items: [
        {
          href: '/employees',
          label: 'Employees & Org',
          icon: Users,
          show:
            hasPermission(PERMISSIONS.EMPLOYEE_READ) ||
            hasPermission(PERMISSIONS.ORG_READ),
        },
        {
          href: '/workforce',
          label: 'Roster, Attendance & Training',
          icon: CalendarClock,
          show: hasPermission(PERMISSIONS.WORKFORCE_READ),
        },
      ],
    },
    {
      heading: 'Governance',
      items: [
        {
          href: '/admin/rbac',
          label: 'RBAC & Accounts',
          icon: KeyRound,
          show:
            hasPermission(PERMISSIONS.RBAC_READ) ||
            hasPermission(PERMISSIONS.USER_WRITE),
        },
        {
          href: '/audit',
          label: 'Audit Trail',
          icon: ShieldCheck,
          show: hasPermission(PERMISSIONS.AUDIT_READ),
        },
      ],
    },
  ]
    .map((group) => ({
      ...group,
      items: group.items.filter((i) => i.show),
    }))
    .filter((group) => group.items.length > 0);

  const allVisibleItems = navGroups.flatMap((g) => g.items);
  const currentItem = allVisibleItems.find((item) =>
    item.href === '/' ? pathname === '/' : pathname.startsWith(item.href),
  );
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
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href);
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
            <div className="truncate text-xs font-semibold text-mc-text">
              {user.fullName}
            </div>
            <div className="mt-0.5 truncate font-mono text-[11px] text-mc-text-secondary">
              {user.employee?.employeeCode
                ? `${user.employee.employeeCode} · `
                : ''}
              {user.email}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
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
    <div className="flex min-h-screen bg-mc-bg text-mc-text">
      {/* Desktop Operational Sidebar */}
      <aside className="hidden w-64 shrink-0 p-3 lg:block">
        <div className="clay-card sticky top-3 h-[calc(100vh-24px)] overflow-hidden rounded-panel">
          {renderSidebarContent()}
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0D1520]/55 backdrop-blur-[3px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="glass-surface relative z-10 w-72 max-w-[85vw] rounded-r-overlay">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Selective Liquid Glass Floating Header */}
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
          <div className="glass-surface mx-auto flex max-w-7xl items-center justify-between gap-3 rounded-panel px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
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

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
