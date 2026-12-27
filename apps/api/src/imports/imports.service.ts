import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  AuditAction,
  EmploymentStatus,
  EmploymentType,
  EquipmentStatus,
  RoleCode,
  WorkType,
} from '@prisma/client';
import {
  BATCH_IMPORT_SPECS,
  BatchImportMode,
  BatchImportResultDto,
  BatchImportRowResultDto,
  BatchImportTarget,
  escapeCsvCell,
  normalizeImportHeaderKey,
  parseFlexibleImportDate,
  PERMISSIONS,
  SOCKET_EVENTS,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ExecuteBatchImportDto } from './dto/imports.dto';

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '-');
}

function parseBoolFlag(raw: string | undefined, fallback = false): boolean {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return fallback;
  return s === 'true' || s === '1' || s === 'yes' || s === 'ya' || s === 'y';
}

function parseOptionalNumber(raw: string | undefined): number | null {
  const s = (raw || '').trim().replace(/,/g, '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : Number.NaN;
}

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private hasPermission(actor: AuthenticatedUser, perm: string): boolean {
    if (actor.role === RoleCode.SUPER_ADMIN) return true;
    return (actor.permissions ?? []).includes(perm);
  }

  private assertTargetPermission(actor: AuthenticatedUser, target: BatchImportTarget) {
    const requiredPerm =
      target === BatchImportTarget.EMPLOYEES
        ? PERMISSIONS.EMPLOYEE_WRITE
        : target === BatchImportTarget.TRAINING_RECORDS
          ? PERMISSIONS.WORKFORCE_WRITE
          : PERMISSIONS.MASTER_WRITE;

    if (!this.hasPermission(actor, requiredPerm)) {
      throw new ForbiddenException(
        `Missing required permission (${requiredPerm}) for batch import ${target}`,
      );
    }
  }

  /**
   * Maps raw CSV row headers (including Indonesian/English aliases) into canonical column keys.
   */
  private extractCanonicalRow(
    target: BatchImportTarget,
    rawValues: Record<string, string>,
  ): Record<string, string> {
    const spec = BATCH_IMPORT_SPECS[target];
    const aliasToKey = new Map<string, string>();
    for (const col of spec.columns) {
      aliasToKey.set(normalizeImportHeaderKey(col.key), col.key);
      aliasToKey.set(normalizeImportHeaderKey(col.label), col.key);
      for (const alias of col.aliases ?? []) {
        aliasToKey.set(normalizeImportHeaderKey(alias), col.key);
      }
    }

    const mapped: Record<string, string> = {};
    for (const [rawKey, val] of Object.entries(rawValues || {})) {
      const canonical = aliasToKey.get(normalizeImportHeaderKey(rawKey));
      if (canonical && mapped[canonical] === undefined) {
        mapped[canonical] = String(val ?? '').trim();
      }
    }
    return mapped;
  }

  buildTemplateCsv(target: BatchImportTarget): { filename: string; content: string } {
    const spec = BATCH_IMPORT_SPECS[target];
    if (!spec) throw new BadRequestException(`Unknown import target: ${target}`);
    const headers = spec.columns.map((c) => c.key);
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...spec.sampleRows.map((row) =>
        headers.map((h) => escapeCsvCell(row[h] ?? '')).join(','),
      ),
    ];
    // UTF-8 BOM so Microsoft Excel opens Indonesian characters & columns cleanly
    return {
      filename: spec.filename,
      content: `\uFEFF${lines.join('\r\n')}\r\n`,
    };
  }

  async execute(
    dto: ExecuteBatchImportDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    this.assertTargetPermission(actor, dto.target);
    const mode: BatchImportMode = dto.mode ?? 'UPSERT';
    const dryRun = dto.dryRun !== false;
    const skipInvalidRows = Boolean(dto.skipInvalidRows);

    switch (dto.target) {
      case BatchImportTarget.EMPLOYEES:
        return this.processEmployees(dto, mode, dryRun, skipInvalidRows, actor, ipAddress);
      case BatchImportTarget.VEHICLES:
        return this.processVehicles(dto, mode, dryRun, skipInvalidRows, actor, ipAddress);
      case BatchImportTarget.EQUIPMENT:
        return this.processEquipment(dto, mode, dryRun, skipInvalidRows, actor, ipAddress);
      case BatchImportTarget.MATERIALS:
        return this.processMaterials(dto, mode, dryRun, skipInvalidRows, actor, ipAddress);
      case BatchImportTarget.CATEGORIES:
        return this.processCategories(dto, mode, dryRun, skipInvalidRows, actor, ipAddress);
      case BatchImportTarget.TRAINING_RECORDS:
        return this.processTrainingRecords(dto, mode, dryRun, skipInvalidRows, actor, ipAddress);
      default:
        throw new BadRequestException(`Unsupported import target: ${dto.target}`);
    }
  }

  private summarize(
    target: BatchImportTarget,
    mode: BatchImportMode,
    dryRun: boolean,
    committed: boolean,
    rows: BatchImportRowResultDto[],
  ): BatchImportResultDto {
    let createCount = 0;
    let updateCount = 0;
    let skipCount = 0;
    let errorCount = 0;
    for (const r of rows) {
      if (r.action === 'CREATE') createCount++;
      else if (r.action === 'UPDATE') updateCount++;
      else if (r.action === 'SKIP') skipCount++;
      else errorCount++;
    }
    return {
      target,
      mode,
      dryRun,
      committed,
      summary: {
        totalRows: rows.length,
        createCount,
        updateCount,
        skipCount,
        errorCount,
      },
      rows,
    };
  }

  private async recordImportAudit(
    result: BatchImportResultDto,
    actorId: string,
    ipAddress?: string,
  ) {
    await this.audit.record({
      action: AuditAction.BATCH_IMPORT_EXECUTED,
      entityType: result.target,
      entityId: `batch-${Date.now()}`,
      actorId,
      metadata: {
        target: result.target,
        mode: result.mode,
        ...result.summary,
      },
      ipAddress,
    });
  }

  // =========================================================================
  // 1. EMPLOYEES (2-Pass Atomic Upsert + Supervisor Hierarchy Link)
  // =========================================================================
  private async processEmployees(
    dto: ExecuteBatchImportDto,
    mode: BatchImportMode,
    dryRun: boolean,
    skipInvalidRows: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    const [existingEmps, sites, depts, sections, positions] = await Promise.all([
      this.prisma.employee.findMany({
        select: { id: true, employeeCode: true, email: true },
      }),
      this.prisma.site.findMany({ select: { id: true, code: true } }),
      this.prisma.department.findMany({ select: { id: true, code: true } }),
      this.prisma.section.findMany({ select: { id: true, code: true } }),
      this.prisma.position.findMany({ select: { id: true, code: true } }),
    ]);

    const empByCode = new Map(existingEmps.map((e) => [e.employeeCode.toUpperCase(), e]));
    const emailOwner = new Map(
      existingEmps
        .filter((e) => e.email)
        .map((e) => [e.email!.toLowerCase(), e.employeeCode.toUpperCase()]),
    );
    const siteByCode = new Map(sites.map((s) => [s.code.toUpperCase(), s.id]));
    const deptByCode = new Map(depts.map((d) => [d.code.toUpperCase(), d.id]));
    const secByCode = new Map(sections.map((s) => [s.code.toUpperCase(), s.id]));
    const posByCode = new Map(positions.map((p) => [p.code.toUpperCase(), p.id]));

    // Pre-collect all employeeCodes present in this CSV so supervisorCode can reference a boss in the same batch
    const batchCodes = new Set<string>();
    for (const r of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.EMPLOYEES, r.values);
      if (m.employeeCode) batchCodes.add(normalizeCode(m.employeeCode));
    }

    const seenCodes = new Set<string>();
    const seenEmails = new Set<string>();
    const results: BatchImportRowResultDto[] = [];
    const staged: Array<{
      action: 'CREATE' | 'UPDATE';
      employeeCode: string;
      supervisorCode: string | null;
      data: {
        fullName: string;
        nickname: string | null;
        email: string | null;
        phone: string | null;
        employmentType: EmploymentType;
        employmentStatus: EmploymentStatus;
        hireDate: Date | null;
        siteId: string | null;
        departmentId: string | null;
        sectionId: string | null;
        positionId: string | null;
        workPatternLabel: string | null;
        defaultShiftLabel: string | null;
        isOnCallEligible: boolean;
      };
    }> = [];

    for (const row of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.EMPLOYEES, row.values);
      const errors: string[] = [];
      const warnings: string[] = [];

      const rawCode = m.employeeCode || '';
      const code = rawCode ? normalizeCode(rawCode) : '';
      const fullName = (m.fullName || '').trim();

      if (!code || code.length < 2) errors.push('employeeCode (NIK) wajib diisi (min 2 karakter)');
      if (!fullName || fullName.length < 2) errors.push('fullName wajib diisi');

      if (code && seenCodes.has(code)) {
        errors.push(`Duplikat employeeCode "${code}" di dalam file CSV`);
      }
      if (code) seenCodes.add(code);

      const email = m.email ? m.email.trim().toLowerCase() : null;
      if (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push(`Format email tidak valid: "${email}"`);
        } else if (seenEmails.has(email)) {
          errors.push(`Duplikat email "${email}" di dalam file CSV`);
        } else {
          const ownerCode = emailOwner.get(email);
          if (ownerCode && ownerCode !== code) {
            errors.push(`Email "${email}" sudah dipakai oleh NIK ${ownerCode}`);
          }
          seenEmails.add(email);
        }
      }

      const rawType = (m.employmentType || 'PERMANENT').toUpperCase();
      if (!(Object.values(EmploymentType) as string[]).includes(rawType)) {
        errors.push(`employmentType tidak valid: "${rawType}"`);
      }

      const rawStatus = (m.employmentStatus || 'ACTIVE').toUpperCase();
      if (!(Object.values(EmploymentStatus) as string[]).includes(rawStatus)) {
        errors.push(`employmentStatus tidak valid: "${rawStatus}"`);
      }

      let hireDate: Date | null = null;
      if (m.hireDate) {
        const parsed = parseFlexibleImportDate(m.hireDate);
        if (!parsed) {
          errors.push(`Format hireDate tidak valid: "${m.hireDate}" (gunakan YYYY-MM-DD / DD/MM/YYYY)`);
        } else {
          hireDate = new Date(`${parsed}T00:00:00.000Z`);
        }
      }

      const siteId = m.siteCode ? siteByCode.get(normalizeCode(m.siteCode)) ?? null : null;
      if (m.siteCode && !siteId) warnings.push(`siteCode "${m.siteCode}" tidak ditemukan (dikosongkan)`);

      const departmentId = m.departmentCode
        ? deptByCode.get(normalizeCode(m.departmentCode)) ?? null
        : null;
      if (m.departmentCode && !departmentId) {
        warnings.push(`departmentCode "${m.departmentCode}" tidak ditemukan (dikosongkan)`);
      }

      const sectionId = m.sectionCode
        ? secByCode.get(normalizeCode(m.sectionCode)) ?? null
        : null;
      if (m.sectionCode && !sectionId) {
        warnings.push(`sectionCode "${m.sectionCode}" tidak ditemukan (dikosongkan)`);
      }

      const positionId = m.positionCode
        ? posByCode.get(normalizeCode(m.positionCode)) ?? null
        : null;
      if (m.positionCode && !positionId) {
        warnings.push(`positionCode "${m.positionCode}" tidak ditemukan (dikosongkan)`);
      }

      const supervisorCode = m.supervisorCode ? normalizeCode(m.supervisorCode) : null;
      if (supervisorCode) {
        if (supervisorCode === code) {
          errors.push('supervisorCode tidak boleh menunjuk ke NIK diri sendiri');
        } else if (!empByCode.has(supervisorCode) && !batchCodes.has(supervisorCode)) {
          warnings.push(`supervisorCode "${supervisorCode}" tidak ditemukan (atasan dikosongkan)`);
        }
      }

      const existing = code ? empByCode.get(code) : undefined;
      if (errors.length > 0) {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: code || '(kosong)',
          displayLabel: fullName || '—',
          action: 'ERROR',
          errors,
          warnings,
        });
        continue;
      }

      if (existing && mode === 'SKIP_EXISTING') {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: code,
          displayLabel: fullName,
          action: 'SKIP',
          errors: [],
          warnings,
        });
        continue;
      }

      const action: 'CREATE' | 'UPDATE' = existing ? 'UPDATE' : 'CREATE';
      staged.push({
        action,
        employeeCode: code,
        supervisorCode,
        data: {
          fullName,
          nickname: m.nickname || null,
          email,
          phone: m.phone || null,
          employmentType: rawType as EmploymentType,
          employmentStatus: rawStatus as EmploymentStatus,
          hireDate,
          siteId,
          departmentId,
          sectionId,
          positionId,
          workPatternLabel: m.workPatternLabel || '5:2',
          defaultShiftLabel: m.defaultShiftLabel || 'SHIFT_PAGI',
          isOnCallEligible: parseBoolFlag(m.isOnCallEligible, false),
        },
      });

      results.push({
        rowNumber: row.rowNumber,
        keyValue: code,
        displayLabel: fullName,
        action,
        errors: [],
        warnings,
      });
    }

    const preview = this.summarize(BatchImportTarget.EMPLOYEES, mode, dryRun, false, results);
    if (dryRun) return preview;

    if (preview.summary.errorCount > 0 && !skipInvalidRows) {
      throw new BadRequestException(
        `Terdapat ${preview.summary.errorCount} baris error. Perbaiki CSV atau aktifkan opsi "Lewati Baris Error".`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      const codeToId = new Map<string, string>(
        existingEmps.map((e) => [e.employeeCode.toUpperCase(), e.id]),
      );

      // Pass 1: Upsert all staged employees
      for (const item of staged) {
        if (item.action === 'CREATE') {
          const created = await tx.employee.create({
            data: {
              employeeCode: item.employeeCode,
              ...item.data,
            },
            select: { id: true },
          });
          codeToId.set(item.employeeCode, created.id);
        } else {
          const updated = await tx.employee.update({
            where: { employeeCode: item.employeeCode },
            data: item.data,
            select: { id: true },
          });
          codeToId.set(item.employeeCode, updated.id);
        }
      }

      // Pass 2: Link supervisor hierarchy safely
      for (const item of staged) {
        if (!item.supervisorCode) continue;
        const empId = codeToId.get(item.employeeCode);
        const supId = codeToId.get(item.supervisorCode);
        if (empId && supId && empId !== supId) {
          await tx.employee.update({
            where: { id: empId },
            data: { supervisorId: supId },
          });
        }
      }
    });

    const committed = this.summarize(BatchImportTarget.EMPLOYEES, mode, false, true, results);
    await this.recordImportAudit(committed, actor.id, ipAddress);
    return committed;
  }

  // =========================================================================
  // 2. VEHICLES (Sarana / Fleet)
  // =========================================================================
  private async processVehicles(
    dto: ExecuteBatchImportDto,
    mode: BatchImportMode,
    dryRun: boolean,
    skipInvalidRows: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    const [existingVehicles, sites, depts] = await Promise.all([
      this.prisma.vehicle.findMany({ select: { id: true, hullNumber: true } }),
      this.prisma.site.findMany({ select: { id: true, code: true } }),
      this.prisma.department.findMany({ select: { id: true, code: true } }),
    ]);

    const vehByHull = new Map(existingVehicles.map((v) => [v.hullNumber.toUpperCase(), v]));
    const siteByCode = new Map(sites.map((s) => [s.code.toUpperCase(), s.id]));
    const deptByCode = new Map(depts.map((d) => [d.code.toUpperCase(), d.id]));

    const seenHulls = new Set<string>();
    const results: BatchImportRowResultDto[] = [];
    const staged: Array<{
      action: 'CREATE' | 'UPDATE';
      hullNumber: string;
      data: {
        plateNumber: string | null;
        vehicleType: string;
        brand: string | null;
        model: string | null;
        year: number | null;
        odometerKm: number;
        hourMeter: number;
        stnkExpiresAt: Date | null;
        kirExpiresAt: Date | null;
        insuranceExpiresAt: Date | null;
        commissioningExpiresAt: Date | null;
        siteId: string | null;
        departmentId: string | null;
      };
    }> = [];

    for (const row of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.VEHICLES, row.values);
      const errors: string[] = [];
      const warnings: string[] = [];

      const hull = m.hullNumber ? normalizeCode(m.hullNumber) : '';
      if (!hull || hull.length < 2) errors.push('hullNumber (No. Lambung) wajib diisi');
      if (hull && seenHulls.has(hull)) errors.push(`Duplikat hullNumber "${hull}" di file CSV`);
      if (hull) seenHulls.add(hull);

      const yearNum = parseOptionalNumber(m.year);
      if (yearNum !== null && (Number.isNaN(yearNum) || yearNum < 1980 || yearNum > 2100)) {
        errors.push(`Tahun unit tidak valid: "${m.year}"`);
      }

      const odoNum = parseOptionalNumber(m.odometerKm);
      if (odoNum !== null && (Number.isNaN(odoNum) || odoNum < 0)) {
        errors.push(`Odometer KM tidak valid: "${m.odometerKm}"`);
      }

      const hmNum = parseOptionalNumber(m.hourMeter);
      if (hmNum !== null && (Number.isNaN(hmNum) || hmNum < 0)) {
        errors.push(`Hour Meter (HM) tidak valid: "${m.hourMeter}"`);
      }

      const parseDateField = (field: string, raw?: string): Date | null => {
        if (!raw) return null;
        const iso = parseFlexibleImportDate(raw);
        if (!iso) {
          errors.push(`Format tanggal ${field} tidak valid: "${raw}"`);
          return null;
        }
        return new Date(`${iso}T00:00:00.000Z`);
      };

      const stnkExpiresAt = parseDateField('stnkExpiresAt', m.stnkExpiresAt);
      const kirExpiresAt = parseDateField('kirExpiresAt', m.kirExpiresAt);
      const insuranceExpiresAt = parseDateField('insuranceExpiresAt', m.insuranceExpiresAt);
      const commissioningExpiresAt = parseDateField(
        'commissioningExpiresAt',
        m.commissioningExpiresAt,
      );

      const siteId = m.siteCode ? siteByCode.get(normalizeCode(m.siteCode)) ?? null : null;
      if (m.siteCode && !siteId) warnings.push(`siteCode "${m.siteCode}" tidak ditemukan`);
      const departmentId = m.departmentCode
        ? deptByCode.get(normalizeCode(m.departmentCode)) ?? null
        : null;
      if (m.departmentCode && !departmentId) {
        warnings.push(`departmentCode "${m.departmentCode}" tidak ditemukan`);
      }

      const label = [m.brand, m.model, m.plateNumber].filter(Boolean).join(' · ') || hull;
      const existing = hull ? vehByHull.get(hull) : undefined;

      if (errors.length > 0) {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: hull || '(kosong)',
          displayLabel: label,
          action: 'ERROR',
          errors,
          warnings,
        });
        continue;
      }

      if (existing && mode === 'SKIP_EXISTING') {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: hull,
          displayLabel: label,
          action: 'SKIP',
          errors: [],
          warnings,
        });
        continue;
      }

      const action: 'CREATE' | 'UPDATE' = existing ? 'UPDATE' : 'CREATE';
      staged.push({
        action,
        hullNumber: hull,
        data: {
          plateNumber: m.plateNumber ? m.plateNumber.trim().toUpperCase() : null,
          vehicleType: m.vehicleType ? normalizeCode(m.vehicleType).replace(/-/g, '_') : 'LIGHT_VEHICLE',
          brand: m.brand || null,
          model: m.model || null,
          year: yearNum !== null ? Math.round(yearNum) : null,
          odometerKm: odoNum !== null ? Math.round(odoNum) : 0,
          hourMeter: hmNum !== null ? hmNum : 0,
          stnkExpiresAt,
          kirExpiresAt,
          insuranceExpiresAt,
          commissioningExpiresAt,
          siteId,
          departmentId,
        },
      });

      results.push({
        rowNumber: row.rowNumber,
        keyValue: hull,
        displayLabel: label,
        action,
        errors: [],
        warnings,
      });
    }

    const preview = this.summarize(BatchImportTarget.VEHICLES, mode, dryRun, false, results);
    if (dryRun) return preview;

    if (preview.summary.errorCount > 0 && !skipInvalidRows) {
      throw new BadRequestException(
        `Terdapat ${preview.summary.errorCount} baris error. Perbaiki CSV atau aktifkan "Lewati Baris Error".`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of staged) {
        if (item.action === 'CREATE') {
          await tx.vehicle.create({
            data: { hullNumber: item.hullNumber, ...item.data },
          });
        } else {
          await tx.vehicle.update({
            where: { hullNumber: item.hullNumber },
            data: item.data,
          });
        }
      }
    });

    const committed = this.summarize(BatchImportTarget.VEHICLES, mode, false, true, results);
    await this.recordImportAudit(committed, actor.id, ipAddress);
    this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, { batchImported: true });
    return committed;
  }

  // =========================================================================
  // 3. EQUIPMENT (Unit Alat Berat / Aset Tambang)
  // =========================================================================
  private async processEquipment(
    dto: ExecuteBatchImportDto,
    mode: BatchImportMode,
    dryRun: boolean,
    skipInvalidRows: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    const [existingEq, sites, depts] = await Promise.all([
      this.prisma.equipment.findMany({
        select: { id: true, assetCode: true, serialNumber: true },
      }),
      this.prisma.site.findMany({ select: { id: true, code: true } }),
      this.prisma.department.findMany({ select: { id: true, code: true } }),
    ]);

    const eqByCode = new Map(existingEq.map((e) => [e.assetCode.toUpperCase(), e]));
    const serialOwner = new Map(
      existingEq
        .filter((e) => e.serialNumber)
        .map((e) => [e.serialNumber!.toUpperCase(), e.assetCode.toUpperCase()]),
    );
    const siteByCode = new Map(sites.map((s) => [s.code.toUpperCase(), s.id]));
    const deptByCode = new Map(depts.map((d) => [d.code.toUpperCase(), d.id]));

    const seenCodes = new Set<string>();
    const seenSerials = new Set<string>();
    const results: BatchImportRowResultDto[] = [];
    const staged: Array<{
      action: 'CREATE' | 'UPDATE';
      assetCode: string;
      data: {
        name: string;
        category: string;
        model: string | null;
        serialNumber: string | null;
        status: EquipmentStatus;
        siteId: string | null;
        departmentId: string | null;
      };
    }> = [];

    for (const row of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.EQUIPMENT, row.values);
      const errors: string[] = [];
      const warnings: string[] = [];

      const assetCode = m.assetCode ? normalizeCode(m.assetCode) : '';
      const name = (m.name || '').trim();
      const category = (m.category || '').trim().toUpperCase();

      if (!assetCode || assetCode.length < 2) errors.push('assetCode wajib diisi');
      if (!name || name.length < 2) errors.push('name wajib diisi');
      if (!category) errors.push('category wajib diisi');

      if (assetCode && seenCodes.has(assetCode)) {
        errors.push(`Duplikat assetCode "${assetCode}" di file CSV`);
      }
      if (assetCode) seenCodes.add(assetCode);

      const serialNumber = m.serialNumber ? m.serialNumber.trim() : null;
      if (serialNumber) {
        const upperSn = serialNumber.toUpperCase();
        if (seenSerials.has(upperSn)) {
          errors.push(`Duplikat serialNumber "${serialNumber}" di file CSV`);
        } else {
          const owner = serialOwner.get(upperSn);
          if (owner && owner !== assetCode) {
            errors.push(`serialNumber "${serialNumber}" sudah dipakai oleh aset ${owner}`);
          }
          seenSerials.add(upperSn);
        }
      }

      const rawStatus = (m.status || 'RUNNING').toUpperCase();
      if (!(Object.values(EquipmentStatus) as string[]).includes(rawStatus)) {
        errors.push(`Equipment status tidak valid: "${rawStatus}"`);
      }

      const siteId = m.siteCode ? siteByCode.get(normalizeCode(m.siteCode)) ?? null : null;
      if (m.siteCode && !siteId) warnings.push(`siteCode "${m.siteCode}" tidak ditemukan`);
      const departmentId = m.departmentCode
        ? deptByCode.get(normalizeCode(m.departmentCode)) ?? null
        : null;
      if (m.departmentCode && !departmentId) {
        warnings.push(`departmentCode "${m.departmentCode}" tidak ditemukan`);
      }

      const existing = assetCode ? eqByCode.get(assetCode) : undefined;
      if (errors.length > 0) {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: assetCode || '(kosong)',
          displayLabel: name || '—',
          action: 'ERROR',
          errors,
          warnings,
        });
        continue;
      }

      if (existing && mode === 'SKIP_EXISTING') {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: assetCode,
          displayLabel: name,
          action: 'SKIP',
          errors: [],
          warnings,
        });
        continue;
      }

      const action: 'CREATE' | 'UPDATE' = existing ? 'UPDATE' : 'CREATE';
      staged.push({
        action,
        assetCode,
        data: {
          name,
          category,
          model: m.model || null,
          serialNumber,
          status: rawStatus as EquipmentStatus,
          siteId,
          departmentId,
        },
      });

      results.push({
        rowNumber: row.rowNumber,
        keyValue: assetCode,
        displayLabel: name,
        action,
        errors: [],
        warnings,
      });
    }

    const preview = this.summarize(BatchImportTarget.EQUIPMENT, mode, dryRun, false, results);
    if (dryRun) return preview;

    if (preview.summary.errorCount > 0 && !skipInvalidRows) {
      throw new BadRequestException(
        `Terdapat ${preview.summary.errorCount} baris error. Perbaiki CSV atau aktifkan "Lewati Baris Error".`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of staged) {
        if (item.action === 'CREATE') {
          await tx.equipment.create({
            data: { assetCode: item.assetCode, ...item.data },
          });
        } else {
          await tx.equipment.update({
            where: { assetCode: item.assetCode },
            data: item.data,
          });
        }
      }
    });

    const committed = this.summarize(BatchImportTarget.EQUIPMENT, mode, false, true, results);
    await this.recordImportAudit(committed, actor.id, ipAddress);
    return committed;
  }

  // =========================================================================
  // 4. MATERIALS (Katalog Material & Sparepart)
  // =========================================================================
  private async processMaterials(
    dto: ExecuteBatchImportDto,
    mode: BatchImportMode,
    dryRun: boolean,
    skipInvalidRows: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    const existingMats = await this.prisma.materialCatalog.findMany({
      select: { id: true, partNumber: true },
    });
    const matByPart = new Map(existingMats.map((m) => [m.partNumber.toUpperCase(), m]));

    const seenParts = new Set<string>();
    const results: BatchImportRowResultDto[] = [];
    const staged: Array<{
      action: 'CREATE' | 'UPDATE';
      partNumber: string;
      data: {
        name: string;
        specification: string | null;
        unit: string;
        category: string | null;
      };
    }> = [];

    for (const row of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.MATERIALS, row.values);
      const errors: string[] = [];

      const partNumber = m.partNumber ? m.partNumber.trim().toUpperCase() : '';
      const name = (m.name || '').trim();

      if (!partNumber) errors.push('partNumber wajib diisi');
      if (!name || name.length < 2) errors.push('name wajib diisi');
      if (partNumber && seenParts.has(partNumber)) {
        errors.push(`Duplikat partNumber "${partNumber}" di file CSV`);
      }
      if (partNumber) seenParts.add(partNumber);

      const existing = partNumber ? matByPart.get(partNumber) : undefined;
      if (errors.length > 0) {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: partNumber || '(kosong)',
          displayLabel: name || '—',
          action: 'ERROR',
          errors,
          warnings: [],
        });
        continue;
      }

      if (existing && mode === 'SKIP_EXISTING') {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: partNumber,
          displayLabel: name,
          action: 'SKIP',
          errors: [],
          warnings: [],
        });
        continue;
      }

      const action: 'CREATE' | 'UPDATE' = existing ? 'UPDATE' : 'CREATE';
      staged.push({
        action,
        partNumber,
        data: {
          name,
          specification: m.specification || null,
          unit: m.unit || 'pcs',
          category: m.category ? m.category.toUpperCase() : null,
        },
      });
      results.push({
        rowNumber: row.rowNumber,
        keyValue: partNumber,
        displayLabel: name,
        action,
        errors: [],
        warnings: [],
      });
    }

    const preview = this.summarize(BatchImportTarget.MATERIALS, mode, dryRun, false, results);
    if (dryRun) return preview;

    if (preview.summary.errorCount > 0 && !skipInvalidRows) {
      throw new BadRequestException(
        `Terdapat ${preview.summary.errorCount} baris error. Perbaiki CSV atau aktifkan "Lewati Baris Error".`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of staged) {
        if (item.action === 'CREATE') {
          await tx.materialCatalog.create({
            data: { partNumber: item.partNumber, ...item.data },
          });
        } else {
          await tx.materialCatalog.update({
            where: { partNumber: item.partNumber },
            data: item.data,
          });
        }
      }
    });

    const committed = this.summarize(BatchImportTarget.MATERIALS, mode, false, true, results);
    await this.recordImportAudit(committed, actor.id, ipAddress);
    return committed;
  }

  // =========================================================================
  // 5. CATEGORIES (Kategori Work Order & SLA)
  // =========================================================================
  private async processCategories(
    dto: ExecuteBatchImportDto,
    mode: BatchImportMode,
    dryRun: boolean,
    skipInvalidRows: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    const existingCats = await this.prisma.ticketCategory.findMany({
      select: { id: true, code: true },
    });
    const catByCode = new Map(existingCats.map((c) => [c.code.toUpperCase(), c]));

    const seenCodes = new Set<string>();
    const results: BatchImportRowResultDto[] = [];
    const staged: Array<{
      action: 'CREATE' | 'UPDATE';
      code: string;
      data: { name: string; workType: WorkType; defaultSlaHours: number };
    }> = [];

    for (const row of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.CATEGORIES, row.values);
      const errors: string[] = [];

      const code = m.code ? normalizeCode(m.code) : '';
      const name = (m.name || '').trim();
      const rawWorkType = (m.workType || 'CORRECTIVE').toUpperCase();
      const slaNum = parseOptionalNumber(m.defaultSlaHours);

      if (!code || code.length < 2) errors.push('code wajib diisi');
      if (!name || name.length < 2) errors.push('name wajib diisi');
      if (!(Object.values(WorkType) as string[]).includes(rawWorkType)) {
        errors.push(`workType tidak valid: "${rawWorkType}"`);
      }
      if (slaNum !== null && (Number.isNaN(slaNum) || slaNum < 1 || slaNum > 720)) {
        errors.push(`defaultSlaHours harus 1–720 jam (diterima: "${m.defaultSlaHours}")`);
      }
      if (code && seenCodes.has(code)) errors.push(`Duplikat code "${code}" di file CSV`);
      if (code) seenCodes.add(code);

      const existing = code ? catByCode.get(code) : undefined;
      if (errors.length > 0) {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: code || '(kosong)',
          displayLabel: name || '—',
          action: 'ERROR',
          errors,
          warnings: [],
        });
        continue;
      }

      if (existing && mode === 'SKIP_EXISTING') {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: code,
          displayLabel: name,
          action: 'SKIP',
          errors: [],
          warnings: [],
        });
        continue;
      }

      const action: 'CREATE' | 'UPDATE' = existing ? 'UPDATE' : 'CREATE';
      staged.push({
        action,
        code,
        data: {
          name,
          workType: rawWorkType as WorkType,
          defaultSlaHours: slaNum !== null ? Math.round(slaNum) : 24,
        },
      });
      results.push({
        rowNumber: row.rowNumber,
        keyValue: code,
        displayLabel: name,
        action,
        errors: [],
        warnings: [],
      });
    }

    const preview = this.summarize(BatchImportTarget.CATEGORIES, mode, dryRun, false, results);
    if (dryRun) return preview;

    if (preview.summary.errorCount > 0 && !skipInvalidRows) {
      throw new BadRequestException(
        `Terdapat ${preview.summary.errorCount} baris error. Perbaiki CSV atau aktifkan "Lewati Baris Error".`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of staged) {
        if (item.action === 'CREATE') {
          await tx.ticketCategory.create({
            data: { code: item.code, ...item.data },
          });
        } else {
          await tx.ticketCategory.update({
            where: { code: item.code },
            data: item.data,
          });
        }
      }
    });

    const committed = this.summarize(BatchImportTarget.CATEGORIES, mode, false, true, results);
    await this.recordImportAudit(committed, actor.id, ipAddress);
    return committed;
  }

  // =========================================================================
  // 6. TRAINING RECORDS (Sertifikat HSE-KIMPER / SIMPER / OEM)
  // =========================================================================
  private async processTrainingRecords(
    dto: ExecuteBatchImportDto,
    mode: BatchImportMode,
    dryRun: boolean,
    skipInvalidRows: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<BatchImportResultDto> {
    const [employees, catalog, existingRecords] = await Promise.all([
      this.prisma.employee.findMany({
        select: { id: true, employeeCode: true, fullName: true },
      }),
      this.prisma.trainingCatalog.findMany({
        select: { id: true, code: true, name: true, validityMonths: true },
      }),
      this.prisma.employeeTrainingRecord.findMany({
        select: { id: true, employeeId: true, trainingId: true, completedAt: true },
      }),
    ]);

    const empByCode = new Map(employees.map((e) => [e.employeeCode.toUpperCase(), e]));
    const trByCode = new Map(catalog.map((t) => [t.code.toUpperCase(), t]));
    const existingByComposite = new Map(
      existingRecords.map((r) => [
        `${r.employeeId}:${r.trainingId}:${r.completedAt.toISOString().slice(0, 10)}`,
        r.id,
      ]),
    );

    const seenComposite = new Set<string>();
    const results: BatchImportRowResultDto[] = [];
    const staged: Array<{
      action: 'CREATE' | 'UPDATE';
      existingId?: string;
      data: {
        employeeId: string;
        trainingId: string;
        completedAt: Date;
        expiresAt: Date | null;
        certificateNo: string | null;
        provider: string | null;
        score: number | null;
        notes: string | null;
      };
    }> = [];

    for (const row of dto.rows) {
      const m = this.extractCanonicalRow(BatchImportTarget.TRAINING_RECORDS, row.values);
      const errors: string[] = [];

      const empCode = m.employeeCode ? normalizeCode(m.employeeCode) : '';
      const trCode = m.trainingCode ? normalizeCode(m.trainingCode) : '';
      const emp = empCode ? empByCode.get(empCode) : undefined;
      const tr = trCode ? trByCode.get(trCode) : undefined;

      if (!empCode) errors.push('employeeCode (NIK) wajib diisi');
      else if (!emp) errors.push(`NIK "${empCode}" tidak ditemukan di data karyawan`);

      if (!trCode) errors.push('trainingCode wajib diisi');
      else if (!tr) errors.push(`Kode training "${trCode}" tidak ditemukan di katalog training`);

      const completedIso = parseFlexibleImportDate(m.completedAt);
      if (!completedIso) {
        errors.push(`Tanggal completedAt tidak valid: "${m.completedAt || ''}"`);
      }

      let expiresAt: Date | null = null;
      if (m.expiresAt) {
        const expIso = parseFlexibleImportDate(m.expiresAt);
        if (!expIso) errors.push(`Tanggal expiresAt tidak valid: "${m.expiresAt}"`);
        else expiresAt = new Date(`${expIso}T00:00:00.000Z`);
      } else if (completedIso && tr && tr.validityMonths > 0) {
        const d = new Date(`${completedIso}T00:00:00.000Z`);
        d.setUTCMonth(d.getUTCMonth() + tr.validityMonths);
        expiresAt = d;
      }

      const scoreNum = parseOptionalNumber(m.score);
      if (scoreNum !== null && (Number.isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100)) {
        errors.push(`Nilai score harus 0–100 (diterima: "${m.score}")`);
      }

      const compositeKey =
        emp && tr && completedIso ? `${emp.id}:${tr.id}:${completedIso}` : '';
      if (compositeKey && seenComposite.has(compositeKey)) {
        errors.push('Duplikat kombinasi NIK + Training + Tanggal Lulus di dalam file CSV');
      }
      if (compositeKey) seenComposite.add(compositeKey);

      const label = emp && tr ? `${emp.fullName} · ${tr.code}` : `${empCode} · ${trCode}`;
      if (errors.length > 0 || !emp || !tr || !completedIso) {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: `${empCode}/${trCode}`,
          displayLabel: label,
          action: 'ERROR',
          errors,
          warnings: [],
        });
        continue;
      }

      const existingId = existingByComposite.get(compositeKey);
      if (existingId && mode === 'SKIP_EXISTING') {
        results.push({
          rowNumber: row.rowNumber,
          keyValue: `${empCode}/${trCode}`,
          displayLabel: label,
          action: 'SKIP',
          errors: [],
          warnings: [],
        });
        continue;
      }

      const action: 'CREATE' | 'UPDATE' = existingId ? 'UPDATE' : 'CREATE';
      staged.push({
        action,
        existingId,
        data: {
          employeeId: emp.id,
          trainingId: tr.id,
          completedAt: new Date(`${completedIso}T00:00:00.000Z`),
          expiresAt,
          certificateNo: m.certificateNo || null,
          provider: m.provider || null,
          score: scoreNum,
          notes: m.notes || null,
        },
      });
      results.push({
        rowNumber: row.rowNumber,
        keyValue: `${empCode}/${trCode}`,
        displayLabel: label,
        action,
        errors: [],
        warnings: [],
      });
    }

    const preview = this.summarize(
      BatchImportTarget.TRAINING_RECORDS,
      mode,
      dryRun,
      false,
      results,
    );
    if (dryRun) return preview;

    if (preview.summary.errorCount > 0 && !skipInvalidRows) {
      throw new BadRequestException(
        `Terdapat ${preview.summary.errorCount} baris error. Perbaiki CSV atau aktifkan "Lewati Baris Error".`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of staged) {
        if (item.action === 'CREATE') {
          await tx.employeeTrainingRecord.create({ data: item.data });
        } else if (item.existingId) {
          await tx.employeeTrainingRecord.update({
            where: { id: item.existingId },
            data: item.data,
          });
        }
      }
    });

    const committed = this.summarize(
      BatchImportTarget.TRAINING_RECORDS,
      mode,
      false,
      true,
      results,
    );
    await this.recordImportAudit(committed, actor.id, ipAddress);
    return committed;
  }
}
