'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Eye,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCog,
  Users,
} from 'lucide-react';
import {
  DashboardLandingRoute,
  DashboardWidgetId,
  PERMISSIONS,
  RbacMatrixDto,
  RbacRoleUserOverrideDto,
  resolveEffectivePermissions,
  ROLE_META,
  RoleCode,
  RoleDashboardConfig,
  UserSummary,
} from '@minecolabs/shared';
import { AppShell } from '@/components/navigation/AppShell';
import { RoleBadge } from '@/components/operational/StatusBadges';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { Button } from '@/components/ui/Button';
import { SelectInput } from '@/components/ui/FormControls';
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useFeedback } from '@/lib/feedback-context';
import { useI18n } from '@/lib/i18n-context';

type RbacTab = 'role-users' | 'matrix' | 'accounts';

const LANDING_ROUTE_OPTIONS: Array<{ value: DashboardLandingRoute; label: string }> = [
  { value: '/', label: '/ — Main Dashboard (First View)' },
  { value: '/tickets', label: '/tickets — FMS Work Orders' },
  { value: '/workforce', label: '/workforce — Roster & Attendance' },
  { value: '/fleet', label: '/fleet — Fleet & P2H Prestart' },
  { value: '/monitoring', label: '/monitoring — Site Network Map' },
  { value: '/kpi', label: '/kpi — KPI & Performance' },
  { value: '/employees', label: '/employees — Employees & Org' },
  { value: '/public', label: '/public — Public Overview Board' },
];

const WIDGET_META: Array<{
  id: DashboardWidgetId;
  title: string;
  description: string;
  tag: string;
}> = [
  {
    id: 'MY_TODAY_SHIFT',
    title: 'Jadwal Shift & Absen Hari Ini',
    description: 'Shift hari ini, status Clock-In/Out cepat, dan countdown Pre-RR/cuti pribadi.',
    tag: 'Personal / Field',
  },
  {
    id: 'MY_ASSIGNED_WO',
    title: 'Work Order Tugas Saya',
    description: 'Daftar WO aktif yang ditugaskan langsung ke user beserta tombol aksi cepat.',
    tag: 'Technician / Leader',
  },
  {
    id: 'OPS_WO_PULSE',
    title: 'Operations WO Pulse',
    description: 'Ringkasan live Queue, Breakdown Aktif, Critical SLA, & Pending Approval.',
    tag: 'Foreman / SPV / Admin',
  },
  {
    id: 'FLEET_SAFETY_BOARD',
    title: 'Fleet & P2H Safety Board',
    description: 'Status sarana (READY / GROUNDED / MAINTENANCE), P2H hari ini, & defect aktif.',
    tag: 'Operations / Fleet',
  },
  {
    id: 'NETWORK_HEALTH_PULSE',
    title: 'Site Network Infrastructure',
    description: 'Status collector site, node UP/WARNING/DOWN, total client, & akses cepat peta jaringan.',
    tag: 'Monitoring / All Roles',
  },
  {
    id: 'TEAM_ATTENDANCE_LIVE',
    title: 'Kehadiran Kru Shift Aktif',
    description: 'Rekap kehadiran tim shift berjalan & antrean persetujuan cuti.',
    tag: 'Foreman / SPV',
  },
  {
    id: 'KPI_EXEC_MINI',
    title: 'KPI Executive Scorecard',
    description: 'Ringkasan MTTR, Operational Availability, dan FTFR bulan berjalan.',
    tag: 'SPV / Admin',
  },
  {
    id: 'EXPIRY_COMPLIANCE_WATCH',
    title: 'Expiry & Compliance Watch',
    description: 'Pantauan kedaluwarsa sertifikat KIMPER/SIMPER & dokumen sarana H-7/H-30.',
    tag: 'HSE / SPV / Admin',
  },
  {
    id: 'QUICK_ACTION_TILES',
    title: 'Quick Action Tiles',
    description: 'Pintasan cepat (+ Buat WO, Isi P2H, Clock-In, Slip Gaji) otomatis ikut RBAC.',
    tag: 'All Roles',
  },
];

const ROLE_PRESET_PERMS: Partial<Record<RoleCode, string[]>> = {
  [RoleCode.TECHNICIAN]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.MONITORING_READ,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.PAYROLL_SELF,
  ],
  [RoleCode.LEADER_TECHNICIAN]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.MONITORING_READ,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.WORKFORCE_TRAINING_VIEW,
    PERMISSIONS.PAYROLL_SELF,
  ],
  [RoleCode.FOREMAN]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PUBLIC_READ,
    PERMISSIONS.TICKET_READ,
    PERMISSIONS.TICKET_CREATE,
    PERMISSIONS.TICKET_UPDATE,
    PERMISSIONS.TICKET_ASSIGN,
    PERMISSIONS.TICKET_COMMENT,
    PERMISSIONS.TICKET_PRINT,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.MEDIA_DELETE,
    PERMISSIONS.FLEET_READ,
    PERMISSIONS.FLEET_PRESTART,
    PERMISSIONS.FLEET_DEFECT,
    PERMISSIONS.FLEET_MANAGE,
    PERMISSIONS.MASTER_READ,
    PERMISSIONS.WORKFORCE_READ,
    PERMISSIONS.WORKFORCE_ROSTER_VIEW,
    PERMISSIONS.WORKFORCE_ATTENDANCE_SELF,
    PERMISSIONS.WORKFORCE_TRAINING_VIEW,
    PERMISSIONS.WORKFORCE_WRITE,
    PERMISSIONS.PAYROLL_SELF,
    PERMISSIONS.KPI_READ,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.ORG_READ,
    PERMISSIONS.AUDIT_READ,
  ],
};

export default function RbacAdminPage() {
  const { user, isLoading, hasPermission, setPovPreview, povPreview, clearPovPreview } = useAuth();
  const { confirm, runWithProgress, toast } = useFeedback();
  const { t } = useI18n();
  const router = useRouter();

  // Super Admin always retains access to RBAC Control Center even while previewing another role's POV
  const isSuperAdmin = user?.role === RoleCode.SUPER_ADMIN;
  const canReadRbac = isSuperAdmin || hasPermission(PERMISSIONS.RBAC_READ);
  const canWriteRbac = isSuperAdmin;
  const canWriteUsers = isSuperAdmin || hasPermission(PERMISSIONS.USER_WRITE);

  const [activeTab, setActiveTab] = useState<RbacTab>('role-users');
  const [selectedRoleCode, setSelectedRoleCode] = useState<RoleCode>(RoleCode.TECHNICIAN);
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');

  const [matrix, setMatrix] = useState<RbacMatrixDto | null>(null);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [draftPerms, setDraftPerms] = useState<Record<string, Set<string>>>({});
  const [dirtyRoles, setDirtyRoles] = useState<Set<string>>(new Set());
  const [savingRole, setSavingRole] = useState<string | null>(null);

  // Role Dashboard Config draft
  const [draftRoleDashboard, setDraftRoleDashboard] = useState<RoleDashboardConfig | null>(null);
  const [savingRoleDashboard, setSavingRoleDashboard] = useState(false);

  // Per-User Custom Override Modal state
  const [editingUser, setEditingUser] = useState<RbacRoleUserOverrideDto | null>(null);
  const [userGranted, setUserGranted] = useState<Set<string>>(new Set());
  const [userRevoked, setUserRevoked] = useState<Set<string>>(new Set());
  const [userUseCustomDashboard, setUserUseCustomDashboard] = useState(false);
  const [userCustomDashboard, setUserCustomDashboard] = useState<RoleDashboardConfig>({
    defaultLandingRoute: '/',
    widgets: ['MY_TODAY_SHIFT', 'MY_ASSIGNED_WO', 'QUICK_ACTION_TILES'],
  });
  const [savingUserOverrides, setSavingUserOverrides] = useState(false);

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
      void loadData();
    }
  }, [user, canReadRbac, canWriteUsers, loadData]);

  const selectedRole = useMemo(
    () => matrix?.roles.find((r) => r.code === selectedRoleCode) ?? null,
    [matrix, selectedRoleCode],
  );

  // Sync draftRoleDashboard when selected role or matrix changes
  useEffect(() => {
    if (selectedRole?.dashboardConfig) {
      setDraftRoleDashboard({
        defaultLandingRoute: selectedRole.dashboardConfig.defaultLandingRoute,
        widgets: [...selectedRole.dashboardConfig.widgets],
      });
    }
  }, [selectedRole]);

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

  const filteredGroupedPermissions = useMemo(() => {
    if (moduleFilter === 'ALL') return groupedPermissions;
    return groupedPermissions.filter(([mod]) => mod === moduleFilter);
  }, [groupedPermissions, moduleFilter]);

  const togglePermission = (roleCode: RoleCode, permCode: string) => {
    if (!canWriteRbac || roleCode === RoleCode.SUPER_ADMIN) return;
    setDraftPerms((prev) => {
      const next = new Set(prev[roleCode] ?? []);
      if (next.has(permCode)) next.delete(permCode);
      else next.add(permCode);
      return { ...prev, [roleCode]: next };
    });
    setDirtyRoles((prev) => new Set(prev).add(roleCode));
    setMessage(null);
  };

  const applyPresetToRole = (roleCode: RoleCode) => {
    const preset = ROLE_PRESET_PERMS[roleCode];
    if (!preset || !canWriteRbac || roleCode === RoleCode.SUPER_ADMIN) return;
    setDraftPerms((prev) => ({
      ...prev,
      [roleCode]: new Set(preset),
    }));
    setDirtyRoles((prev) => new Set(prev).add(roleCode));
    toast({
      tone: 'info',
      title: t('Preset Dimuat ke Draft', 'Preset Loaded into Draft'),
      description: t(
        `Klik Simpan untuk menerapkan preset ${ROLE_META[roleCode].label} (${preset.length} izin).`,
        `Click Save to apply the ${ROLE_META[roleCode].label} preset (${preset.length} permissions).`,
      ),
    });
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

  const toggleRoleDashboardWidget = (widgetId: DashboardWidgetId) => {
    if (!canWriteRbac || !draftRoleDashboard) return;
    setDraftRoleDashboard((prev) => {
      if (!prev) return prev;
      const exists = prev.widgets.includes(widgetId);
      return {
        ...prev,
        widgets: exists
          ? prev.widgets.filter((w) => w !== widgetId)
          : [...prev.widgets, widgetId],
      };
    });
  };

  const saveRoleDashboard = async () => {
    if (!selectedRole || !draftRoleDashboard || !canWriteRbac) return;
    setSavingRoleDashboard(true);
    try {
      const updated = await runWithProgress(
        t('Menyimpan konfigurasi Main Dashboard role…', 'Saving role Main Dashboard config…'),
        async (setStep) => {
          setStep(60);
          return apiFetch<RbacMatrixDto>(`/rbac/roles/${selectedRole.code}/dashboard`, {
            method: 'PUT',
            body: JSON.stringify(draftRoleDashboard),
          });
        },
      );
      setMatrix(updated);
      toast({
        tone: 'success',
        title: t('Dashboard POV Role Disimpan', 'Role Dashboard POV Saved'),
        description: `${ROLE_META[selectedRole.code].label} · ${draftRoleDashboard.widgets.length} widgets · Landing ${draftRoleDashboard.defaultLandingRoute}`,
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menyimpan Dashboard Role', 'Failed to Save Role Dashboard'),
        description: err instanceof Error ? err.message : 'Save error',
      });
    } finally {
      setSavingRoleDashboard(false);
    }
  };

  const openUserCustomizeModal = (target: RbacRoleUserOverrideDto) => {
    setEditingUser(target);
    setUserGranted(new Set(target.grantedPermissions));
    setUserRevoked(new Set(target.revokedPermissions));
    const roleDash = selectedRole?.dashboardConfig ?? {
      defaultLandingRoute: '/' as DashboardLandingRoute,
      widgets: ['MY_TODAY_SHIFT', 'MY_ASSIGNED_WO', 'QUICK_ACTION_TILES'] as DashboardWidgetId[],
    };
    if (target.customDashboardConfig) {
      setUserUseCustomDashboard(true);
      setUserCustomDashboard({
        defaultLandingRoute: target.customDashboardConfig.defaultLandingRoute,
        widgets: [...target.customDashboardConfig.widgets],
      });
    } else {
      setUserUseCustomDashboard(false);
      setUserCustomDashboard({
        defaultLandingRoute: roleDash.defaultLandingRoute,
        widgets: [...roleDash.widgets],
      });
    }
  };

  const setUserPermEffect = (permCode: string, mode: 'inherit' | 'grant' | 'revoke') => {
    setUserGranted((prev) => {
      const next = new Set(prev);
      if (mode === 'grant') next.add(permCode);
      else next.delete(permCode);
      return next;
    });
    setUserRevoked((prev) => {
      const next = new Set(prev);
      if (mode === 'revoke') next.add(permCode);
      else next.delete(permCode);
      return next;
    });
  };

  const handleSaveUserOverrides = async () => {
    if (!editingUser || !canWriteRbac) return;
    setSavingUserOverrides(true);
    try {
      const updated = await runWithProgress(
        t(`Menyimpan custom akses ${editingUser.fullName}…`, `Saving custom access for ${editingUser.fullName}…`),
        async (setStep) => {
          setStep(60);
          return apiFetch<RbacMatrixDto>(`/rbac/users/${editingUser.id}/overrides`, {
            method: 'PUT',
            body: JSON.stringify({
              grantedPermissions: Array.from(userGranted),
              revokedPermissions: Array.from(userRevoked),
              dashboardConfig: userUseCustomDashboard ? userCustomDashboard : null,
            }),
          });
        },
      );
      setMatrix(updated);
      setEditingUser(null);
      toast({
        tone: 'success',
        title: t('Custom Akses User Disimpan', 'User Custom Overrides Saved'),
        description: t(
          `Perubahan langsung berlaku untuk ${editingUser.fullName}.`,
          `Changes take effect immediately for ${editingUser.fullName}.`,
        ),
      });
    } catch (err) {
      toast({
        tone: 'danger',
        title: t('Gagal Menyimpan Override User', 'Failed to Save User Overrides'),
        description: err instanceof Error ? err.message : 'Save error',
      });
    } finally {
      setSavingUserOverrides(false);
    }
  };

  const handlePreviewRolePov = (roleCode: RoleCode) => {
    const roleObj = matrix?.roles.find((r) => r.code === roleCode);
    if (!roleObj) return;
    setPovPreview({
      label: `Role: ${ROLE_META[roleCode].label}`,
      role: roleCode,
      permissions: Array.from(draftPerms[roleCode] ?? roleObj.permissions),
      dashboardConfig:
        selectedRoleCode === roleCode && draftRoleDashboard
          ? draftRoleDashboard
          : roleObj.dashboardConfig,
    });
    toast({
      tone: 'warning',
      title: t(`Preview POV Aktif: ${ROLE_META[roleCode].label}`, `POV Preview: ${ROLE_META[roleCode].label}`),
      description: t(
        'Lihat perubahan sidebar kiri & akses modul persis seperti POV role ini.',
        'Check the left sidebar & module access exactly as this role sees it.',
      ),
    });
  };

  const handlePreviewUserPov = (target: RbacRoleUserOverrideDto) => {
    const roleObj = matrix?.roles.find((r) => r.code === target.role);
    if (!roleObj) return;
    const effectivePerms = resolveEffectivePermissions(
      roleObj.permissions,
      [
        ...target.grantedPermissions.map((code) => ({ code, effect: 'GRANT' as const })),
        ...target.revokedPermissions.map((code) => ({ code, effect: 'REVOKE' as const })),
      ],
      target.role,
    );
    setPovPreview({
      label: `User: ${target.fullName} (${ROLE_META[target.role].label})`,
      role: target.role,
      userId: target.id,
      permissions: effectivePerms,
      dashboardConfig: target.customDashboardConfig ?? roleObj.dashboardConfig,
    });
    toast({
      tone: 'warning',
      title: t(`Preview POV User: ${target.fullName}`, `User POV Preview: ${target.fullName}`),
      description: t(
        `Sidebar & akses modul disimulasikan dengan ${effectivePerms.length} izin efektif milik user ini.`,
        `Sidebar & modules are now simulated with this user's ${effectivePerms.length} effective permissions.`,
      ),
    });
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
      toast({ tone: 'danger', title: t('Gagal Mencabut Sesi', 'Revoke Failed'), description: msg });
    } finally {
      setBusyUserId(null);
    }
  };

  if (isLoading || !user || (!canReadRbac && !canWriteUsers)) return null;

  const editingRoleBasePerms = new Set(
    editingUser
      ? (matrix?.roles.find((r) => r.code === editingUser.role)?.permissions ?? [])
      : [],
  );

  return (
    <AppShell breadcrumb="RBAC Control Center & Accounts">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-mc-text">
            Super Admin RBAC Control Center
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            {t(
              'Kendali penuh akses semua modul per Role & custom override per User di dalam Role, termasuk pengaturan Main Dashboard (First View) & Preview POV.',
              'Full module access control per Role & per-User overrides inside each Role, including Main Dashboard (First View) & live POV Preview.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {povPreview && (
            <Button variant="secondary" size="sm" onClick={clearPovPreview}>
              <RotateCcw className="h-3.5 w-3.5 text-status-warning" />
              <span>{t('Keluar Preview POV', 'Exit POV Preview')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Control Center Navigation Tabs */}
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-card border border-mc-border-strong bg-mc-surface p-1.5 shadow-sm">
        {(
          [
            {
              id: 'role-users' as const,
              label: t('Role POV, Users & Dashboard', 'Role POV, Users & Dashboard'),
              icon: UserCog,
            },
            {
              id: 'matrix' as const,
              label: t('Matriks Modul (Semua Role)', 'Module Matrix (All Roles)'),
              icon: Sliders,
            },
            {
              id: 'accounts' as const,
              label: t(`Akun & Sesi (${users.length})`, `Accounts & Sessions (${users.length})`),
              icon: Users,
            },
          ]
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-ctrl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'tactile-btn-primary shadow-sm'
                  : 'text-mc-text-secondary hover:bg-mc-secondary hover:text-mc-text'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-semibold text-status-critical">
          {error}
        </div>
      )}
      {message && (
        <div className="mb-4 rounded-ctrl border border-status-success-border bg-status-success-bg px-4 py-3 text-xs font-semibold text-status-success">
          {message}
        </div>
      )}

      {/* TAB 1: ROLE POV + USERS INSIDE ROLE + CUSTOMIZABLE MAIN DASHBOARD */}
      {activeTab === 'role-users' && matrix && (
        <div className="space-y-6">
          {/* Role Selector Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {matrix.roles.map((r) => {
              const selected = r.code === selectedRoleCode;
              const customizedUsersCount = (r.users ?? []).filter(
                (u) =>
                  u.grantedPermissions.length > 0 ||
                  u.revokedPermissions.length > 0 ||
                  Boolean(u.customDashboardConfig),
              ).length;
              return (
                <button
                  key={r.code}
                  type="button"
                  onClick={() => setSelectedRoleCode(r.code)}
                  className={`rounded-card border p-3 text-left transition ${
                    selected
                      ? 'border-mc-accent bg-mc-accent-soft ring-2 ring-mc-accent/30 shadow-sm'
                      : 'border-mc-border bg-mc-surface hover:border-mc-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <RoleBadge role={r.code} />
                  </div>
                  <div className="mt-2 font-mono text-[11px] font-bold text-mc-text tabular-nums">
                    {r.userCount} {t('user', 'users')} · {draftPerms[r.code]?.size ?? r.permissions.length}{' '}
                    {t('izin', 'perms')}
                  </div>
                  {customizedUsersCount > 0 && (
                    <div className="mt-1 font-mono text-[10px] font-semibold text-mc-accent">
                      {customizedUsersCount} custom user
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {selectedRole && (
            <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
              {/* Left Panel: Role Default Main Dashboard & First View Config */}
              <Panel className="overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-4">
                  <div className="flex items-center gap-2">
                    <LayoutDashboard className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-mc-text">
                      {t('Main Dashboard & First View Role', 'Role Main Dashboard & First View')}
                    </h2>
                  </div>
                  {isSuperAdmin && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handlePreviewRolePov(selectedRole.code)}
                    >
                      <Eye className="h-3.5 w-3.5 text-mc-accent" />
                      <span>Preview POV</span>
                    </Button>
                  )}
                </div>

                {draftRoleDashboard && (
                  <div className="space-y-4 p-5">
                    <div>
                      <label className="mb-1.5 block text-xs font-bold text-mc-text">
                        {t('Halaman Pertama Setelah Login (Default Landing)', 'Default First View After Login')}
                      </label>
                      <SelectInput
                        value={draftRoleDashboard.defaultLandingRoute}
                        disabled={!canWriteRbac}
                        onChange={(e) =>
                          setDraftRoleDashboard((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  defaultLandingRoute: e.target.value as DashboardLandingRoute,
                                }
                              : prev,
                          )
                        }
                        className="text-xs"
                      >
                        {LANDING_ROUTE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </SelectInput>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-bold text-mc-text">
                          {t('Widget Aktif di Main Dashboard', 'Enabled Main Dashboard Widgets')}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-mc-accent tabular-nums">
                          {draftRoleDashboard.widgets.length}/{WIDGET_META.length}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {WIDGET_META.map((w) => {
                          const enabled = draftRoleDashboard.widgets.includes(w.id);
                          return (
                            <label
                              key={w.id}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-card border p-2.5 text-xs transition ${
                                enabled
                                  ? 'border-mc-accent/60 bg-mc-accent-soft/50'
                                  : 'border-mc-border bg-mc-surface hover:bg-mc-secondary/40'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={enabled}
                                disabled={!canWriteRbac}
                                onChange={() => toggleRoleDashboardWidget(w.id)}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--mc-accent)]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <span className="font-bold text-mc-text">{w.title}</span>
                                  <span className="rounded-ctrl border border-mc-border bg-mc-surface px-1.5 py-0.2 font-mono text-[9.5px] font-semibold text-mc-text-secondary">
                                    {w.tag}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] leading-snug text-mc-text-secondary">
                                  {w.description}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {canWriteRbac && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={savingRoleDashboard}
                        onClick={() => void saveRoleDashboard()}
                        className="w-full"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>
                          {savingRoleDashboard
                            ? t('Menyimpan…', 'Saving…')
                            : t(
                                `Simpan Dashboard ${ROLE_META[selectedRole.code].label}`,
                                `Save ${ROLE_META[selectedRole.code].label} Dashboard`,
                              )}
                        </span>
                      </Button>
                    )}
                  </div>
                )}
              </Panel>

              {/* Right Panel: Users Inside Selected Role (Per-User Custom Override!) */}
              <Panel className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-4">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-bold text-mc-text">
                      <Users className="h-4 w-4 text-mc-accent" aria-hidden="true" />
                      <span>
                        {t(
                          `Daftar User di Role ${ROLE_META[selectedRole.code].label}`,
                          `Users in ${ROLE_META[selectedRole.code].label} Role`,
                        )}
                      </span>
                      <span className="rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-0.5 font-mono text-[10.5px] font-bold text-mc-text tabular-nums">
                        {selectedRole.users?.length ?? 0}
                      </span>
                    </h2>
                    <p className="mt-0.5 text-xs text-mc-text-secondary">
                      {t(
                        'Setiap user mewarisi izin & dashboard Role ini, dan Anda dapat meng-custom izin (Grant/Revoke) atau Main Dashboard khusus per user.',
                        'Each user inherits this Role permissions & dashboard, and you can customize per-user Grant/Revoke overrides or custom Dashboard.',
                      )}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-mc-border">
                  {(selectedRole.users ?? []).length === 0 ? (
                    <div className="py-12 text-center text-xs text-mc-text-secondary">
                      {t('Belum ada akun pada role ini.', 'No users assigned to this role yet.')}
                    </div>
                  ) : (
                    (selectedRole.users ?? []).map((u) => {
                      const hasCustom =
                        u.grantedPermissions.length > 0 ||
                        u.revokedPermissions.length > 0 ||
                        Boolean(u.customDashboardConfig);
                      return (
                        <div
                          key={u.id}
                          className="flex flex-col justify-between gap-3 p-4 hover:bg-mc-secondary/25 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <UserAvatar fullName={u.fullName} avatarUrl={u.avatarUrl} size="md" />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-mc-text">{u.fullName}</span>
                                {u.employeeCode && (
                                  <span className="font-mono text-[11px] font-bold text-mc-accent">
                                    {u.employeeCode}
                                  </span>
                                )}
                                {!u.isActive && (
                                  <span className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-1.5 py-0.5 font-mono text-[10px] font-bold text-status-critical">
                                    DISABLED
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-xs text-mc-text-secondary">
                                {u.email}
                                {u.positionTitle ? ` · ${u.positionTitle}` : ''}
                                {u.departmentName ? ` (${u.departmentName})` : ''}
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10.5px]">
                                <span className="rounded-ctrl border border-mc-border-strong bg-mc-surface px-2 py-0.5 font-bold text-mc-text tabular-nums">
                                  {u.effectivePermissionsCount} {t('izin aktif', 'active perms')}
                                </span>
                                {!hasCustom ? (
                                  <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-semibold text-mc-text-secondary">
                                    {t('Ikuti Default Role', 'Role Default')}
                                  </span>
                                ) : (
                                  <>
                                    {u.grantedPermissions.length > 0 && (
                                      <span className="rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-0.5 font-bold text-status-success">
                                        +{u.grantedPermissions.length} GRANT
                                      </span>
                                    )}
                                    {u.revokedPermissions.length > 0 && (
                                      <span className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-bold text-status-critical">
                                        -{u.revokedPermissions.length} REVOKE
                                      </span>
                                    )}
                                    {u.customDashboardConfig && (
                                      <span className="rounded-ctrl border border-status-info-border bg-status-info-bg px-2 py-0.5 font-bold text-status-info">
                                        Custom Dashboard ({u.customDashboardConfig.widgets.length})
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {isSuperAdmin && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handlePreviewUserPov(u)}
                              >
                                <Eye className="h-3.5 w-3.5 text-mc-accent" />
                                <span>Preview POV</span>
                              </Button>
                            )}

                            {canWriteRbac && u.role !== RoleCode.SUPER_ADMIN && (
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => openUserCustomizeModal(u)}
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                <span>{t('Customize User', 'Customize User')}</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </Panel>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FULL MODULE PERMISSION MATRIX ACROSS ALL ROLES */}
      {activeTab === 'matrix' && matrix && (
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-mc-border bg-mc-secondary/45 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-mc-text">
                {t('Matriks Izin Granular Semua Modul (38 Permissions)', 'Granular Module Permission Matrix')}
              </h2>
              <p className="text-xs text-mc-text-secondary">
                {t(
                  'Atur akses per modul & sub-tab untuk setiap role, atau muat 1-klik preset operasional tambang.',
                  'Toggle granular module & sub-tab access per role, or apply 1-click mining presets.',
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SelectInput
                aria-label="Filter module"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="w-44 py-1.5 text-xs"
              >
                <option value="ALL">All Modules ({matrix.permissions.length})</option>
                {groupedPermissions.map(([mod, list]) => (
                  <option key={mod} value={mod}>
                    {mod} ({list.length})
                  </option>
                ))}
              </SelectInput>

              {canWriteRbac && (
                <>
                  {([RoleCode.TECHNICIAN, RoleCode.LEADER_TECHNICIAN, RoleCode.FOREMAN] as const).map(
                    (rc) => (
                      <Button
                        key={rc}
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => applyPresetToRole(rc)}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-mc-accent" />
                        <span>Preset {ROLE_META[rc].label}</span>
                      </Button>
                    ),
                  )}
                </>
              )}
            </div>
          </div>

          {/* Unsaved Changes Save Bar */}
          {canWriteRbac && dirtyRoles.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-status-warning-border bg-status-warning-bg px-5 py-2.5 text-xs">
              <span className="font-bold text-status-warning">
                {t(
                  `Ada perubahan belum disimpan pada ${dirtyRoles.size} role.`,
                  `Unsaved permission changes on ${dirtyRoles.size} role(s).`,
                )}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {Array.from(dirtyRoles).map((rc) => (
                  <Button
                    key={rc}
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={savingRole === rc}
                    onClick={() => void saveRolePermissions(rc as RoleCode)}
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>
                      {savingRole === rc
                        ? 'Saving…'
                        : `Simpan ${ROLE_META[rc as RoleCode].label}`}
                    </span>
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                <tr>
                  <th className="min-w-[260px] px-4 py-3 font-semibold">Module / Permission</th>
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
                {filteredGroupedPermissions.map(([moduleName, perms]) =>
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

      {/* TAB 3: REGISTERED ACCOUNTS & SESSIONS */}
      {activeTab === 'accounts' && (
        <Panel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-mc-border bg-mc-secondary/45 px-5 py-4">
            <Users className="h-4 w-4 text-mc-accent" aria-hidden="true" />
            <h2 className="text-base font-semibold text-mc-text">
              Registered Accounts &amp; Active Sessions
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
      )}

      {/* PER-USER CUSTOM RBAC & DASHBOARD OVERRIDE MODAL */}
      <GlassModal
        open={Boolean(editingUser)}
        onClose={() => !savingUserOverrides && setEditingUser(null)}
        maxWidthClass="max-w-5xl"
        title={
          editingUser
            ? `Customize User Access: ${editingUser.fullName}`
            : 'Customize User Access'
        }
        subtitle={
          editingUser
            ? `${editingUser.email} · Base Role: ${ROLE_META[editingUser.role].label}`
            : undefined
        }
      >
        {editingUser && (
          <div className="space-y-5">
            {/* Section A: Optional Custom Main Dashboard Override for this specific user */}
            <ClayCard className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-mc-text">
                    <LayoutDashboard className="h-4 w-4 text-mc-accent" />
                    <span>
                      {t(
                        'Override Main Dashboard & First View Khusus User Ini',
                        'Custom Main Dashboard & First View for This User',
                      )}
                    </span>
                  </h3>
                  <p className="text-xs text-mc-text-secondary">
                    {t(
                      'Nonaktifkan untuk otomatis mengikuti konfigurasi Main Dashboard milik Role.',
                      'Uncheck to inherit the parent Role Main Dashboard configuration.',
                    )}
                  </p>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 rounded-ctrl border border-mc-border-strong bg-mc-surface px-3 py-1.5 text-xs font-bold text-mc-text">
                  <input
                    type="checkbox"
                    checked={userUseCustomDashboard}
                    onChange={(e) => setUserUseCustomDashboard(e.target.checked)}
                    className="h-4 w-4 accent-[var(--mc-accent)]"
                  />
                  <span>{t('Aktifkan Custom Dashboard', 'Enable Custom Dashboard')}</span>
                </label>
              </div>

              {userUseCustomDashboard && (
                <div className="mt-4 space-y-3 border-t border-mc-border pt-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-mc-text">
                      {t('Halaman Pertama (Landing Route)', 'Default Landing Route')}
                    </label>
                    <SelectInput
                      value={userCustomDashboard.defaultLandingRoute}
                      onChange={(e) =>
                        setUserCustomDashboard((prev) => ({
                          ...prev,
                          defaultLandingRoute: e.target.value as DashboardLandingRoute,
                        }))
                      }
                      className="max-w-md text-xs"
                    >
                      {LANDING_ROUTE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </SelectInput>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {WIDGET_META.map((w) => {
                      const active = userCustomDashboard.widgets.includes(w.id);
                      return (
                        <label
                          key={w.id}
                          className={`flex cursor-pointer items-start gap-2 rounded-ctrl border p-2 text-xs ${
                            active
                              ? 'border-mc-accent/60 bg-mc-accent-soft/50'
                              : 'border-mc-border bg-mc-surface'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setUserCustomDashboard((prev) => ({
                                ...prev,
                                widgets: prev.widgets.includes(w.id)
                                  ? prev.widgets.filter((x) => x !== w.id)
                                  : [...prev.widgets, w.id],
                              }))
                            }
                            className="mt-0.5 h-3.5 w-3.5 accent-[var(--mc-accent)]"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-mc-text">{w.title}</div>
                            <div className="text-[10.5px] text-mc-text-secondary">{w.tag}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </ClayCard>

            {/* Section B: Granular Per-User Permission Overrides (Inherit / Grant / Revoke) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-mc-text">
                  <ShieldCheck className="h-4 w-4 text-mc-accent" />
                  <span>
                    {t(
                      'Override Izin Modul Per-User (Ikuti Role / + Izinkan / - Tolak)',
                      'Per-User Module Permission Overrides (Inherit / + Grant / - Revoke)',
                    )}
                  </span>
                </h3>
                <div className="flex items-center gap-2 font-mono text-[11px]">
                  <span className="rounded-ctrl border border-status-success-border bg-status-success-bg px-2 py-0.5 font-bold text-status-success">
                    +{userGranted.size} GRANT
                  </span>
                  <span className="rounded-ctrl border border-status-critical-border bg-status-critical-bg px-2 py-0.5 font-bold text-status-critical">
                    -{userRevoked.size} REVOKE
                  </span>
                </div>
              </div>

              <div className="max-h-[45vh] space-y-3 overflow-y-auto pr-1">
                {groupedPermissions.map(([moduleName, perms]) => (
                  <div
                    key={moduleName}
                    className="overflow-hidden rounded-card border border-mc-border bg-mc-surface"
                  >
                    <div className="border-b border-mc-border bg-mc-secondary/50 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-mc-accent">
                      {moduleName}
                    </div>
                    <div className="divide-y divide-mc-border">
                      {perms.map((perm) => {
                        const roleHas = editingRoleBasePerms.has(perm.code);
                        const mode: 'inherit' | 'grant' | 'revoke' = userGranted.has(perm.code)
                          ? 'grant'
                          : userRevoked.has(perm.code)
                            ? 'revoke'
                            : 'inherit';

                        return (
                          <div
                            key={perm.code}
                            className="flex flex-col justify-between gap-2 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-mc-text">{perm.label}</div>
                              <div className="font-mono text-[10px] text-mc-text-secondary">
                                {perm.code} ·{' '}
                                {roleHas
                                  ? t('Role: Diizinkan', 'Role: Allowed')
                                  : t('Role: Tidak Diizinkan', 'Role: Denied')}
                              </div>
                            </div>

                            <div className="inline-flex shrink-0 items-center gap-1 rounded-ctrl border border-mc-border-strong bg-mc-secondary/60 p-0.5">
                              <button
                                type="button"
                                onClick={() => setUserPermEffect(perm.code, 'inherit')}
                                className={`rounded-ctrl px-2 py-1 text-[10.5px] font-bold transition ${
                                  mode === 'inherit'
                                    ? 'bg-mc-surface text-mc-text shadow-sm'
                                    : 'text-mc-text-secondary hover:text-mc-text'
                                }`}
                              >
                                {t('Ikuti Role', 'Inherit')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setUserPermEffect(perm.code, 'grant')}
                                className={`rounded-ctrl px-2 py-1 text-[10.5px] font-bold transition ${
                                  mode === 'grant'
                                    ? 'bg-[var(--mc-success)] text-white shadow-sm'
                                    : 'text-status-success hover:bg-status-success-bg'
                                }`}
                              >
                                + Grant
                              </button>
                              <button
                                type="button"
                                onClick={() => setUserPermEffect(perm.code, 'revoke')}
                                className={`rounded-ctrl px-2 py-1 text-[10.5px] font-bold transition ${
                                  mode === 'revoke'
                                    ? 'bg-[var(--mc-critical)] text-white shadow-sm'
                                    : 'text-status-critical hover:bg-status-critical-bg'
                                }`}
                              >
                                - Revoke
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-mc-border pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={savingUserOverrides}
                onClick={() => {
                  setUserGranted(new Set());
                  setUserRevoked(new Set());
                  setUserUseCustomDashboard(false);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t('Reset ke Default Role', 'Reset to Role Default')}</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={savingUserOverrides}
                  onClick={() => setEditingUser(null)}
                >
                  {t('Batal', 'Cancel')}
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={savingUserOverrides}
                  onClick={() => void handleSaveUserOverrides()}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>
                    {savingUserOverrides
                      ? t('Menyimpan…', 'Saving…')
                      : t('Simpan Custom User', 'Save User Overrides')}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </GlassModal>
    </AppShell>
  );
}
