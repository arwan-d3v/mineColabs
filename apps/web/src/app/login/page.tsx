'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Globe, Shield } from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/lib/auth-context';

const SEEDED_ACCOUNTS = [
  { label: 'Super Admin', email: 'superadmin@minecolabs.local' },
  { label: 'Admin', email: 'admin@minecolabs.local' },
  { label: 'Supervisor', email: 'supervisor@minecolabs.local' },
  { label: 'Foreman', email: 'foreman@minecolabs.local' },
  { label: 'Leader Tech', email: 'leader@minecolabs.local' },
  { label: 'Technician', email: 'tech@minecolabs.local' },
  { label: 'Guest (Public)', email: 'guest@minecolabs.local' },
];

export default function LoginPage() {
  const { user, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('superadmin@minecolabs.local');
  const [password, setPassword] = useState('ChangeMe123!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      const canSeeTickets = (user.permissions ?? []).includes(PERMISSIONS.TICKET_READ);
      router.replace(canSeeTickets ? '/' : '/public');
    }
  }, [user, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      const canSeeTickets = (loggedIn.permissions ?? []).includes(PERMISSIONS.TICKET_READ);
      router.replace(canSeeTickets ? '/' : '/public');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-palette-ice via-mc-bg to-palette-sky/30 px-4 py-8 dark:from-[#040E21] dark:via-mc-bg dark:to-[#0D47A1]/30">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-mc-border bg-mc-surface shadow-xl">
        {/* Top brand banner using palette Navy -> Primary Blue */}
        <div className="bg-gradient-to-r from-palette-navy to-palette-blue px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30">
              <Shield className="h-6 w-6 text-palette-ice" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">MineColabs</h1>
              <p className="text-xs text-palette-ice/90">
                Operations, Employees &amp; RBAC Platform
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-mc-text-secondary">
                Work Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-mc-border bg-mc-bg px-3.5 py-2.5 text-sm text-mc-text placeholder-mc-text-muted focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                placeholder="name@company.com"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-mc-text-secondary">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-mc-border bg-mc-bg px-3.5 py-2.5 text-sm text-mc-text placeholder-mc-text-muted focus:border-mc-primary focus:outline-none focus:ring-2 focus:ring-mc-primary/20"
                placeholder="••••••••"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-mc-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-mc-primary-hover disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-4">
            <Link
              href="/public"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-mc-border bg-mc-subtle/70 px-4 py-2 text-xs font-semibold text-mc-deep transition hover:border-mc-primary hover:bg-mc-hover"
            >
              <Globe className="h-4 w-4 text-mc-primary" />
              Buka Portal Public / Guest (Tanpa Login)
            </Link>
          </div>

          <div className="mt-6 rounded-xl border border-mc-border bg-mc-subtle/50 p-3.5 text-xs text-mc-text-secondary">
            <div className="mb-2 font-semibold text-mc-deep">
              Seeded 6+1 Role Accounts (klik untuk isi cepat):
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SEEDED_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => setEmail(acc.email)}
                  className={`rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
                    email === acc.email
                      ? 'border-mc-primary bg-mc-primary text-white shadow-sm'
                      : 'border-mc-border bg-mc-surface text-mc-text-secondary hover:border-mc-border-strong hover:text-mc-deep'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
            <div className="mt-2.5 text-[11px] text-mc-text-muted">
              Default password: ChangeMe123! (ganti sebelum produksi)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
