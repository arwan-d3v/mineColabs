'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Activity, ClipboardList, LogOut, Radio, ShieldCheck } from 'lucide-react';
import { UserRole } from '@minecolabs/shared';
import { useAuth } from '@/lib/auth-context';
import { RoleBadge } from './StatusBadges';

interface AppShellProps {
  children: React.ReactNode;
  liveConnected?: boolean;
}

export function AppShell({ children, liveConnected = false }: AppShellProps) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const canViewAudit =
    user?.role === UserRole.SUPERVISOR || user?.role === UserRole.ADMIN;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0f172a]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/60 bg-slate-900 font-bold text-amber-400">
                M
              </div>
              <div>
                <div className="text-sm font-semibold leading-tight text-white">
                  MineColabs
                </div>
                <div className="text-[11px] text-slate-400">Operations Platform</div>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 sm:flex">
              <Link
                href="/"
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  pathname === '/'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <ClipboardList className="h-4 w-4" />
                Tickets
              </Link>
              {canViewAudit && (
                <Link
                  href="/audit"
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    pathname === '/audit'
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  Audit Log
                </Link>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                liveConnected
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-slate-800/60 text-slate-400'
              }`}
              title="WebSocket Live Sync"
            >
              {liveConnected ? (
                <Radio className="h-3.5 w-3.5 animate-pulse" />
              ) : (
                <Activity className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {liveConnected ? 'Live Sync' : 'Reconnecting'}
              </span>
            </div>

            {user && (
              <div className="hidden items-center gap-2 border-l border-slate-800 pl-3 md:flex">
                <div className="text-right">
                  <div className="text-xs font-medium text-slate-200">{user.fullName}</div>
                  <div className="text-[11px] text-slate-400">{user.email}</div>
                </div>
                <RoleBadge role={user.role} />
              </div>
            )}

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>

        {/* Mobile bottom-style subnav */}
        <div className="flex border-t border-slate-800/80 px-4 py-2 sm:hidden">
          <Link
            href="/"
            className={`mr-2 flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
              pathname === '/' ? 'bg-slate-800 text-white' : 'text-slate-400'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            Tickets
          </Link>
          {canViewAudit && (
            <Link
              href="/audit"
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium ${
                pathname === '/audit' ? 'bg-slate-800 text-white' : 'text-slate-400'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Audit Log
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
