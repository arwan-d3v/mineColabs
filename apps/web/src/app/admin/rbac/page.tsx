'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Lock, LogOut, Save, Users } from 'lucide-react';
import {
  PERMISSIONS,
  ROLE_META,
  RbacMatrixDto,
  RoleCode,
  UserSummary,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { SelectInput } from '@/components/ui/FormControls';
import { ClayCard, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

export default function RbacAdminPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { confirm, runWithProgress, toast } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();

  const canReadRbac = hasPermission(PERMISSIONS.RBAC_READ);
  const canWriteRbac =
    user?.role === RoleCode.SUPER_ADMIN && hasPermission(PERMISSIONS.RBAC_WRITE);
  const canWriteUsers = hasPermission(PERMISSIONS.USER_WRITE);

  const [matrix, setMatrix] = useState<RbacMatrixDto | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [draftPerms, setDraftPerms] = useState<Record<string, Set<string>>>({});
  const [dirtyRoles, setDirtyRoles] = useState<Set<string>>(new Set());
  const [savingRole, setSavingRole] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!canReadRbac && !canWriteUsers) {
        router.replace('/');
      }
    }
  }, [isLoading, user, canReadRbac, canWriteUsers, router]);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [m, u] = await Promise.all([
        canReadRbac ? apiFetch<RbacMatrixDto>('/rbac/matrix') : Promise.resolve(null),
        apiFetch<UserSummary[]>('/users').catch(() => [] as UserSummary[]),
      ]);
      if (m) {
        setMatrix(m);
        const initial: Record<string, Set<string>> = {};
        for (const r of m.roles) {
          initial[r.code] = new Set(r.permissions);
        }
        setDraftPerms(initial);
        setDirtyRoles(new Set());
      }
      setUsers(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load RBAC matrix');
    }
  }, [canReadRbac]);

  useEffect(() => {
    if (user && (canReadRbac || canWriteUsers)) {
      loadData();
    }
  }, [user, canReadRbac, canWriteUsers, loadData]);

  const groupedPermissions = useMemo(() => {
    if (!matrix) return [];
    const map = new Map<string, RbacMatrixDto['permissions']>();
    for (const p of matrix.permissions) {
      const list = map.get(p.module) ?? [];
      list.push(p);
      map.set(p.module, list);
    }
    return Array.from(map.entries());
  }, [matrix]);

  const togglePermission = (roleCode: RoleCode, permCode: string) => {
    if (!canWriteRbac || roleCode === RoleCode.SUPER_ADMIN) return;
    setDraftPerms((prev) => {
      const next = new Set(prev[roleCode] ?? []);
      if (next.has(permCode)) {
        next.delete(permCode);
      } else {
        next.add(permCode);
      }
      return { ...prev, [roleCode]: next };
    });
    setDirtyRoles((prev) => new Set(prev).add(roleCode));
    setMessage(null);
  };

  const saveRolePermissions = async (roleCode: RoleCode) => {
    const perms = Array.from(draftPerms[roleCode] ?? []);
    const ok = await confirm({
      tone: 'warning',
      title: t('Simpan Perubahan Hak Akses Role?', 'Save Role Permission Changes?'),
      description: t(
        `Hak akses untuk role ${ROLE_META[roleCode].label} akan langsung diperbarui (${perms.length} permissions).`,
        `Permissions for ${ROLE_META[roleCode].label} will be updated immediately (${perms.length} permissions).`,
      ),
      confirmLabel: t('Ya, Simpan Hak Akses', 'Yes, Save Permissions'),
    });
    if (!ok) return;

    setSavingRole(roleCode);
    setError(null);
    setMessage(null);
    try {
      const updated = await runWithProgress(
        t(`Menyimpan izin ${ROLE_META[roleCode].label}…`, `Saving ${ROLE_META[roleCode].label} permissions…`),
        async (setStep) => {
          setStep(55);
          return apiFetch<RbacMatrixDto>(`/rbac/roles/${roleCode}/permissions`, {
            method: 'PUT',
            body: JSON.stringify({ permissions: perms }),
          });
        },
      );
      setMatrix(updated);
      setDirtyRoles((prev) => {
        const next = new Set(prev);
        next.delete(roleCode);
        return next;
      });
      const msg = `Updated permissions for ${ROLE_META[roleCode].label}.`;
      setMessage(msg);
      toast({ tone: 'success', title: t('Hak Akses Diperbarui', 'Permissions Updated'), description: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save permissions';
      setError(msg);
      toast({ tone: 'danger', title: t('Gagal Menyimpan Izin', 'Save Failed'), description: msg });
    } finally {
      setSavingRole(null);
    }
  };

  const handleUpdateUser = async (
    targetUser: UserSummary,
    newRole: RoleCode,
    isActive: boolean,
  ) => {
    const roleChanged = newRole !== targetUser.role;
    const statusChanged = isActive !== (targetUser.isActive ?? true);
    const ok = await confirm({
      tone: !isActive ? 'danger' : 'warning',
      title: statusChanged
        ? isActive
          ? t('Aktifkan Kembali Akun?', 'Reactivate Account?')
          : t('Nonaktifkan Akun Pengguna?', 'Disable User Account?')
        : t('Ubah Role RBAC Pengguna?', 'Change User RBAC Role?'),
      description: t(
        `Perubahan pada akun ${targetUser.fullName} (${targetUser.email}) akan otomatis mencabut sesi login lama dan memutus koneksi real-time akun tersebut.`,
        `Updating ${targetUser.fullName} (${targetUser.email}) will immediately revoke active refresh tokens and disconnect live sockets for security.`,
      ),
      details: [
        ...(roleChanged ? [`Role: ${ROLE_META[targetUser.role].label} → ${ROLE_META[newRole].label}`] : []),
        ...(statusChanged ? [`Status: ${isActive ? 'Disabled → Active' : 'Active → Disabled'}`] : []),
      ],
      confirmLabel: !isActive
        ? t('Ya, Nonaktifkan Akun', 'Yes, Disable Account')
        : t('Ya, Terapkan Perubahan', 'Yes, Apply Change'),
    });
    if (!ok) return;

    setBusyUserId(targetUser.id);
    setError(null);
    setMessage(null);
    try {
      await runWithProgress(
        t('Memperbarui akun & sesi keamanan…', 'Updating account & security sessions…'),
        async (setStep) => {
          setStep(55);
          await apiFetch(`/users/${targetUser.id}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ role: newRole, isActive }),
          });
        },
      );
      await loadData();
      const msg = `Updated account ${targetUser.email}.`;
      setMessage(msg);
      toast({ tone: 'success', title: t('Akun Diperbarui', 'Account Updated'), description: msg });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update account';
      setError(msg);
      toast({ tone: 'danger', title: t('Gagal Memperbarui Akun', 'Update Failed'), description: msg });
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRevokeSessions = async (targetUser: UserSummary) => {
    const ok = await confirm({
      tone: 'warning',
      title: t('Cabut Semua Sesi Aktif?', 'Revoke All Active Sessions?'),
      description: t(
        `Seluruh perangkat yang sedang login atas nama ${targetUser.fullName} (${targetUser.email}) akan langsung diputus dan diminta login ulang.`,
        `All active devices signed in as ${targetUser.fullName} (${targetUser.email}) will be disconnected and required to log in again.`,
      ),
      confirmLabel: t('Ya, Cabut Semua Sesi', 'Yes, Revoke Sessions'),
    });
    if (!ok) return;

    setBusyUserId(targetUser.id);
    setError(null);
    setMessage(null);
    try {
      const res = await runWithProgress(
        t('Mencabut sesi perangkat aktif…', 'Revoking active sessions…'),
        async (setStep) => {
          setStep(60);
          return apiFetch<{ ok: boolean; revokedCount: number }>(
            `/users/${targetUser.id}/revoke-sessions`,
            { method: 'POST' },
          );
        },
      );
      const msg = t(
        `${res.revokedCount} sesi aktif ${targetUser.fullName} dicabut dan koneksi live diputus.`,
        `Revoked ${res.revokedCount} active session(s) for ${targetUser.fullName}.`,
      );
      setMessage(msg);
      toast({
        tone: 'success',
        title: t('Sesi Berhasil Dicabut', 'Sessions Revoked'),
        description: msg,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to revoke sessions';
      setError(msg);
      toast({
        tone: 'danger',
        title: t('Gagal Mencabut Sesi', 'Failed to Revoke Sessions'),
        description: msg,
      });
    } finally {
      setBusyUserId(null);
    }
  };

  if (isLoading || !user) return null;

  return (
    <AppShell breadcrumb="RBAC & Accounts">
      <div className="mb-6">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
          RBAC 6+1 Access Control &amp; Accounts
        </h1>
        <p className="mt-1 text-sm text-mc-text-secondary">
          Super Admin · Admin · Supervisor · Foreman · Leader Technician · Technician · Guest (Public)
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}
      {message && (
        <div
          role="status"
          className="mb-4 rounded-ctrl border border-status-success-border bg-status-success-bg px-4 py-3 text-xs font-medium text-status-success"
        >
          {message}
        </div>
      )}

      {/* Claymorphic 6+1 Role Summary Cards */}
      {matrix && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {matrix.roles.map((r) => (
            <ClayCard key={r.code} className="p-4">
              <div className="flex items-center justify-between gap-2">
                <RoleBadge role={r.code} />
                <span className="font-mono text-[11px] font-semibold text-mc-text-secondary tabular-nums">
                  Lv.{r.level} · {r.userCount} users
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-mc-text-secondary">
                {r.description}
              </p>
            </ClayCard>
          ))}
        </div>
      )}

      {/* Dense Opaque Permission Matrix */}
      {matrix && (
        <Panel className="mb-8 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-mc-text">
                Permission Matrix (6+1 Roles)
              </h2>
              <p className="text-xs text-mc-text-secondary">
                {canWriteRbac
                  ? 'Toggle switches to adjust role permissions dynamically. Super Admin retains full access.'
                  : 'Read-only view — only Super Admin can modify role permissions.'}
              </p>
            </div>

            {canWriteRbac && dirtyRoles.size > 0 && (
              <div className="flex flex-wrap gap-2">
                {Array.from(dirtyRoles).map((rc) => (
                  <Button
                    key={rc}
                    variant="primary"
                    size="sm"
                    disabled={savingRole === rc}
                    onClick={() => saveRolePermissions(rc as RoleCode)}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {savingRole === rc
                        ? 'Saving...'
                        : `Save ${ROLE_META[rc as RoleCode]?.label ?? rc}`}
                    </span>
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-mc-border bg-mc-secondary/70 text-mc-text-secondary">
                <tr>
                  <th className="min-w-[220px] px-4 py-3 font-semibold uppercase tracking-wider">
                    Module / Permission
                  </th>
                  {matrix.roles.map((r) => (
                    <th key={r.code} className="px-3 py-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <RoleBadge role={r.code} />
                        {r.code === RoleCode.SUPER_ADMIN && (
                          <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-mc-text-secondary">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" /> Full
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-mc-border">
                {groupedPermissions.map(([moduleName, perms]) =>
                  perms.map((perm, idx) => (
                    <tr key={perm.code} className="hover:bg-mc-secondary/35">
                      <td className="px-4 py-2.5">
                        {idx === 0 && (
                          <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-mc-accent">
                            {moduleName}
                          </div>
                        )}
                        <div className="font-semibold text-mc-text">{perm.label}</div>
                        <div className="font-mono text-[10px] text-mc-text-secondary">
                          {perm.code}
                        </div>
                      </td>
                      {matrix.roles.map((r) => {
                        const checked =
                          r.code === RoleCode.SUPER_ADMIN ||
                          Boolean(draftPerms[r.code]?.has(perm.code));
                        const disabled =
                          !canWriteRbac || r.code === RoleCode.SUPER_ADMIN;
                        return (
                          <td key={r.code} className="px-3 py-2.5 text-center">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={checked}
                              aria-label={`${ROLE_META[r.code].label} ${perm.code}`}
                              disabled={disabled}
                              onClick={() => togglePermission(r.code, perm.code)}
                              className={`inline-flex h-6 w-6 items-center justify-center rounded-ctrl border transition ${
                                checked
                                  ? 'tactile-btn-primary'
                                  : 'tactile-input text-transparent'
                              } ${disabled ? 'cursor-default opacity-75' : ''}`}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  )),
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* User Account & Role Assignment Table */}
      <Panel className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-4">
          <Users className="h-4 w-4 text-mc-accent" aria-hidden="true" />
          <h2 className="text-base font-semibold text-mc-text">
            Registered Accounts
          </h2>
          <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
            ({users.length})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Linked Employee</th>
                <th className="px-4 py-3 font-semibold">RBAC Role</th>
                <th className="px-4 py-3 font-semibold">Account Status</th>
                {canWriteUsers && (
                  <th className="px-4 py-3 text-right font-semibold">Sessions</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-mc-border">
              {users.map((u) => {
                const lockedSuperAdmin =
                  u.role === RoleCode.SUPER_ADMIN &&
                  user.role !== RoleCode.SUPER_ADMIN;
                return (
                  <tr key={u.id} className="hover:bg-mc-secondary/35">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-mc-text">{u.fullName}</div>
                      <div className="text-[11px] text-mc-text-secondary">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-mc-text-secondary">
                      {u.employee ? (
                        <div>
                          <span className="font-mono font-bold text-mc-accent tabular-nums">
                            {u.employee.employeeCode}
                          </span>{' '}
                          · {u.employee.positionTitle || '—'}
                          <div className="text-[11px] text-mc-text-secondary">
                            {u.employee.departmentName || ''}
                          </div>
                        </div>
                      ) : (
                        <span>Not linked</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canWriteUsers && !lockedSuperAdmin ? (
                        <SelectInput
                          disabled={busyUserId === u.id}
                          value={u.role}
                          onChange={(e) =>
                            handleUpdateUser(
                              u,
                              e.target.value as RoleCode,
                              u.isActive ?? true,
                            )
                          }
                          aria-label={`Role for ${u.email}`}
                          className="w-44 py-1.5 text-xs"
                        >
                          {Object.values(RoleCode).map((rc) => (
                            <option
                              key={rc}
                              value={rc}
                              disabled={
                                rc === RoleCode.SUPER_ADMIN &&
                                user.role !== RoleCode.SUPER_ADMIN
                              }
                            >
                              {ROLE_META[rc].label}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <RoleBadge role={u.role} />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canWriteUsers && !lockedSuperAdmin && u.id !== user.id ? (
                        <button
                          type="button"
                          disabled={busyUserId === u.id}
                          onClick={() =>
                            handleUpdateUser(u, u.role, !(u.isActive ?? true))
                          }
                          className={`rounded-ctrl border px-2.5 py-1 text-[11px] font-semibold transition ${
                            u.isActive
                              ? 'border-status-success-border bg-status-success-bg text-status-success'
                              : 'border-status-neutral-border bg-status-neutral-bg text-status-neutral'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Disabled'}
                        </button>
                      ) : (
                        <span
                          className={`inline-flex items-center rounded-ctrl border px-2 py-0.5 text-[11px] font-semibold ${
                            u.isActive
                              ? 'border-status-success-border bg-status-success-bg text-status-success'
                              : 'border-status-critical-border bg-status-critical-bg text-status-critical'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Disabled'}
                        </span>
                      )}
                    </td>
                    {canWriteUsers && (
                      <td className="px-4 py-3 text-right">
                        {!lockedSuperAdmin ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={busyUserId === u.id}
                            onClick={() => handleRevokeSessions(u)}
                            title={t(
                              'Cabut seluruh sesi perangkat aktif user ini',
                              'Revoke all active login sessions for this user',
                            )}
                          >
                            <LogOut className="h-3 w-3" aria-hidden="true" />
                            <span>{t('Cabut Sesi', 'Revoke')}</span>
                          </Button>
                        ) : (
                          <span className="font-mono text-[10px] text-mc-text-secondary">
                            Protected
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </AppShell>
  );
}
