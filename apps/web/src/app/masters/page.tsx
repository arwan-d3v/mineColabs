'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Cpu, Package, Plus, Tags, Upload } from 'lucide-react';
import {
  BatchImportTarget,
  DepartmentDto,
  EquipmentDto,
  EquipmentStatus,
  MaterialCatalogDto,
  PERMISSIONS,
  SiteDto,
  TicketCategoryDto,
  WorkType,
} from '@minecolabs/shared';
import { BatchImportModal } from '@/components/imports/BatchImportModal';
import { AppShell } from '@/components/navigation/AppShell';
import {
  EquipmentStatusBadge,
  WorkTypeBadge,
} from '@/components/operational/StatusBadges';
import { Button } from '@/components/ui/Button';
import { SelectInput, TextInput } from '@/components/ui/FormControls';
import { ClayCard, Panel } from '@/components/ui/Surface';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useDevice } from '@/lib/device-context';

type MasterTab = 'equipment' | 'categories' | 'materials';

export default function OperationalMastersPage() {
  const { user, isLoading, hasPermission } = useAuth();
  const { isMobileLayout } = useDevice();
  const router = useRouter();

  const canRead = hasPermission(PERMISSIONS.MASTER_READ);
  const canWrite = hasPermission(PERMISSIONS.MASTER_WRITE);

  const [tab, setTab] = useState<MasterTab>('equipment');
  const [showImportModal, setShowImportModal] = useState(false);
  const [equipment, setEquipment] = useState<EquipmentDto[]>([]);
  const [categories, setCategories] = useState<TicketCategoryDto[]>([]);
  const [materials, setMaterials] = useState<MaterialCatalogDto[]>([]);
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Equipment form
  const [eqCode, setEqCode] = useState('');
  const [eqName, setEqName] = useState('');
  const [eqCategory, setEqCategory] = useState('EXCAVATOR');
  const [eqModel, setEqModel] = useState('');
  const [eqSiteId, setEqSiteId] = useState('');
  const [eqDeptId, setEqDeptId] = useState('');

  // Category form
  const [catCode, setCatCode] = useState('');
  const [catName, setCatName] = useState('');
  const [catWorkType, setCatWorkType] = useState<WorkType>(WorkType.CORRECTIVE);
  const [catSlaHours, setCatSlaHours] = useState(12);

  // Material form
  const [matPart, setMatPart] = useState('');
  const [matName, setMatName] = useState('');
  const [matSpec, setMatSpec] = useState('');
  const [matUnit, setMatUnit] = useState('pcs');
  const [matCat, setMatCat] = useState('');

  useEffect(() => {
    if (!isLoading) {
      if (!user) router.replace('/login');
      else if (!canRead) router.replace('/');
    }
  }, [isLoading, user, canRead, router]);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [eq, cat, mat, s, d] = await Promise.all([
        apiFetch<EquipmentDto[]>('/masters/equipment?includeInactive=true'),
        apiFetch<TicketCategoryDto[]>('/masters/categories?includeInactive=true'),
        apiFetch<MaterialCatalogDto[]>('/masters/materials?includeInactive=true'),
        apiFetch<SiteDto[]>('/org/sites').catch(() => [] as SiteDto[]),
        apiFetch<DepartmentDto[]>('/org/departments').catch(() => [] as DepartmentDto[]),
      ]);
      setEquipment(eq);
      setCategories(cat);
      setMaterials(mat);
      setSites(s);
      setDepartments(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load master data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && canRead) loadAll();
  }, [user, canRead, loadAll]);

  const handleAddEquipment = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/masters/equipment', {
        method: 'POST',
        body: JSON.stringify({
          assetCode: eqCode,
          name: eqName,
          category: eqCategory,
          model: eqModel || undefined,
          siteId: eqSiteId || undefined,
          departmentId: eqDeptId || undefined,
        }),
      });
      setEqCode('');
      setEqName('');
      setEqModel('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create equipment');
    }
  };

  const handleEquipmentStatus = async (id: string, status: EquipmentStatus) => {
    setError(null);
    try {
      await apiFetch(`/masters/equipment/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update equipment status');
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/masters/categories', {
        method: 'POST',
        body: JSON.stringify({
          code: catCode,
          name: catName,
          workType: catWorkType,
          defaultSlaHours: Number(catSlaHours),
        }),
      });
      setCatCode('');
      setCatName('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  const handleAddMaterial = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/masters/materials', {
        method: 'POST',
        body: JSON.stringify({
          partNumber: matPart,
          name: matName,
          specification: matSpec || undefined,
          unit: matUnit || 'pcs',
          category: matCat || undefined,
        }),
      });
      setMatPart('');
      setMatName('');
      setMatSpec('');
      setMatCat('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add material');
    }
  };

  if (isLoading || !user || !canRead) return null;

  return (
    <AppShell breadcrumb="Operational Masters">
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-mc-text">
            Operational Master Data
          </h1>
          <p className="mt-1 text-sm text-mc-text-secondary">
            Unique asset registry (Equipment/Units), failure categories &amp; SLA targets, and sparepart material catalog
          </p>
        </div>
        {canWrite && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowImportModal(true)}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Batch Import CSV</span>
          </Button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Master data registries"
        className="mb-5 flex flex-wrap gap-2 border-b border-mc-border pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'equipment'}
          onClick={() => setTab('equipment')}
          className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold ${
            tab === 'equipment'
              ? 'tactile-btn-primary'
              : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
          }`}
        >
          <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Equipment / Units ({equipment.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'categories'}
          onClick={() => setTab('categories')}
          className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold ${
            tab === 'categories'
              ? 'tactile-btn-primary'
              : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
          }`}
        >
          <Tags className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Failure Categories ({categories.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'materials'}
          onClick={() => setTab('materials')}
          className={`inline-flex items-center gap-1.5 rounded-ctrl px-3.5 py-2 text-xs font-semibold ${
            tab === 'materials'
              ? 'tactile-btn-primary'
              : 'tactile-btn-secondary text-mc-text-secondary hover:text-mc-text'
          }`}
        >
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Material Catalog ({materials.length})</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-ctrl border border-status-critical-border bg-status-critical-bg px-4 py-3 text-xs font-medium text-status-critical"
        >
          {error}
        </div>
      )}

      {/* TAB 1: Equipment Registry */}
      {tab === 'equipment' && (
        <div className="space-y-4">
          {canWrite && (
            <Panel className="p-4">
              <form onSubmit={handleAddEquipment} className="grid gap-2.5 sm:grid-cols-6">
                <TextInput
                  required
                  value={eqCode}
                  onChange={(e) => setEqCode(e.target.value)}
                  placeholder="Asset Code (EX-202)"
                  className="font-mono text-xs"
                />
                <TextInput
                  required
                  value={eqName}
                  onChange={(e) => setEqName(e.target.value)}
                  placeholder="Equipment Name"
                  className="sm:col-span-2 text-xs"
                />
                <TextInput
                  required
                  value={eqCategory}
                  onChange={(e) => setEqCategory(e.target.value)}
                  placeholder="Category (PUMP/CONVEYOR)"
                  className="text-xs"
                />
                <TextInput
                  value={eqModel}
                  onChange={(e) => setEqModel(e.target.value)}
                  placeholder="Model (optional)"
                  className="text-xs"
                />
                <div className="flex gap-2">
                  <SelectInput
                    value={eqSiteId}
                    onChange={(e) => setEqSiteId(e.target.value)}
                    className="text-xs"
                    aria-label="Equipment site"
                  >
                    <option value="">Site...</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code}
                      </option>
                    ))}
                  </SelectInput>
                  <Button type="submit" variant="primary" size="sm" aria-label="Add equipment">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          <Panel className="overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-mc-text-secondary">Loading...</div>
            ) : isMobileLayout ? (
              <div className="space-y-3 p-3.5">
                {equipment.map((eq) => (
                  <ClayCard key={eq.id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-mc-accent tabular-nums">
                          {eq.assetCode} · {eq.category}
                        </div>
                        <div className="mt-0.5 text-sm font-bold text-mc-text">{eq.name}</div>
                        <div className="font-mono text-[11px] text-mc-text-secondary">
                          {eq.model || '—'}
                          {eq.serialNumber ? ` · SN ${eq.serialNumber}` : ''}
                        </div>
                      </div>
                      <span className="shrink-0 rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-bold text-mc-text tabular-nums">
                        {eq._count?.tickets ?? 0} WO
                      </span>
                    </div>
                    <div className="text-[11px] text-mc-text-secondary">
                      {eq.site?.name ?? '—'}
                      {eq.department ? ` · ${eq.department.code}` : ''}
                    </div>
                    <div className="border-t border-mc-border pt-2">
                      {canWrite ? (
                        <SelectInput
                          value={eq.status}
                          onChange={(e) =>
                            handleEquipmentStatus(eq.id, e.target.value as EquipmentStatus)
                          }
                          className="min-h-[42px] w-full text-xs"
                          aria-label={`Status for ${eq.assetCode}`}
                        >
                          {Object.values(EquipmentStatus).map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </SelectInput>
                      ) : (
                        <EquipmentStatusBadge status={eq.status} />
                      )}
                    </div>
                  </ClayCard>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Asset Code</th>
                      <th className="px-4 py-3 font-semibold">Equipment Name &amp; Model</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Location</th>
                      <th className="px-4 py-3 font-semibold">Work Orders</th>
                      <th className="px-4 py-3 font-semibold">Operational Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {equipment.map((eq) => (
                      <tr key={eq.id} className="hover:bg-mc-secondary/35">
                        <td className="px-4 py-3 font-mono font-bold text-mc-accent tabular-nums">
                          {eq.assetCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-mc-text">{eq.name}</div>
                          <div className="font-mono text-[11px] text-mc-text-secondary">
                            {eq.model || '—'}
                            {eq.serialNumber ? ` · SN ${eq.serialNumber}` : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-mc-text-secondary">
                          {eq.category}
                        </td>
                        <td className="px-4 py-3 text-mc-text-secondary">
                          {eq.site?.name ?? '—'}
                          {eq.department ? ` · ${eq.department.code}` : ''}
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-mc-text tabular-nums">
                          {eq._count?.tickets ?? 0}
                        </td>
                        <td className="px-4 py-3">
                          {canWrite ? (
                            <SelectInput
                              value={eq.status}
                              onChange={(e) =>
                                handleEquipmentStatus(eq.id, e.target.value as EquipmentStatus)
                              }
                              className="w-40 py-1 text-xs"
                              aria-label={`Status for ${eq.assetCode}`}
                            >
                              {Object.values(EquipmentStatus).map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </SelectInput>
                          ) : (
                            <EquipmentStatusBadge status={eq.status} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 2: Failure Categories */}
      {tab === 'categories' && (
        <div className="space-y-4">
          {canWrite && (
            <Panel className="p-4">
              <form onSubmit={handleAddCategory} className="grid gap-2.5 sm:grid-cols-5">
                <TextInput
                  required
                  value={catCode}
                  onChange={(e) => setCatCode(e.target.value)}
                  placeholder="Code (PNEU-LEAK)"
                  className="font-mono text-xs"
                />
                <TextInput
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category / Failure Mode Name"
                  className="sm:col-span-2 text-xs"
                />
                <SelectInput
                  value={catWorkType}
                  onChange={(e) => setCatWorkType(e.target.value as WorkType)}
                  className="text-xs"
                >
                  {Object.values(WorkType).map((wt) => (
                    <option key={wt} value={wt}>
                      {wt}
                    </option>
                  ))}
                </SelectInput>
                <div className="flex gap-2">
                  <TextInput
                    type="number"
                    min={1}
                    max={720}
                    value={catSlaHours}
                    onChange={(e) => setCatSlaHours(Number(e.target.value))}
                    className="text-xs tabular-nums"
                    title="Default SLA Hours"
                  />
                  <Button type="submit" variant="primary" size="sm" aria-label="Add category">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          <Panel className="overflow-hidden">
            {isMobileLayout ? (
              <div className="space-y-3 p-3.5">
                {categories.map((c) => (
                  <ClayCard key={c.id} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-mc-accent">{c.code}</div>
                        <div className="mt-0.5 text-sm font-bold text-mc-text">{c.name}</div>
                      </div>
                      <WorkTypeBadge workType={c.workType} />
                    </div>
                    <div className="flex items-center justify-between border-t border-mc-border pt-2 font-mono text-[11px] text-mc-text-secondary tabular-nums">
                      <span>SLA: {c.defaultSlaHours} hrs</span>
                      <span>{c._count?.tickets ?? 0} tickets</span>
                    </div>
                  </ClayCard>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Category / Failure Mode</th>
                      <th className="px-4 py-3 font-semibold">Work Type</th>
                      <th className="px-4 py-3 font-semibold">Default SLA</th>
                      <th className="px-4 py-3 font-semibold">Tickets</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {categories.map((c) => (
                      <tr key={c.id} className="hover:bg-mc-secondary/35">
                        <td className="px-4 py-3 font-mono font-bold text-mc-accent">{c.code}</td>
                        <td className="px-4 py-3 font-semibold text-mc-text">{c.name}</td>
                        <td className="px-4 py-3">
                          <WorkTypeBadge workType={c.workType} />
                        </td>
                        <td className="px-4 py-3 font-mono text-mc-text tabular-nums">
                          {c.defaultSlaHours} hrs
                        </td>
                        <td className="px-4 py-3 font-mono text-mc-text-secondary tabular-nums">
                          {c._count?.tickets ?? 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* TAB 3: Material Catalog */}
      {tab === 'materials' && (
        <div className="space-y-4">
          {canWrite && (
            <Panel className="p-4">
              <form onSubmit={handleAddMaterial} className="grid gap-2.5 sm:grid-cols-6">
                <TextInput
                  required
                  value={matPart}
                  onChange={(e) => setMatPart(e.target.value)}
                  placeholder="Part No (FLT-01)"
                  className="font-mono text-xs"
                />
                <TextInput
                  required
                  value={matName}
                  onChange={(e) => setMatName(e.target.value)}
                  placeholder="Material / Sparepart Name"
                  className="sm:col-span-2 text-xs"
                />
                <TextInput
                  value={matSpec}
                  onChange={(e) => setMatSpec(e.target.value)}
                  placeholder="Specification"
                  className="text-xs"
                />
                <TextInput
                  value={matUnit}
                  onChange={(e) => setMatUnit(e.target.value)}
                  placeholder="Unit (pcs/set/liter)"
                  className="text-xs"
                />
                <div className="flex gap-2">
                  <TextInput
                    value={matCat}
                    onChange={(e) => setMatCat(e.target.value)}
                    placeholder="Group"
                    className="text-xs"
                  />
                  <Button type="submit" variant="primary" size="sm" aria-label="Add material">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          <Panel className="overflow-hidden">
            {isMobileLayout ? (
              <div className="space-y-3 p-3.5">
                {materials.map((m) => (
                  <ClayCard key={m.id} className="space-y-1.5 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-mc-accent">{m.partNumber}</div>
                        <div className="mt-0.5 text-sm font-bold text-mc-text">{m.name}</div>
                      </div>
                      <span className="shrink-0 rounded-ctrl border border-mc-border bg-mc-secondary px-2 py-0.5 font-mono text-[10px] font-bold text-mc-text">
                        {m.unit}
                      </span>
                    </div>
                    <div className="text-[11px] text-mc-text-secondary">
                      {m.specification || '—'}
                      {m.category ? ` · ${m.category}` : ''}
                    </div>
                  </ClayCard>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-mc-border bg-mc-secondary/70 uppercase tracking-wider text-mc-text-secondary">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Part Number</th>
                      <th className="px-4 py-3 font-semibold">Material Name</th>
                      <th className="px-4 py-3 font-semibold">Specification</th>
                      <th className="px-4 py-3 font-semibold">Unit</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-mc-border">
                    {materials.map((m) => (
                      <tr key={m.id} className="hover:bg-mc-secondary/35">
                        <td className="px-4 py-3 font-mono font-bold text-mc-accent">
                          {m.partNumber}
                        </td>
                        <td className="px-4 py-3 font-semibold text-mc-text">{m.name}</td>
                        <td className="px-4 py-3 text-mc-text-secondary">
                          {m.specification || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono text-mc-text">{m.unit}</td>
                        <td className="px-4 py-3 text-mc-text-secondary">
                          {m.category || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      )}
      <BatchImportModal
        open={showImportModal}
        onClose={() => setShowImportModal(false)}
        target={
          tab === 'materials'
            ? BatchImportTarget.MATERIALS
            : tab === 'categories'
              ? BatchImportTarget.CATEGORIES
              : BatchImportTarget.EQUIPMENT
        }
        allowTargetSwitch={[
          BatchImportTarget.EQUIPMENT,
          BatchImportTarget.MATERIALS,
          BatchImportTarget.CATEGORIES,
        ]}
        onImported={loadAll}
      />
    </AppShell>
  );
}
