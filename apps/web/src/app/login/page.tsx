'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Globe, Shield } from 'lucide-react';
import { PERMISSIONS } from '@minecolabs/shared';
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
    <div className="flex min-h-screen items-center justify-center bg-[#090d16] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0f172a] p-6 shadow-2xl sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/50 bg-slate-900 text-amber-400">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">MineColabs</h1>
            <p className="text-xs text-slate-400">
              Operations, Employees &amp; RBAC Platform Sign In
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              placeholder="name@company.com"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-4">
          <Link
            href="/public"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <Globe className="h-4 w-4 text-sky-400" />
            Buka Portal Public / Guest (Tanpa Login)
          </Link>
        </div>

        <div className="mt-6 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-400">
          <div className="mb-2 font-semibold text-slate-300">
            Seeded 6+1 Role Accounts (klik untuk isi cepat):
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SEEDED_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => setEmail(acc.email)}
                className={`rounded border px-2 py-1 text-left text-[11px] transition ${
                  email === acc.email
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                }`}
              >
                {acc.label}
              </button>
            ))}
          </div>
          <div className="mt-2 text-[11px] text-slate-500">
            Default password: ChangeMe123! (ganti di produksi)
          </div>
        </div>
      </div>
    </div>
  );
}
