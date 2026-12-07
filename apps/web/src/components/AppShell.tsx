'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  ClipboardList,
  Globe,
  KeyRound,
  LogOut,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';
import { useAuth } from '@/lib/auth-context';
import { RoleBadge } from './StatusBadges';
import { ThemeToggle } from './ThemeToggle';

interface AppShellProps {
  children: React.ReactNode;
  liveConnected?: boolean;
}

export function AppShell({ children, liveConnected = false }: AppShellProps) {
  const { user, hasPermission, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const navItems = [
    {
      href: '/',
      label: 'Tickets',
      icon: ClipboardList,
      show: hasPermission(PERMISSIONS.TICKET_READ),
    },
    {
      href: '/employees',
      label: 'Employees & Org',
      icon: Users,
      show:
        hasPermission(PERMISSIONS.EMPLOYEE_READ) ||
        hasPermission(PERMISSIONS.ORG_READ),
    },
    {
      href: '/admin/rbac',
      label: 'RBAC & Users',
      icon: KeyRound,
      show:
        hasPermission(PERMISSIONS.RBAC_READ) ||
        hasPermission(PERMISSIONS.USER_WRITE),
    },
    {
      href: '/audit',
      label: 'Audit Log',
      icon: ShieldCheck,
      show: hasPermission(PERMISSIONS.AUDIT_READ),
    },
    {
      href: '/public',
      label: 'Public View',
      icon: Globe,
      show: true,
    },
  ].filter((item) => item.show);

  return (
    <div className="min-h-screen bg-mc-bg text-mc-text">
      {/* Top accent line from palette */}
      <div className="h-1 w-full bg-gradient-to-r from-palette-navy via-palette-blue to-palette-sky" />

      <header className="sticky top-0 z-30 border-b border-mc-border bg-mc-surface/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-5">
            <Link
              href={hasPermission(PERMISSIONS.TICKET_READ) ? '/' : '/public'}
              className="flex items-center gap-2.5"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-palette-blue to-palette-navy text-sm font-bold text-white shadow-sm">
                M
              </div>
              <div>
                <div className="text-sm font-bold leading-tight text-mc-deep">
                  MineColabs
                </div>
                <div className="text-[11px] text-mc-text-muted">Operations Platform</div>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === '/'
                    ? pathname === '/'
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-mc-soft font-semibold text-mc-deep ring-1 ring-mc-border-strong/50'
                        : 'text-mc-text-secondary hover:bg-mc-hover hover:text-mc-deep'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {user && hasPermission(PERMISSIONS.TICKET_READ) && (
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  liveConnected
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-mc-border bg-mc-subtle text-mc-text-muted'
                }`}
                title="WebSocket Live Sync"
              >
                {liveConnected ? (
                  <Radio className="h-3.5 w-3.5 animate-pulse" />
                ) : (
                  <Activity className="h-3.5 w-3.5" />
                )}
                <span className="hidden lg:inline">
                  {liveConnected ? 'Live Sync' : 'Reconnecting'}
                </span>
              </div>
            )}

            <ThemeToggle />

            {user ? (
              <>
                <div className="hidden items-center gap-2 border-l border-mc-border pl-3 lg:flex">
                  <div className="text-right">
                    <div className="text-xs font-semibold text-mc-text">
                      {user.fullName}
                    </div>
                    <div className="text-[11px] text-mc-text-muted">
                      {user.employee?.employeeCode
                        ? `${user.employee.employeeCode} · `
                        : ''}
                      {user.email}
                    </div>
                  </div>
                  <RoleBadge role={user.role} />
                </div>

                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-mc-border bg-mc-surface px-2.5 py-1.5 text-xs font-medium text-mc-text-secondary transition hover:border-mc-primary hover:bg-mc-hover hover:text-mc-deep"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="rounded-lg bg-mc-primary px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-mc-primary-hover"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>

        {/* Mobile horizontal subnav */}
        <div className="flex gap-1 overflow-x-auto border-t border-mc-border px-3 py-2 md:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-mc-soft font-semibold text-mc-deep'
                    : 'text-mc-text-secondary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
