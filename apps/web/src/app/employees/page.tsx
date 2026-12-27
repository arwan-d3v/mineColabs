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
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  BatchImportTarget,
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
import { BatchImportModal } from '@/components/imports/BatchImportModal';
import { AppShell } from '@/components/navigation/AppShell';
import {
  EmploymentStatusBadge,
  RoleBadge,
} from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { FieldLabel, SelectInput, TextInput } from '@/components/ui/FormControls';
import { ClayCard, GlassModal, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type TabKey = 'directory' | 'orgchart' | 'structure';

function OrgNodeCard({ node, depth = 0 }: { node: OrgTreeNodeDto; depth?: number }) {
  return (
    <div className={depth > 0 ? 'ml-6 border-l-2 border-mc-border-strong pl-4 pt-2.5' : 'pt-2.5'}>
      <ClayCard className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-mc-accent tabular-nums">
                {node.employeeCode}
              </span>
              <span className="text-sm font-semibold text-mc-text">{node.fullName}</span>
              {node.roleCode && <RoleBadge role={node.roleCode} />}
              <EmploymentStatusBadge status={node.employmentStatus} />
            </div>
            <div className="mt-1 text-xs text-mc-text-secondary">
              {node.positionTitle || 'Unassigned Position'}
              {node.departmentName ? ` · ${node.departmentName}` : ''}
              {node.sectionName ? ` / ${node.sectionName}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            {node.workPatternLabel && (
              <span className="rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-mc-text tabular-nums">
                Cycle {node.workPatternLabel}
              </span>
            )}
            {node.isOnCallEligible && (
              <span className="inline-flex items-center gap-1 rounded-ctrl border border-status-info-border bg-status-info-bg px-2 py-0.5 text-[11px] font-semibold text-status-info">
                <PhoneCall className="h-3 w-3" aria-hidden="true" />
                On-Call
              </span>
            )}
          </div>
        </div>
      </ClayCard>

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
  const [showImportModal, setShowImportModal] = useState(false);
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
      setError(err instanceof Error ? err.message : 'Failed to load workforce data');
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
    setLoginPassword('');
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
      setError(err instanceof Error ? err.message : 'Failed to save employee record');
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
      setError(err instanceof Error ? err.message : 'Failed to add structural entity');
    }
  };

  if (isLoading || !user) return null;

  const filteredSectionsForModal = departmentId
    ? sections.filter((s) => s.departmentId === departmentId)
    : sections;

  return (
    <AppShell breadcrumb="Employees & Org">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            Workforce &amp; Organizational Structure
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            Personnel directory, reporting org chart, shift patterns (5:2 / 6:1), and structural master entities
          </p>
        </div>

        {canWriteEmployees && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => setShowImportModal(true)}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Batch Import CSV</span>
            </Button>
            <Button variant="primary" onClick={openCreateModal}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Add Employee</span>
            </Button>
          </div>
        )}
      </div>

      {/* Tactile Tab Controls */}
      <div
        role="tablist"
        aria-label="Workforce management sections"
        className="mb-5 flex flex-wrap gap-2 border-b border-mc-border pb-3"
      >
        {canReadEmployees && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'directory'}
            onClick={() => setTab('directory')}
            className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'directory'
                ? 'tactile-btn-primary'
                : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Directory ({employees.length})</span>
          </button>
        )}
        {canReadOrg && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'orgchart'}
            onClick={() => setTab('orgchart')}
            className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'orgchart'
                ? 'tactile-btn-primary'
                : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Org Chart</span>
          </button>
        )}
        {canReadOrg && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'structure'}
            onClick={() => setTab('structure')}
            className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'structure'
                ? 'tactile-btn-primary'
                : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Master Structure</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}

      {/* TAB 1: Dense Opaque Employee Directory Table */}
      {tab === 'directory' && canReadEmployees && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-mc-text-secondary"
                aria-hidden="true"
              />
              <TextInput
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search NIK, employee name, or email..."
                aria-label="Search employees"
                className="pl-9 text-xs"
              />
            </div>

            <SelectInput
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              aria-label="Filter by department"
              className="sm:w-56 text-xs"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </SelectInput>

            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by employment status"
              className="sm:w-44 text-xs"
            >
              <option value="">All Statuses</option>
              {Object.values(EmploymentStatus).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </SelectInput>
          </div>

          <Panel className="overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-mc-text-secondary">
                Loading workforce directory...
              </div>
            ) : employees.length === 0 ? (
              <div className="p-8 text-center text-sm text-mc-text-secondary">
                No personnel match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">NIK &amp; Employee</th>
                      <th className="px-4 py-3 font-semibold">Placement</th>
                      <th className="px-4 py-3 font-semibold">Direct Supervisor</th>
                      <th className="px-4 py-3 font-semibold">Shift &amp; On-Call</th>
                      <th className="px-4 py-3 font-semibold">Account &amp; RBAC</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      {canWriteEmployees && (
                        <th className="px-4 py-3 text-right font-semibold">Action</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {employees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-mc-secondary/40">
                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-mc-accent tabular-nums">
                            {emp.employeeCode}
                          </div>
                          <div className="font-semibold text-mc-text">{emp.fullName}</div>
                          <div className="text-[11px] text-mc-text-secondary">
                            {emp.email || emp.phone || '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-mc-text">
                            {emp.position?.title ?? '—'}
                          </div>
                          <div className="text-[11px] text-mc-text-secondary">
                            {emp.department?.name ?? 'No Department'}
                            {emp.section ? ` / ${emp.section.name}` : ''}
                          </div>
                          {emp.site && (
                            <div className="text-[11px] text-mc-text-secondary">
                              {emp.site.name}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-mc-text-secondary">
                          {emp.supervisor ? (
                            <div>
                              <div className="font-medium text-mc-text">
                                {emp.supervisor.fullName}
                              </div>
                              <div className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
                                {emp.supervisor.employeeCode}
                              </div>
                            </div>
                          ) : (
                            <span>Top Level</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono font-medium text-mc-text tabular-nums">
                            {emp.workPatternLabel || '—'} · {emp.defaultShiftLabel || '—'}
                          </div>
                          {emp.isOnCallEligible && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-ctrl border border-status-info-border bg-status-info-bg px-1.5 py-0.5 text-[10px] font-semibold text-status-info">
                              <PhoneCall className="h-2.5 w-2.5" aria-hidden="true" />
                              On-Call Eligible
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {emp.user ? (
                            <div className="space-y-1">
                              <RoleBadge role={emp.user.role} />
                              <div className="text-[11px] text-mc-text-secondary">
                                {emp.user.isActive ? 'Account Active' : 'Account Disabled'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-mc-text-secondary">No Login</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <EmploymentStatusBadge status={emp.employmentStatus} />
                          <div className="mt-1 font-mono text-[10px] text-mc-text-secondary">
                            {emp.employmentType}
                          </div>
                        </td>
                        {canWriteEmployees && (
                          <td className="px-4 py-3 text-right">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditModal(emp)}
                              className="px-2.5 py-1 text-[11px]"
                            >
                              Edit
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 2: Reporting Org Chart */}
      {tab === 'orgchart' && canReadOrg && (
        <Panel className="bg-mc-secondary/35 p-5">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-mc-text">
              Structural Reporting Tree
            </h2>
            <p className="text-xs text-mc-text-secondary">
              Command and approval hierarchy from leadership through field technicians
            </p>
          </div>

          {tree.length === 0 ? (
            <div className="py-8 text-center text-sm text-mc-text-secondary">
              No employee reporting tree data available.
            </div>
          ) : (
            <div className="space-y-3">
              {tree.map((rootNode) => (
                <OrgNodeCard key={rootNode.id} node={rootNode} />
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* TAB 3: Master Structural Panels */}
      {tab === 'structure' && canReadOrg && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Sites */}
          <Panel className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-mc-text">
              <MapPin className="h-4 w-4 text-mc-accent" aria-hidden="true" />
              <span>Sites</span>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                ({sites.length})
              </span>
            </h2>
            <div className="mb-4 space-y-2">
              {sites.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-ctrl border border-mc-border bg-mc-secondary/45 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-mc-accent">{s.code}</span>{' '}
                    <span className="font-medium text-mc-text">{s.name}</span>
                  </div>
                  <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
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
                <TextInput
                  required
                  value={newSiteCode}
                  onChange={(e) => setNewSiteCode(e.target.value)}
                  placeholder="Code (PIT-SOUTH)"
                  className="w-32 py-1.5 text-xs"
                />
                <TextInput
                  required
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="Site Name"
                  className="flex-1 py-1.5 text-xs"
                />
                <Button type="submit" variant="primary" size="sm" aria-label="Add site">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </form>
            )}
          </Panel>

          {/* Departments */}
          <Panel className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-mc-text">
              <Building2 className="h-4 w-4 text-mc-accent" aria-hidden="true" />
              <span>Departments</span>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                ({departments.length})
              </span>
            </h2>
            <div className="mb-4 space-y-2">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-ctrl border border-mc-border bg-mc-secondary/45 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-mc-accent">{d.code}</span>{' '}
                    <span className="font-medium text-mc-text">{d.name}</span>
                    {d.headEmployee && (
                      <div className="text-[11px] text-mc-text-secondary">
                        Head: {d.headEmployee.fullName}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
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
                <TextInput
                  required
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value)}
                  placeholder="Code (OPS-PIT)"
                  className="w-28 py-1.5 text-xs"
                />
                <TextInput
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="Department Name"
                  className="flex-1 py-1.5 text-xs"
                />
                <SelectInput
                  value={newDeptSiteId}
                  onChange={(e) => setNewDeptSiteId(e.target.value)}
                  className="w-28 py-1.5 text-xs"
                >
                  <option value="">Site...</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code}
                    </option>
                  ))}
                </SelectInput>
                <Button type="submit" variant="primary" size="sm" aria-label="Add department">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </form>
            )}
          </Panel>

          {/* Sections / Crews */}
          <Panel className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-mc-text">
              <Layers className="h-4 w-4 text-mc-accent" aria-hidden="true" />
              <span>Sections / Crews</span>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                ({sections.length})
              </span>
            </h2>
            <div className="mb-4 space-y-2">
              {sections.map((sec) => (
                <div
                  key={sec.id}
                  className="flex items-center justify-between rounded-ctrl border border-mc-border bg-mc-secondary/45 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-mc-accent">{sec.code}</span>{' '}
                    <span className="font-medium text-mc-text">{sec.name}</span>
                    {sec.department && (
                      <div className="text-[11px] text-mc-text-secondary">
                        Dept: {sec.department.name}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-mc-text-secondary tabular-nums">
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
                <TextInput
                  required
                  value={newSecCode}
                  onChange={(e) => setNewSecCode(e.target.value)}
                  placeholder="Code (CREW-B)"
                  className="w-28 py-1.5 text-xs"
                />
                <TextInput
                  required
                  value={newSecName}
                  onChange={(e) => setNewSecName(e.target.value)}
                  placeholder="Section / Crew Name"
                  className="flex-1 py-1.5 text-xs"
                />
                <SelectInput
                  required
                  value={newSecDeptId}
                  onChange={(e) => setNewSecDeptId(e.target.value)}
                  className="w-32 py-1.5 text-xs"
                >
                  <option value="">Dept*</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </SelectInput>
                <Button type="submit" variant="primary" size="sm" aria-label="Add section">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </form>
            )}
          </Panel>

          {/* Positions */}
          <Panel className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-mc-text">
              <Users className="h-4 w-4 text-mc-accent" aria-hidden="true" />
              <span>Structural Positions</span>
              <span className="font-mono text-xs text-mc-text-secondary tabular-nums">
                ({positions.length})
              </span>
            </h2>
            <div className="mb-4 space-y-2">
              {positions.map((pos) => (
                <div
                  key={pos.id}
                  className="flex items-center justify-between gap-2 rounded-ctrl border border-mc-border bg-mc-secondary/45 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-bold text-mc-accent">{pos.code}</span>{' '}
                    <span className="font-medium text-mc-text">{pos.title}</span>
                    <span className="ml-2 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                      G{pos.gradeLevel}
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
                <TextInput
                  required
                  value={newPosCode}
                  onChange={(e) => setNewPosCode(e.target.value)}
                  placeholder="Code (POS-WLD)"
                  className="w-28 py-1.5 text-xs"
                />
                <TextInput
                  required
                  value={newPosTitle}
                  onChange={(e) => setNewPosTitle(e.target.value)}
                  placeholder="Position Title"
                  className="flex-1 py-1.5 text-xs"
                />
                <TextInput
                  type="number"
                  min={1}
                  max={20}
                  value={newPosGrade}
                  onChange={(e) => setNewPosGrade(Number(e.target.value))}
                  className="w-16 py-1.5 text-xs tabular-nums"
                  title="Grade Level"
                />
                <SelectInput
                  value={newPosRole}
                  onChange={(e) => setNewPosRole(e.target.value as RoleCode)}
                  className="w-36 py-1.5 text-xs"
                >
                  {Object.values(RoleCode).map((rc) => (
                    <option key={rc} value={rc}>
                      {ROLE_META[rc].label}
                    </option>
                  ))}
                </SelectInput>
                <Button type="submit" variant="primary" size="sm" aria-label="Add position">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </form>
            )}
          </Panel>
        </div>
      )}

      {/* Selective Liquid Glass Employee Modal */}
      <GlassModal
        open={showEmpModal}
        onClose={() => setShowEmpModal(false)}
        title={
          editingEmp
            ? `Edit Employee — ${editingEmp.employeeCode}`
            : 'Register New Employee'
        }
        subtitle="Manage personnel identity, structural placement, shift cycle, and RBAC login"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveEmployee} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="emp-code">NIK / Employee Code*</FieldLabel>
              <TextInput
                id="emp-code"
                required
                disabled={Boolean(editingEmp)}
                value={empCode}
                onChange={(e) => setEmpCode(e.target.value)}
                placeholder="MC-0009"
                className="font-mono text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <FieldLabel htmlFor="emp-name">Full Name*</FieldLabel>
              <TextInput
                id="emp-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Employee full name"
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="emp-email">Email</FieldLabel>
              <TextInput
                id="emp-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@minecolabs.local"
                className="text-xs"
              />
            </div>
            <div>
              <FieldLabel htmlFor="emp-phone">Phone Number</FieldLabel>
              <TextInput
                id="emp-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+62 812-xxxx-xxxx"
                className="text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="emp-site">Site</FieldLabel>
              <SelectInput
                id="emp-site"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className="text-xs"
              >
                <option value="">— Select Site —</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="emp-dept">Department</FieldLabel>
              <SelectInput
                id="emp-dept"
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setSectionId('');
                }}
                className="text-xs"
              >
                <option value="">— Select Department —</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </SelectInput>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="emp-section">Section / Crew</FieldLabel>
              <SelectInput
                id="emp-section"
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                className="text-xs"
              >
                <option value="">— Select Section —</option>
                {filteredSectionsForModal.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="emp-position">Position</FieldLabel>
              <SelectInput
                id="emp-position"
                value={positionId}
                onChange={(e) => {
                  setPositionId(e.target.value);
                  const pos = positions.find((p) => p.id === e.target.value);
                  if (pos && !editingEmp) {
                    setRoleCode(pos.defaultRoleCode);
                  }
                }}
                className="text-xs"
              >
                <option value="">— Select Position —</option>
                {positions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} (G{p.gradeLevel})
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="emp-supervisor">Direct Supervisor</FieldLabel>
              <SelectInput
                id="emp-supervisor"
                value={supervisorId}
                onChange={(e) => setSupervisorId(e.target.value)}
                className="text-xs"
              >
                <option value="">— Top Level —</option>
                {employees
                  .filter((e) => e.id !== editingEmp?.id)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.employeeCode} — {e.fullName}
                    </option>
                  ))}
              </SelectInput>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel htmlFor="emp-type">Type</FieldLabel>
              <SelectInput
                id="emp-type"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className="text-xs"
              >
                {Object.values(EmploymentType).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="emp-status">Status</FieldLabel>
              <SelectInput
                id="emp-status"
                value={employmentStatus}
                onChange={(e) => setEmploymentStatus(e.target.value as EmploymentStatus)}
                className="text-xs"
              >
                {Object.values(EmploymentStatus).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="emp-pattern">Shift Cycle</FieldLabel>
              <SelectInput
                id="emp-pattern"
                value={workPatternLabel}
                onChange={(e) => setWorkPatternLabel(e.target.value)}
                className="text-xs"
              >
                <option value="5:2">5:2 (5 Work : 2 Off)</option>
                <option value="6:1">6:1 (6 Work : 1 Off)</option>
                <option value="4:2">4:2 (4 Work : 2 Off)</option>
                <option value="ROSTER-6:2">Roster Leave 6:2</option>
                <option value="ROSTER-4:1">Roster Leave 4:1</option>
              </SelectInput>
            </div>
            <div>
              <FieldLabel htmlFor="emp-shift">Default Shift</FieldLabel>
              <SelectInput
                id="emp-shift"
                value={defaultShiftLabel}
                onChange={(e) => setDefaultShiftLabel(e.target.value)}
                className="text-xs"
              >
                <option value="SHIFT_PAGI">SHIFT_PAGI</option>
                <option value="SHIFT_SIANG">SHIFT_SIANG</option>
                <option value="SHIFT_MALAM">SHIFT_MALAM</option>
                <option value="NON_SHIFT">NON_SHIFT</option>
              </SelectInput>
            </div>
          </div>

          <label className="flex items-center gap-2 font-medium text-mc-text">
            <input
              type="checkbox"
              checked={isOnCallEligible}
              onChange={(e) => setIsOnCallEligible(e.target.checked)}
              className="h-4 w-4 rounded border-mc-border-strong accent-[var(--mc-accent)]"
            />
            Eligible for On-Call / Standby rotation
          </label>

          {!editingEmp && (
            <div className="rounded-card border border-mc-border bg-mc-secondary/50 p-3.5">
              <label className="flex items-center gap-2 font-semibold text-mc-text">
                <input
                  type="checkbox"
                  checked={createLoginAccount}
                  onChange={(e) => setCreateLoginAccount(e.target.checked)}
                  className="h-4 w-4 rounded border-mc-border-strong accent-[var(--mc-accent)]"
                />
                Provision linked application login account (RBAC 6+1)
              </label>

              {createLoginAccount && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="emp-role">RBAC Role</FieldLabel>
                    <SelectInput
                      id="emp-role"
                      value={roleCode}
                      onChange={(e) => setRoleCode(e.target.value as RoleCode)}
                      className="text-xs"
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
                  </div>
                  <div>
                    <FieldLabel htmlFor="emp-pwd">Initial Password</FieldLabel>
                    <TextInput
                      id="emp-pwd"
                      type="password"
                      required={createLoginAccount}
                      minLength={8}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-mc-border pt-4">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowEmpModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Employee'}
            </Button>
          </div>
        </form>
      </GlassModal>
      <BatchImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        target={BatchImportTarget.EMPLOYEES}
        onImported={loadAll}
      />
    </AppShell>
  );
}
