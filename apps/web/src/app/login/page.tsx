'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Globe, Shield } from 'lucide-react';
import { PERMISSIONS, RoleCode } from '@minecolabs/shared';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Button } from '@/components/ui/Button';
import { FieldLabel, TextInput } from '@/components/ui/FormControls';
import { ClayCard } from '@/components/ui/Surface';
import { useAuth } from '@/lib/auth-context';

const IS_DEV = process.env.NODE_ENV !== 'production';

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
  const [email, setEmail] = useState(IS_DEV ? 'superadmin@minecolabs.local' : '');
  const [password, setPassword] = useState(IS_DEV ? 'ChangeMe123!' : '');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      const canSeeTickets =
        user.role === RoleCode.SUPER_ADMIN ||
        (user.permissions ?? []).includes(PERMISSIONS.TICKET_READ);
      router.replace(canSeeTickets ? '/' : '/public');
    }
  }, [user, router]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedIn = await login(email, password);
      const canSeeTickets =
        loggedIn.role === RoleCode.SUPER_ADMIN ||
        (loggedIn.permissions ?? []).includes(PERMISSIONS.TICKET_READ);
      router.replace(canSeeTickets ? '/' : '/public');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-mc-bg px-4 py-8">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <ClayCard className="w-full max-w-md overflow-hidden rounded-panel">
        {/* Serious industrial header band */}
        <div className="border-b border-mc-border bg-mc-secondary/70 px-6 py-5">
          <div className="flex items-center gap-3">
            <div className="tactile-btn-primary flex h-11 w-11 items-center justify-center rounded-ctrl">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-mc-text">
                MineColabs
              </h1>
              <p className="text-xs font-medium text-mc-text-secondary">
                Mining FMS Collaboration &amp; Operations Platform
              </p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="login-email">Work Email</FieldLabel>
              <TextInput
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@company.com"
                autoComplete="email"
              />
            </div>

            <div>
              <FieldLabel htmlFor="login-password">Password</FieldLabel>
              <div className="relative">
                <TextInput
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-ctrl p-1.5 text-mc-text-secondary transition hover:bg-mc-secondary hover:text-mc-text"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-3 py-2 text-xs font-medium text-status-critical"
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              disabled={submitting}
              className="w-full py-2.5"
            >
              {submitting ? 'Authenticating...' : 'Sign In'}
            </Button>
          </form>

          <div className="mt-3">
            <Link href="/public" className="block">
              <Button variant="secondary" size="sm" className="w-full py-2">
                <Globe className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                <span>Open Public / Guest Operational Board</span>
              </Button>
            </Link>
          </div>

          {IS_DEV && (
            <div className="mt-6 rounded-card border border-mc-border bg-mc-secondary/50 p-3.5 text-xs">
              <div className="mb-2 font-semibold text-mc-text">
                Seeded 6+1 Role Accounts (click to autofill):
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SEEDED_ACCOUNTS.map((acc) => {
                  const selected = email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => setEmail(acc.email)}
                      className={`rounded-ctrl border px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        selected
                          ? 'tactile-nav-active font-semibold'
                          : 'border-mc-border bg-mc-surface text-mc-text-secondary hover:border-mc-border-strong hover:text-mc-text'
                      }`}
                    >
                      {acc.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2.5 font-mono text-[11px] text-mc-text-secondary">
                Default local password: ChangeMe123!
              </div>
            </div>
          )}
        </div>
      </ClayCard>
    </div>
  );
}
