'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, KeyRound, Lock, Save, Users } from 'lucide-react';
import {
  PERMISSIONS,
  ROLE_META,
  RbacMatrixDto,
  RoleCode,
  UserSummary,
} from '@minecolabs/shared';
import { AppShell } from '@/components/AppShell';
import { RoleBadge } from '@/components/StatusBadges';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function RbacAdminPage() {
  const { user, isLoading, hasPermission } = useAuth();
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
      setError(err instanceof Error ? err.message : 'Gagal memuat data RBAC');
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
    setSavingRole(roleCode);
    setError(null);
    setMessage(null);
    try {
      const perms = Array.from(draftPerms[roleCode] ?? []);
      const updated = await apiFetch<RbacMatrixDto>(
        `/rbac/roles/${roleCode}/permissions`,
        {
          method: 'PUT',
          body: JSON.stringify({ permissions: perms }),
        },
      );
      setMatrix(updated);
      setDirtyRoles((prev) => {
        const next = new Set(prev);
        next.delete(roleCode);
        return next;
      });
      setMessage(`Permission untuk role ${ROLE_META[roleCode].label} berhasil disimpan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan permission');
    } finally {
      setSavingRole(null);
    }
  };

  const handleUpdateUser = async (
    targetUser: UserSummary,
    newRole: RoleCode,
    isActive: boolean,
  ) => {
    setBusyUserId(targetUser.id);
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/users/${targetUser.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole, isActive }),
      });
      await loadData();
      setMessage(`Akun ${targetUser.email} diperbarui.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui akun');
    } finally {
      setBusyUserId(null);
    }
  };

  if (isLoading || !user) return null;

  return (
    <AppShell>
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-mc-soft text-mc-deep ring-1 ring-mc-border">
          <KeyRound className="h-5 w-5 text-mc-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-mc-text">
            RBAC 6+1 Public &amp; Manajemen Akun
          </h1>
          <p className="text-sm text-mc-text-muted">
            Super Admin · Admin · Supervisor · Foreman · Leader Technician · Technician · Guest (Public)
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* 6+1 Role Summary Cards */}
      {matrix && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {matrix.roles.map((r) => (
            <div
              key={r.code}
              className="rounded-xl border border-mc-border bg-mc-surface p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <RoleBadge role={r.code} />
                <span className="font-mono text-[11px] text-mc-text-muted">
                  Lv.{r.level} · {r.userCount} user
                </span>
              </div>
              <p className="mt-2 text-xs text-mc-text-secondary">{r.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Interactive Permission Matrix */}
      {matrix && (
        <div className="mb-8 overflow-hidden rounded-xl border border-mc-border bg-mc-surface shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-mc-deep">
                Matriks Permission (6+1 Role)
              </h2>
              <p className="text-xs text-mc-text-muted">
                {canWriteRbac
                  ? 'Klik centang untuk mengubah hak akses role secara dinamis (Super Admin terkunci penuh).'
                  : 'Mode hanya-baca — hanya Super Admin yang dapat memodifikasi matriks permission.'}
              </p>
            </div>

            {canWriteRbac && dirtyRoles.size > 0 && (
              <div className="flex flex-wrap gap-2">
                {Array.from(dirtyRoles).map((rc) => (
                  <button
                    key={rc}
                    disabled={savingRole === rc}
                    onClick={() => saveRolePermissions(rc as RoleCode)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-mc-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-mc-primary-hover disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingRole === rc
                      ? 'Menyimpan...'
                      : `Simpan ${ROLE_META[rc as RoleCode]?.label ?? rc}`}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-mc-border bg-mc-subtle/70 text-mc-deep">
                <tr>
                  <th className="min-w-[220px] px-4 py-3 font-semibold">Modul / Permission</th>
                  {matrix.roles.map((r) => (
                    <th key={r.code} className="px-3 py-3 text-center">
                      <div className="flex flex-col items-center gap-1">
                        <RoleBadge role={r.code} />
                        {r.code === RoleCode.SUPER_ADMIN && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-mc-text-muted">
                            <Lock className="h-2.5 w-2.5" /> Full
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-mc-border/60">
                {groupedPermissions.map(([moduleName, perms]) =>
                  perms.map((perm, idx) => (
                    <tr key={perm.code} className="hover:bg-mc-hover/50">
                      <td className="px-4 py-2.5">
                        {idx === 0 && (
                          <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-mc-primary">
                            {moduleName}
                          </div>
                        )}
                        <div className="font-semibold text-mc-text">{perm.label}</div>
                        <div className="font-mono text-[10px] text-mc-text-muted">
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
                              disabled={disabled}
                              onClick={() => togglePermission(r.code, perm.code)}
                              className={`inline-flex h-6 w-6 items-center justify-center rounded border transition ${
                                checked
                                  ? 'border-mc-primary bg-mc-primary text-white shadow-sm'
                                  : 'border-mc-border bg-mc-bg text-transparent'
                              } ${disabled ? 'cursor-default opacity-80' : 'hover:border-mc-deep'}`}
                              title={`${ROLE_META[r.code].label} — ${perm.code}`}
                            >
                              <Check className="h-3.5 w-3.5" />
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
        </div>
      )}

      {/* User Account & Role Assignment Table */}
      <div className="overflow-hidden rounded-xl border border-mc-border bg-mc-surface shadow-sm">
        <div className="flex items-center gap-2 border-b border-mc-border px-5 py-4">
          <Users className="h-4 w-4 text-mc-primary" />
          <h2 className="text-sm font-bold text-mc-deep">
            Akun Pengguna Terdaftar ({users.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-mc-border bg-mc-subtle/70 uppercase tracking-wider text-mc-deep">
              <tr>
                <th className="px-4 py-3 font-semibold">Pengguna</th>
                <th className="px-4 py-3 font-semibold">Tautan Karyawan</th>
                <th className="px-4 py-3 font-semibold">Role RBAC</th>
                <th className="px-4 py-3 font-semibold">Status Akun</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-mc-border/60">
              {users.map((u) => {
                const lockedSuperAdmin =
                  u.role === RoleCode.SUPER_ADMIN &&
                  user.role !== RoleCode.SUPER_ADMIN;
                return (
                  <tr key={u.id} className="hover:bg-mc-hover/50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-mc-text">{u.fullName}</div>
                      <div className="text-[11px] text-mc-text-muted">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-mc-text-secondary">
                      {u.employee ? (
                        <div>
                          <span className="font-mono font-bold text-mc-primary">
                            {u.employee.employeeCode}
                          </span>{' '}
                          · {u.employee.positionTitle || '—'}
                          <div className="text-[11px] text-mc-text-muted">
                            {u.employee.departmentName || ''}
                          </div>
                        </div>
                      ) : (
                        <span className="text-mc-text-muted">Belum tertaut</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canWriteUsers && !lockedSuperAdmin ? (
                        <select
                          disabled={busyUserId === u.id}
                          value={u.role}
                          onChange={(e) =>
                            handleUpdateUser(
                              u,
                              e.target.value as RoleCode,
                              u.isActive ?? true,
                            )
                          }
                          className="rounded-lg border border-mc-border bg-mc-bg px-2.5 py-1.5 text-xs text-mc-text focus:border-mc-primary focus:outline-none"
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
                        </select>
                      ) : (
                        <RoleBadge role={u.role} />
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canWriteUsers && !lockedSuperAdmin && u.id !== user.id ? (
                        <button
                          disabled={busyUserId === u.id}
                          onClick={() =>
                            handleUpdateUser(u, u.role, !(u.isActive ?? true))
                          }
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                            u.isActive
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'border-mc-border bg-mc-subtle text-mc-text-muted'
                          }`}
                        >
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </button>
                      ) : (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
