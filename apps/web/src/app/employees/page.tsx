'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  GitBranch,
  Layers,
  MapPin,
  PhoneCall,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DepartmentDto,
  EmployeeDto,
  EmploymentStatus,
  EmploymentType,
  OrgTreeNodeDto,
  PERMISSIONS,
  PositionDto,
  ROLE_META,
  RoleCode,
  SectionDto,
  SiteDto,
} from '@minecolabs/shared';
import { AppShell } from '@/components/AppShell';
import { EmploymentStatusBadge, RoleBadge } from '@/components/StatusBadges';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type TabKey = 'directory' | 'orgchart' | 'structure';

function OrgNodeCard({ node, depth = 0 }: { node: OrgTreeNodeDto; depth?: number }) {
  return (
    <div className={depth > 0 ? 'ml-6 border-l border-slate-800 pl-4 pt-2' : 'pt-2'}>
      <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-3.5 transition hover:border-amber-500/40">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-amber-400">
                {node.employeeCode}
              </span>
              <span className="text-sm font-semibold text-white">{node.fullName}</span>
              {node.roleCode && <RoleBadge role={node.roleCode} />}
              <EmploymentStatusBadge status={node.employmentStatus} />
            </div>
            <div className="mt-1 text-xs text-slate-300">
              {node.positionTitle || 'Tanpa Jabatan'}
              {node.departmentName ? ` · ${node.departmentName}` : ''}
              {node.sectionName ? ` / ${node.sectionName}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            {node.workPatternLabel && (
              <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono">
                Pola {node.workPatternLabel}
              </span>
            )}
            {node.isOnCallEligible && (
              <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-300">
                <PhoneCall className="h-3 w-3" />
                On-Call
              </span>
            )}
          </div>
        </div>
      </div>

      {node.children.length > 0 && (
        <div className="mt-1 space-y-1">
          {node.children.map((child) => (
            <OrgNodeCard key={child.id} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function EmployeesOrgPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const router = useRouter();

  const canReadEmployees = hasPermission(PERMISSIONS.EMPLOYEE_READ);
  const canWriteEmployees = hasPermission(PERMISSIONS.EMPLOYEE_WRITE);
  const canReadOrg = hasPermission(PERMISSIONS.ORG_READ);
  const canWriteOrg = hasPermission(PERMISSIONS.ORG_WRITE);

  const [tab, setTab] = useState<TabKey>('directory');
  const [employees, setEmployees] = useState<EmployeeDto[]>([]);
  const [tree, setTree] = useState<OrgTreeNodeDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [sections, setSections] = useState<SectionDto[]>([]);
  const [positions, setPositions] = useState<PositionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Employee modal state
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeDto | null>(null);
  const [empCode, setEmpCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>(EmploymentType.PERMANENT);
  const [employmentStatus, setEmploymentStatus] = useState<EmploymentStatus>(EmploymentStatus.ACTIVE);
  const [workPatternLabel, setWorkPatternLabel] = useState('5:2');
  const [defaultShiftLabel, setDefaultShiftLabel] = useState('SHIFT_PAGI');
  const [isOnCallEligible, setIsOnCallEligible] = useState(false);
  const [siteId, setSiteId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [positionId, setPositionId] = useState('');
  const [supervisorId, setSupervisorId] = useState('');
  const [createLoginAccount, setCreateLoginAccount] = useState(true);
  const [loginPassword, setLoginPassword] = useState('ChangeMe123!');
  const [roleCode, setRoleCode] = useState<RoleCode>(RoleCode.TECHNICIAN);
  const [saving, setSaving] = useState(false);

  // Quick structural create states
  const [newSiteCode, setNewSiteCode] = useState('');
  const [newSiteName, setNewSiteName] = useState('');
  const [newDeptCode, setNewDeptCode] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptSiteId, setNewDeptSiteId] = useState('');
  const [newSecCode, setNewSecCode] = useState('');
  const [newSecName, setNewSecName] = useState('');
  const [newSecDeptId, setNewSecDeptId] = useState('');
  const [newPosCode, setNewPosCode] = useState('');
  const [newPosTitle, setNewPosTitle] = useState('');
  const [newPosGrade, setNewPosGrade] = useState(4);
  const [newPosRole, setNewPosRole] = useState<RoleCode>(RoleCode.TECHNICIAN);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!canReadEmployees && !canReadOrg) {
        router.replace('/public');
      } else if (!canReadEmployees && canReadOrg) {
        setTab('orgchart');
      }
    }
  }, [isLoading, user, canReadEmployees, canReadOrg, router]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (deptFilter) qs.set('departmentId', deptFilter);
      if (statusFilter) qs.set('status', statusFilter);

      const [emps, orgTree, s, d, sec, pos] = await Promise.all([
        canReadEmployees
          ? apiFetch<EmployeeDto[]>(`/employees?${qs.toString()}`)
          : Promise.resolve([]),
        canReadOrg ? apiFetch<OrgTreeNodeDto[]>('/org/tree') : Promise.resolve([]),
        canReadOrg ? apiFetch<SiteDto[]>('/org/sites') : Promise.resolve([]),
        canReadOrg ? apiFetch<DepartmentDto[]>('/org/departments') : Promise.resolve([]),
        canReadOrg ? apiFetch<SectionDto[]>('/org/sections') : Promise.resolve([]),
        canReadOrg ? apiFetch<PositionDto[]>('/org/positions') : Promise.resolve([]),
      ]);
      setEmployees(emps);
      setTree(orgTree);
      setSites(s);
      setDepartments(d);
      setSections(sec);
      setPositions(pos);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data karyawan & organisasi');
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, statusFilter, canReadEmployees, canReadOrg]);

  useEffect(() => {
    if (user && (canReadEmployees || canReadOrg)) {
      loadAll();
    }
  }, [user, canReadEmployees, canReadOrg, loadAll]);

  const openCreateModal = () => {
    setEditingEmp(null);
    setEmpCode('');
    setFullName('');
    setEmail('');
    setPhone('');
    setEmploymentType(EmploymentType.PERMANENT);
    setEmploymentStatus(EmploymentStatus.ACTIVE);
    setWorkPatternLabel('5:2');
    setDefaultShiftLabel('SHIFT_PAGI');
    setIsOnCallEligible(false);
    setSiteId(sites[0]?.id ?? '');
    setDepartmentId(departments[0]?.id ?? '');
    setSectionId('');
    setPositionId(positions.find((p) => p.defaultRoleCode === RoleCode.TECHNICIAN)?.id ?? '');
    setSupervisorId('');
    setCreateLoginAccount(true);
    setLoginPassword('ChangeMe123!');
    setRoleCode(RoleCode.TECHNICIAN);
    setShowEmpModal(true);
  };

  const openEditModal = (emp: EmployeeDto) => {
    setEditingEmp(emp);
    setEmpCode(emp.employeeCode);
    setFullName(emp.fullName);
    setEmail(emp.email ?? '');
    setPhone(emp.phone ?? '');
    setEmploymentType(emp.employmentType);
    setEmploymentStatus(emp.employmentStatus);
    setWorkPatternLabel(emp.workPatternLabel ?? '5:2');
    setDefaultShiftLabel(emp.defaultShiftLabel ?? 'SHIFT_PAGI');
    setIsOnCallEligible(emp.isOnCallEligible);
    setSiteId(emp.siteId ?? '');
    setDepartmentId(emp.departmentId ?? '');
    setSectionId(emp.sectionId ?? '');
    setPositionId(emp.positionId ?? '');
    setSupervisorId(emp.supervisorId ?? '');
    setCreateLoginAccount(false);
    setShowEmpModal(true);
  };

  const handleSaveEmployee = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingEmp) {
        await apiFetch(`/employees/${editingEmp.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName,
            email: email || null,
            phone: phone || null,
            employmentType,
            employmentStatus,
            workPatternLabel,
            defaultShiftLabel,
            isOnCallEligible,
            siteId: siteId || null,
            departmentId: departmentId || null,
            sectionId: sectionId || null,
            positionId: positionId || null,
            supervisorId: supervisorId || null,
          }),
        });
      } else {
        await apiFetch('/employees', {
          method: 'POST',
          body: JSON.stringify({
            employeeCode: empCode,
            fullName,
            email: email || undefined,
            phone: phone || undefined,
            employmentType,
            employmentStatus,
            workPatternLabel,
            defaultShiftLabel,
            isOnCallEligible,
            siteId: siteId || undefined,
            departmentId: departmentId || undefined,
            sectionId: sectionId || undefined,
            positionId: positionId || undefined,
            supervisorId: supervisorId || undefined,
            createLoginAccount,
            ...(createLoginAccount ? { loginPassword, roleCode } : {}),
          }),
        });
      }
      setShowEmpModal(false);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data karyawan');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateOrgEntity = async (
    endpoint: string,
    payload: Record<string, unknown>,
    reset: () => void,
  ) => {
    setError(null);
    try {
      await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      reset();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan entitas struktural');
    }
  };

  if (isLoading || !user) return null;

  const filteredSectionsForModal = departmentId
    ? sections.filter((s) => s.departmentId === departmentId)
    : sections;

  return (
    <AppShell>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Manajemen Karyawan &amp; Struktural
          </h1>
          <p className="text-sm text-slate-400">
            Direktori personel, hierarki atasan (Org Chart), pola shift (5:2 / 6:1), dan master struktural
          </p>
        </div>

        {canWriteEmployees && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            <UserPlus className="h-4 w-4" />
            Tambah Karyawan
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {canReadEmployees && (
          <button
            onClick={() => setTab('directory')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'directory'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Direktori Karyawan ({employees.length})
          </button>
        )}
        {canReadOrg && (
          <button
            onClick={() => setTab('orgchart')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'orgchart'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Struktur Organisasi (Org Chart)
          </button>
        )}
        {canReadOrg && (
          <button
            onClick={() => setTab('structure')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'structure'
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Master Struktural (Site / Dept / Section / Jabatan)
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* TAB 1: Employee Directory */}
      {tab === 'directory' && canReadEmployees && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari NIK, nama karyawan, atau email..."
                className="w-full rounded-lg border border-slate-800 bg-[#0f172a] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Semua Departemen</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-800 bg-[#0f172a] px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              <option value="">Semua Status</option>
              {Object.values(EmploymentStatus).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a]">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-400">Memuat karyawan...</div>
            ) : employees.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Belum ada karyawan yang cocok dengan filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-800 bg-slate-900/80 uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">NIK &amp; Nama</th>
                      <th className="px-4 py-3">Struktural</th>
                      <th className="px-4 py-3">Atasan Langsung</th>
                      <th className="px-4 py-3">Shift &amp; On-Call</th>
                      <th className="px-4 py-3">Akun &amp; RBAC</th>
                      <th className="px-4 py-3">Status</th>
                      {canWriteEmployees && <th className="px-4 py-3 text-right">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {employees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-slate-900/50">
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-amber-400">
                            {emp.employeeCode}
                          </div>
                          <div className="font-medium text-white">{emp.fullName}</div>
                          <div className="text-[11px] text-slate-400">
                            {emp.email || emp.phone || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-200">
                            {emp.position?.title ?? '—'}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {emp.department?.name ?? 'Tanpa Dept'}
                            {emp.section ? ` / ${emp.section.name}` : ''}
                          </div>
                          {emp.site && (
                            <div className="text-[11px] text-slate-500">{emp.site.name}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {emp.supervisor ? (
                            <div>
                              <div>{emp.supervisor.fullName}</div>
                              <div className="font-mono text-[11px] text-slate-500">
                                {emp.supervisor.employeeCode}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">Top Level</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-slate-200">
                            {emp.workPatternLabel || '—'} · {emp.defaultShiftLabel || '—'}
                          </div>
                          {emp.isOnCallEligible && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-300">
                              <PhoneCall className="h-2.5 w-2.5" />
                              On-Call Eligible
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {emp.user ? (
                            <div className="space-y-1">
                              <RoleBadge role={emp.user.role} />
                              <div className="text-[11px] text-slate-400">
                                {emp.user.isActive ? 'Akun Aktif' : 'Akun Nonaktif'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">Tanpa Login</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <EmploymentStatusBadge status={emp.employmentStatus} />
                          <div className="mt-1 text-[10px] text-slate-500">
                            {emp.employmentType}
                          </div>
                        </td>
                        {canWriteEmployees && (
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => openEditModal(emp)}
                              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-500/50 hover:text-white"
                            >
                              Edit
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Reporting Org Chart */}
      {tab === 'orgchart' && canReadOrg && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Hierarki Pelaporan Struktural (Org Tree)
              </h2>
              <p className="text-xs text-slate-400">
                Menampilkan alur komando dan approval dari pimpinan hingga teknisi lapangan
              </p>
            </div>
          </div>

          {tree.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Belum ada data hierarki karyawan.
            </div>
          ) : (
            <div className="space-y-3">
              {tree.map((rootNode) => (
                <OrgNodeCard key={rootNode.id} node={rootNode} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Master Structural Data */}
      {tab === 'structure' && canReadOrg && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Sites */}
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <MapPin className="h-4 w-4 text-amber-400" />
              Sites ({sites.length})
            </h2>
            <div className="mb-4 space-y-2">
              {sites.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-amber-400">{s.code}</span>{' '}
                    <span className="text-white">{s.name}</span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {s._count?.employees ?? 0} emp
                  </span>
                </div>
              ))}
            </div>
            {canWriteOrg && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateOrgEntity(
                    '/org/sites',
                    { code: newSiteCode, name: newSiteName },
                    () => {
                      setNewSiteCode('');
                      setNewSiteName('');
                    },
                  );
                }}
                className="flex gap-2"
              >
                <input
                  required
                  value={newSiteCode}
                  onChange={(e) => setNewSiteCode(e.target.value)}
                  placeholder="Kode (PIT-SOUTH)"
                  className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  required
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="Nama Site"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Departments */}
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Building2 className="h-4 w-4 text-sky-400" />
              Departemen ({departments.length})
            </h2>
            <div className="mb-4 space-y-2">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-sky-400">{d.code}</span>{' '}
                    <span className="text-white">{d.name}</span>
                    {d.headEmployee && (
                      <div className="text-[11px] text-slate-400">
                        Head: {d.headEmployee.fullName}
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {d._count?.employees ?? 0} emp
                  </span>
                </div>
              ))}
            </div>
            {canWriteOrg && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateOrgEntity(
                    '/org/departments',
                    {
                      code: newDeptCode,
                      name: newDeptName,
                      siteId: newDeptSiteId || undefined,
                    },
                    () => {
                      setNewDeptCode('');
                      setNewDeptName('');
                      setNewDeptSiteId('');
                    },
                  );
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  required
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value)}
                  placeholder="Kode (OPS-PIT)"
                  className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="Nama Departemen"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <select
                  value={newDeptSiteId}
                  onChange={(e) => setNewDeptSiteId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="">Site...</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}
                    </option>
                  ))}
                </select>
                <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Sections / Crews */}
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Layers className="h-4 w-4 text-indigo-400" />
              Sections / Crews ({sections.length})
            </h2>
            <div className="mb-4 space-y-2">
              {sections.map((sec) => (
                <div
                  key={sec.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-indigo-300">{sec.code}</span>{' '}
                    <span className="text-white">{sec.name}</span>
                    {sec.department && (
                      <div className="text-[11px] text-slate-400">
                        Dept: {sec.department.name}
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {sec._count?.employees ?? 0} emp
                  </span>
                </div>
              ))}
            </div>
            {canWriteOrg && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSecDeptId) return;
                  handleCreateOrgEntity(
                    '/org/sections',
                    {
                      code: newSecCode,
                      name: newSecName,
                      departmentId: newSecDeptId,
                    },
                    () => {
                      setNewSecCode('');
                      setNewSecName('');
                    },
                  );
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  required
                  value={newSecCode}
                  onChange={(e) => setNewSecCode(e.target.value)}
                  placeholder="Kode (CREW-B)"
                  className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  required
                  value={newSecName}
                  onChange={(e) => setNewSecName(e.target.value)}
                  placeholder="Nama Section/Crew"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <select
                  required
                  value={newSecDeptId}
                  onChange={(e) => setNewSecDeptId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="">Pilih Dept*</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>

          {/* Positions */}
          <div className="rounded-xl border border-slate-800 bg-[#0f172a] p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Users className="h-4 w-4 text-emerald-400" />
              Jabatan Struktural ({positions.length})
            </h2>
            <div className="mb-4 space-y-2">
              {positions.map((pos) => (
                <div
                  key={pos.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-emerald-300">{pos.code}</span>{' '}
                    <span className="text-white">{pos.title}</span>
                    <span className="ml-2 text-[11px] text-slate-500">
                      Grade {pos.gradeLevel}
                    </span>
                  </div>
                  <RoleBadge role={pos.defaultRoleCode} />
                </div>
              ))}
            </div>
            {canWriteOrg && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateOrgEntity(
                    '/org/positions',
                    {
                      code: newPosCode,
                      title: newPosTitle,
                      gradeLevel: Number(newPosGrade),
                      defaultRoleCode: newPosRole,
                    },
                    () => {
                      setNewPosCode('');
                      setNewPosTitle('');
                    },
                  );
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  required
                  value={newPosCode}
                  onChange={(e) => setNewPosCode(e.target.value)}
                  placeholder="Kode (POS-WELDER)"
                  className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  required
                  value={newPosTitle}
                  onChange={(e) => setNewPosTitle(e.target.value)}
                  placeholder="Nama Jabatan"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={newPosGrade}
                  onChange={(e) => setNewPosGrade(Number(e.target.value))}
                  className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  title="Grade Level"
                />
                <select
                  value={newPosRole}
                  onChange={(e) => setNewPosRole(e.target.value as RoleCode)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  {Object.values(RoleCode).map((rc) => (
                    <option key={rc} value={rc}>
                      {ROLE_META[rc].label}
                    </option>
                  ))}
                </select>
                <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950">
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Employee Modal */}
      {showEmpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <div className="my-6 w-full max-w-2xl rounded-2xl border border-slate-800 bg-[#0f172a] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {editingEmp ? `Edit Karyawan — ${editingEmp.employeeCode}` : 'Tambah Karyawan Baru'}
              </h2>
              <button
                onClick={() => setShowEmpModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-slate-300">NIK / Employee Code*</label>
                  <input
                    required
                    disabled={Boolean(editingEmp)}
                    value={empCode}
                    onChange={(e) => setEmpCode(e.target.value)}
                    placeholder="MC-0009"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white disabled:opacity-60"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-slate-300">Nama Lengkap*</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama lengkap karyawan"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-slate-300">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@minecolabs.local"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Nomor HP</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+62 812-xxxx-xxxx"
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-slate-300">Site Penempatan</label>
                  <select
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="">— Pilih Site —</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Departemen</label>
                  <select
                    value={departmentId}
                    onChange={(e) => {
                      setDepartmentId(e.target.value);
                      setSectionId('');
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="">— Pilih Departemen —</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-slate-300">Section / Crew</label>
                  <select
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="">— Pilih Section —</option>
                    {filteredSectionsForModal.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Jabatan Struktural</label>
                  <select
                    value={positionId}
                    onChange={(e) => {
                      setPositionId(e.target.value);
                      const pos = positions.find((p) => p.id === e.target.value);
                      if (pos && !editingEmp) {
                        setRoleCode(pos.defaultRoleCode);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="">— Pilih Jabatan —</option>
                    {positions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} (G{p.gradeLevel})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Atasan Langsung</label>
                  <select
                    value={supervisorId}
                    onChange={(e) => setSupervisorId(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white"
                  >
                    <option value="">— Top Level / Tanpa Atasan —</option>
                    {employees
                      .filter((e) => e.id !== editingEmp?.id)
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.employeeCode} — {e.fullName}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-slate-300">Tipe Kerja</label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    {Object.values(EmploymentType).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Status</label>
                  <select
                    value={employmentStatus}
                    onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    {Object.values(EmploymentStatus).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Pola Siklus Shift</label>
                  <select
                    value={workPatternLabel}
                    onChange={(e) => setWorkPatternLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    <option value="5:2">5:2 (5 Kerja : 2 Off)</option>
                    <option value="6:1">6:1 (6 Kerja : 1 Off)</option>
                    <option value="4:2">4:2 (4 Kerja : 2 Off)</option>
                    <option value="ROSTER-6:2">Roster Cuti 6:2</option>
                    <option value="ROSTER-4:1">Roster Cuti 4:1</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">Shift Default</label>
                  <select
                    value={defaultShiftLabel}
                    onChange={(e) => setDefaultShiftLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    <option value="SHIFT_PAGI">SHIFT_PAGI</option>
                    <option value="SHIFT_SIANG">SHIFT_SIANG</option>
                    <option value="SHIFT_MALAM">SHIFT_MALAM</option>
                    <option value="NON_SHIFT">NON_SHIFT</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={isOnCallEligible}
                  onChange={(e) => setIsOnCallEligible(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-500"
                />
                Tersedia untuk jadwal On-Call / Standby
              </label>

              {!editingEmp && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
                  <label className="flex items-center gap-2 font-semibold text-amber-300">
                    <input
                      type="checkbox"
                      checked={createLoginAccount}
                      onChange={(e) => setCreateLoginAccount(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-500"
                    />
                    Sekaligus buatkan akun login aplikasi (RBAC 6+1)
                  </label>

                  {createLoginAccount && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-slate-300">Role RBAC</label>
                        <select
                          value={roleCode}
                          onChange={(e) => setRoleCode(e.target.value as RoleCode)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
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
                      </div>
                      <div>
                        <label className="mb-1 block text-slate-300">Password Awal</label>
                        <input
                          type="password"
                          required={createLoginAccount}
                          minLength={8}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEmpModal(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 font-medium text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
