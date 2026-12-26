import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AttendanceStatus,
  AuditAction,
  CompensationRequestStatus,
  EmploymentStatus,
  LeaveType,
  Prisma,
} from '@prisma/client';
import {
  calculatePayrollTotals,
  CompensationChangeRequestDto,
  CompensationChangeRequestStatus,
  CompensationLineItemDto,
  CompensationProfileDto,
  CompensationSelfUpdateResultDto,
  computeDailyOvertimeBreakdown,
  HrPayrollSummaryDto,
  HrPayrollSummaryRowDto,
  PayrollAttendanceSummaryDto,
  PayrollDailyKind,
  PayrollDailyRowDto,
  PayrollDailySource,
  PayrollDataMode,
  PayrollSnapshotMetaDto,
  PayrollStatementDto,
  PtkpStatus,
  RosterCalendarResponseDto,
  RosterPositionGroup,
  RosterRowDto,
  ScheduleCategory,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  formatSiteHhMm,
  getSiteDateParts,
  toSiteDateKey,
} from '../common/utils/timezone.util';
import { PrismaService } from '../prisma/prisma.service';
import { WorkforceService } from '../workforce/workforce.service';
import { FreezePayrollRunDto, UpsertCompensationProfileDto } from './dto/payroll.dto';

@Injectable()
export class PayrollService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workforce: WorkforceService,
    private readonly audit: AuditService,
  ) {}

  private parseLineItems(raw: Prisma.JsonValue | null | undefined): CompensationLineItemDto[] {
    if (!Array.isArray(raw)) return [];
    const out: CompensationLineItemDto[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const label = typeof obj.label === 'string' ? obj.label.trim() : '';
      const amount = Number(obj.amount);
      if (label && Number.isFinite(amount) && amount >= 0) {
        out.push({ label, amount });
      }
    }
    return out;
  }

  private toNum(val: Prisma.Decimal | number | string | null | undefined): number {
    if (val === null || val === undefined) return 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  private mapProfile(
    row: Prisma.EmployeeCompensationProfileGetPayload<Record<string, never>>,
  ): CompensationProfileDto {
    return {
      id: row.id,
      employeeId: row.employeeId,
      gradeLabel: row.gradeLabel,
      contractType: row.contractType,
      pohLocation: row.pohLocation,
      workLocation: row.workLocation,
      ptkpStatus: row.ptkpStatus as PtkpStatus,
      isCampProvided: row.isCampProvided,
      basicSalary: this.toNum(row.basicSalary),
      accomFixedRate: this.toNum(row.accomFixedRate),
      accomFixedDays: row.accomFixedDays,
      accomDailyRate: this.toNum(row.accomDailyRate),
      accomZeroAlpaRate: this.toNum(row.accomZeroAlpaRate),
      fieldDailyRate: this.toNum(row.fieldDailyRate),
      fieldNoAbsenceRate: this.toNum(row.fieldNoAbsenceRate),
      nightShiftRate: this.toNum(row.nightShiftRate),
      includeFixedInOtBase: row.includeFixedInOtBase,
      includeFixedInBpjsBase: row.includeFixedInBpjsBase,
      workPatternDays: row.workPatternDays,
      defaultShiftHours: row.defaultShiftHours,
      jkkRatePct: row.jkkRatePct,
      jkmRatePct: row.jkmRatePct,
      bpjsKesEmpPct: row.bpjsKesEmpPct,
      bpjsKesCompPct: row.bpjsKesCompPct,
      bpjsKesCap: this.toNum(row.bpjsKesCap),
      jhtEmpPct: row.jhtEmpPct,
      jpEmpPct: row.jpEmpPct,
      jpCap: this.toNum(row.jpCap),
      naturaTaxEstimate: this.toNum(row.naturaTaxEstimate),
      bankName: row.bankName,
      bankAccountNo: row.bankAccountNo,
      customAllowances: this.parseLineItems(row.customAllowances),
      customDeductions: this.parseLineItems(row.customDeductions),
      isHrVerified: row.isHrVerified,
      verifiedById: row.verifiedById,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      notes: row.notes,
    };
  }

  private async getOrCreateProfile(
    employeeId: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<CompensationProfileDto> {
    const existing = await db.employeeCompensationProfile.findUnique({
      where: { employeeId },
    });
    if (existing) return this.mapProfile(existing);

    const emp = await db.employee.findUnique({
      where: { id: employeeId },
      include: { position: { select: { title: true } } },
    });
    if (!emp) throw new NotFoundException('Employee profile not found');

    const titleUpper = (emp.position?.title || '').toUpperCase();
    const isStaff =
      titleUpper.includes('SUPERVISOR') ||
      titleUpper.includes('FOREMAN') ||
      titleUpper.includes('ADMIN') ||
      titleUpper.includes('DIRECTOR');

    const created = await db.employeeCompensationProfile.create({
      data: {
        employeeId,
        gradeLabel: isStaff ? 'Staff / S2A' : 'Non Staff / S1A',
        contractType:
          emp.employmentType === 'PERMANENT'
            ? 'PKWTT - Permanent'
            : 'PKWT - Kontrak 6 Bulan',
        basicSalary: isStaff ? 7500000 : 4269700,
      },
    });
    return this.mapProfile(created);
  }

  private resolveDefaultCutoff16To15(): { from: string; to: string; name: string } {
    const parts = getSiteDateParts(new Date());
    const y = parts.year;
    const m = parts.month - 1;
    const start =
      parts.day >= 16
        ? new Date(Date.UTC(y, m, 16))
        : new Date(Date.UTC(y, m - 1, 16));
    const end =
      parts.day >= 16
        ? new Date(Date.UTC(y, m + 1, 15))
        : new Date(Date.UTC(y, m, 15));
    const from = start.toISOString().slice(0, 10);
    const to = end.toISOString().slice(0, 10);
    return {
      from,
      to,
      name: `Tutup Buku 16–15 (${from} s/d ${to})`,
    };
  }

  private formatHhMm(dt: Date | null): string {
    if (!dt) return '00:00';
    return formatSiteHhMm(dt);
  }

  private sanitizePositiveAmount(val: unknown): number {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return 0;
    return n;
  }

  private stripEmployerControlledFields(
    dto: UpsertCompensationProfileDto,
  ): UpsertCompensationProfileDto {
    const {
      jkkRatePct: _jkk,
      jkmRatePct: _jkm,
      bpjsKesEmpPct: _bpjsEmp,
      bpjsKesCompPct: _bpjsComp,
      bpjsKesCap: _bpjsCap,
      jhtEmpPct: _jht,
      jpEmpPct: _jp,
      jpCap: _jpCap,
      naturaTaxEstimate: _natura,
      verify: _verify,
      ...rest
    } = dto;
    return rest;
  }

  private sanitizeNullableString(val: string | null | undefined): string | null {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    return trimmed ? trimmed : null;
  }

  private extractProposedSnapshot(
    dto: UpsertCompensationProfileDto,
  ): Partial<CompensationProfileDto> {
    const snap: Partial<CompensationProfileDto> = {};
    if (dto.gradeLabel !== undefined) snap.gradeLabel = dto.gradeLabel.trim();
    if (dto.contractType !== undefined) snap.contractType = dto.contractType.trim();
    if (dto.pohLocation !== undefined) snap.pohLocation = dto.pohLocation.trim();
    if (dto.workLocation !== undefined) snap.workLocation = dto.workLocation.trim();
    if (dto.ptkpStatus !== undefined) snap.ptkpStatus = dto.ptkpStatus as PtkpStatus;
    if (dto.isCampProvided !== undefined) snap.isCampProvided = dto.isCampProvided;
    if (dto.basicSalary !== undefined) snap.basicSalary = dto.basicSalary;
    if (dto.accomFixedRate !== undefined) snap.accomFixedRate = dto.accomFixedRate;
    if (dto.accomFixedDays !== undefined) snap.accomFixedDays = dto.accomFixedDays;
    if (dto.accomDailyRate !== undefined) snap.accomDailyRate = dto.accomDailyRate;
    if (dto.accomZeroAlpaRate !== undefined) snap.accomZeroAlpaRate = dto.accomZeroAlpaRate;
    if (dto.fieldDailyRate !== undefined) snap.fieldDailyRate = dto.fieldDailyRate;
    if (dto.fieldNoAbsenceRate !== undefined) snap.fieldNoAbsenceRate = dto.fieldNoAbsenceRate;
    if (dto.nightShiftRate !== undefined) snap.nightShiftRate = dto.nightShiftRate;
    if (dto.includeFixedInOtBase !== undefined)
      snap.includeFixedInOtBase = dto.includeFixedInOtBase;
    if (dto.includeFixedInBpjsBase !== undefined)
      snap.includeFixedInBpjsBase = dto.includeFixedInBpjsBase;
    if (dto.workPatternDays !== undefined) snap.workPatternDays = dto.workPatternDays;
    if (dto.defaultShiftHours !== undefined) snap.defaultShiftHours = dto.defaultShiftHours;
    if (dto.jkkRatePct !== undefined) snap.jkkRatePct = dto.jkkRatePct;
    if (dto.jkmRatePct !== undefined) snap.jkmRatePct = dto.jkmRatePct;
    if (dto.bpjsKesEmpPct !== undefined) snap.bpjsKesEmpPct = dto.bpjsKesEmpPct;
    if (dto.bpjsKesCompPct !== undefined) snap.bpjsKesCompPct = dto.bpjsKesCompPct;
    if (dto.bpjsKesCap !== undefined) snap.bpjsKesCap = dto.bpjsKesCap;
    if (dto.jhtEmpPct !== undefined) snap.jhtEmpPct = dto.jhtEmpPct;
    if (dto.jpEmpPct !== undefined) snap.jpEmpPct = dto.jpEmpPct;
    if (dto.jpCap !== undefined) snap.jpCap = dto.jpCap;
    if (dto.naturaTaxEstimate !== undefined) snap.naturaTaxEstimate = dto.naturaTaxEstimate;
    if (dto.bankName !== undefined) snap.bankName = this.sanitizeNullableString(dto.bankName);
    if (dto.bankAccountNo !== undefined)
      snap.bankAccountNo = this.sanitizeNullableString(dto.bankAccountNo);
    if (dto.notes !== undefined) snap.notes = this.sanitizeNullableString(dto.notes);
    if (dto.customAllowances !== undefined) {
      snap.customAllowances = dto.customAllowances
        .filter((c) => c && typeof c.label === 'string' && c.label.trim())
        .map((c) => ({
          label: c.label.trim(),
          amount: this.sanitizePositiveAmount(c.amount),
        }));
    }
    if (dto.customDeductions !== undefined) {
      snap.customDeductions = dto.customDeductions
        .filter((c) => c && typeof c.label === 'string' && c.label.trim())
        .map((c) => ({
          label: c.label.trim(),
          amount: this.sanitizePositiveAmount(c.amount),
        }));
    }
    return snap;
  }

  private async getOrCreateProfilesBatch(
    employees: Array<{
      id: string;
      employmentType?: string | null;
      position?: { title: string } | null;
    }>,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<Map<string, CompensationProfileDto>> {
    const map = new Map<string, CompensationProfileDto>();
    if (employees.length === 0) return map;

    const employeeIds = Array.from(new Set(employees.map((e) => e.id)));
    const existing = await db.employeeCompensationProfile.findMany({
      where: { employeeId: { in: employeeIds } },
    });
    for (const row of existing) {
      map.set(row.employeeId, this.mapProfile(row));
    }

    const missing = employees.filter((e) => !map.has(e.id));
    if (missing.length > 0) {
      await db.employeeCompensationProfile.createMany({
        data: missing.map((emp) => {
          const titleUpper = (emp.position?.title || '').toUpperCase();
          const isStaff =
            titleUpper.includes('SUPERVISOR') ||
            titleUpper.includes('FOREMAN') ||
            titleUpper.includes('ADMIN') ||
            titleUpper.includes('DIRECTOR');
          return {
            employeeId: emp.id,
            gradeLabel: isStaff ? 'Staff / S2A' : 'Non Staff / S1A',
            contractType:
              emp.employmentType === 'PERMANENT'
                ? 'PKWTT - Permanent'
                : 'PKWT - Kontrak 6 Bulan',
            basicSalary: isStaff ? 7500000 : 4269700,
          };
        }),
        skipDuplicates: true,
      });

      const created = await db.employeeCompensationProfile.findMany({
        where: { employeeId: { in: missing.map((e) => e.id) } },
      });
      for (const row of created) {
        map.set(row.employeeId, this.mapProfile(row));
      }
    }

    return map;
  }

  private mapChangeRequestSync(
    req: Prisma.CompensationChangeRequestGetPayload<{
      include: {
        employee: {
          include: {
            department: { select: { name: true } };
            position: { select: { title: true } };
          };
        };
      };
    }>,
    reviewerNameById: Map<string, string>,
    currentProfile?: CompensationProfileDto,
  ): CompensationChangeRequestDto {
    return {
      id: req.id,
      employeeId: req.employeeId,
      employeeCode: req.employee.employeeCode,
      fullName: req.employee.fullName,
      departmentName: req.employee.department?.name ?? null,
      positionTitle: req.employee.position?.title ?? null,
      status: req.status as CompensationChangeRequestStatus,
      proposedData: (req.proposedData as Partial<CompensationProfileDto>) || {},
      currentProfile,
      reason: req.reason,
      reviewedByName: req.reviewedById ? (reviewerNameById.get(req.reviewedById) ?? null) : null,
      reviewedAt: req.reviewedAt ? req.reviewedAt.toISOString() : null,
      reviewNote: req.reviewNote,
      createdAt: req.createdAt.toISOString(),
    };
  }

  private async mapChangeRequest(
    req: Prisma.CompensationChangeRequestGetPayload<{
      include: {
        employee: {
          include: {
            department: { select: { name: true } };
            position: { select: { title: true } };
          };
        };
      };
    }>,
    includeCurrentProfile = false,
  ): Promise<CompensationChangeRequestDto> {
    const reviewerMap = new Map<string, string>();
    if (req.reviewedById) {
      const reviewer = await this.prisma.user.findUnique({
        where: { id: req.reviewedById },
        select: { id: true, fullName: true },
      });
      if (reviewer) reviewerMap.set(reviewer.id, reviewer.fullName);
    }

    const currentProfile = includeCurrentProfile
      ? await this.getOrCreateProfile(req.employeeId)
      : undefined;

    return this.mapChangeRequestSync(req, reviewerMap, currentProfile);
  }

  // --- STRICT PRIVATE SELF PROFILE & CHANGE REQUEST ---
  async getMyProfile(actor: AuthenticatedUser): Promise<CompensationProfileDto> {
    if (!actor.employee?.id) {
      throw new BadRequestException(
        'Akun Anda belum terhubung dengan profil karyawan (Employee). Hubungi Admin HR.',
      );
    }
    return this.getOrCreateProfile(actor.employee.id);
  }

  async updateMyProfile(
    dto: UpsertCompensationProfileDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<CompensationSelfUpdateResultDto> {
    if (!actor.employee?.id) {
      throw new BadRequestException('Akun Anda belum terhubung dengan profil karyawan.');
    }
    const employeeId = actor.employee.id;
    const safeDto = this.stripEmployerControlledFields(dto);
    const snapshot = this.extractProposedSnapshot(safeDto);

    const txResult = await this.prisma.$transaction(async (tx) => {
      const existing = await this.getOrCreateProfile(employeeId, tx);
      const reasonText =
        this.sanitizeNullableString(safeDto.reason) ??
        (existing.isHrVerified
          ? 'Pengajuan perubahan data kompensasi resmi oleh karyawan'
          : 'Pengisian / pembaruan mandiri profil kompensasi (menunggu verifikasi HR)');

      const existingPending = await tx.compensationChangeRequest.findFirst({
        where: { employeeId, status: CompensationRequestStatus.PENDING },
        orderBy: { createdAt: 'desc' },
      });

      const upsertPending = () =>
        existingPending
          ? tx.compensationChangeRequest.update({
              where: { id: existingPending.id },
              data: {
                proposedData: snapshot as Prisma.InputJsonValue,
                reason: reasonText,
                submittedById: actor.id,
              },
              include: {
                employee: {
                  include: {
                    department: { select: { name: true } },
                    position: { select: { title: true } },
                  },
                },
              },
            })
          : tx.compensationChangeRequest.create({
              data: {
                employeeId,
                status: CompensationRequestStatus.PENDING,
                proposedData: snapshot as Prisma.InputJsonValue,
                reason: reasonText,
                submittedById: actor.id,
              },
              include: {
                employee: {
                  include: {
                    department: { select: { name: true } },
                    position: { select: { title: true } },
                  },
                },
              },
            });

      if (existing.isHrVerified) {
        const savedReq = await upsertPending();
        return {
          mode: 'CHANGE_REQUEST' as const,
          profile: existing,
          savedReq,
          reasonText,
        };
      }

      const updatedProfile = await this.saveProfileInternal(
        employeeId,
        safeDto,
        actor.id,
        'SELF_UPDATE',
        ipAddress,
        tx,
      );
      const savedReq = await upsertPending();
      return {
        mode: 'DIRECT_SAVED' as const,
        profile: updatedProfile,
        savedReq,
        reasonText,
      };
    });

    await this.audit.record({
      action: AuditAction.COMPENSATION_PROFILE_UPDATED,
      entityType:
        txResult.mode === 'CHANGE_REQUEST'
          ? 'CompensationChangeRequest'
          : 'EmployeeCompensationProfile',
      entityId:
        txResult.mode === 'CHANGE_REQUEST' ? txResult.savedReq.id : txResult.profile.id,
      actorId: actor.id,
      metadata:
        txResult.mode === 'CHANGE_REQUEST'
          ? {
              source: 'SELF_CHANGE_REQUEST',
              employeeId,
              reason: txResult.reasonText,
            }
          : {
              source: 'SELF_UPDATE',
              employeeId,
              basicSalary: txResult.profile.basicSalary,
              ptkpStatus: txResult.profile.ptkpStatus,
              isCampProvided: txResult.profile.isCampProvided,
            },
      ipAddress,
    });

    return {
      mode: txResult.mode,
      profile: txResult.profile,
      pendingChangeRequest: await this.mapChangeRequest(txResult.savedReq, false),
    };
  }

  async cancelMyChangeRequest(
    requestId: string,
    actor: AuthenticatedUser,
  ): Promise<{ cancelled: boolean }> {
    if (!actor.employee?.id) {
      throw new BadRequestException('Akun Anda belum terhubung dengan profil karyawan.');
    }
    const employeeId = actor.employee.id;
    const result = await this.prisma.compensationChangeRequest.updateMany({
      where: {
        id: requestId,
        employeeId,
        status: CompensationRequestStatus.PENDING,
      },
      data: { status: CompensationRequestStatus.CANCELLED },
    });
    if (result.count !== 1) {
      const existing = await this.prisma.compensationChangeRequest.findUnique({
        where: { id: requestId },
        select: { id: true, employeeId: true, status: true },
      });
      if (!existing || existing.employeeId !== employeeId) {
        throw new NotFoundException('Pengajuan perubahan tidak ditemukan.');
      }
      throw new BadRequestException('Hanya pengajuan berstatus PENDING yang dapat dibatalkan.');
    }
    return { cancelled: true };
  }

  async updateEmployeeProfileByHr(
    employeeId: string,
    dto: UpsertCompensationProfileDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<CompensationProfileDto> {
    const result = await this.prisma.$transaction(async (tx) => {
      const saved = await this.saveProfileInternal(
        employeeId,
        dto,
        actor.id,
        'HR_UPDATE',
        ipAddress,
        tx,
      );

      if (dto.verify !== undefined) {
        const verifiedProfile = await this.setHrVerification(
          employeeId,
          dto.verify,
          actor,
          ipAddress,
          tx,
        );
        if (dto.verify) {
          await tx.compensationChangeRequest.updateMany({
            where: { employeeId, status: CompensationRequestStatus.PENDING },
            data: {
              status: CompensationRequestStatus.APPROVED,
              reviewedById: actor.id,
              reviewedAt: new Date(),
              reviewNote: 'Disetujui & diperbarui langsung oleh Admin HR',
            },
          });
        }
        return verifiedProfile;
      }

      return saved;
    });

    await this.audit.record({
      action: AuditAction.COMPENSATION_PROFILE_UPDATED,
      entityType: 'EmployeeCompensationProfile',
      entityId: result.id,
      actorId: actor.id,
      metadata: {
        source: 'HR_UPDATE',
        employeeId,
        basicSalary: result.basicSalary,
        ptkpStatus: result.ptkpStatus,
        isCampProvided: result.isCampProvided,
        verified: dto.verify,
      },
      ipAddress,
    });

    return result;
  }

  async listHrChangeRequests(status?: string): Promise<CompensationChangeRequestDto[]> {
    let statusFilter: CompensationRequestStatus | undefined;
    if (status && status !== 'ALL') {
      const validStatuses = Object.values(CompensationRequestStatus) as string[];
      if (!validStatuses.includes(status)) {
        throw new BadRequestException(`Invalid status filter: ${status}`);
      }
      statusFilter = status as CompensationRequestStatus;
    }

    const rows = await this.prisma.compensationChangeRequest.findMany({
      where: statusFilter ? { status: statusFilter } : undefined,
      include: {
        employee: {
          include: {
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
    });

    if (rows.length === 0) return [];

    const reviewerIds = Array.from(
      new Set(rows.map((r) => r.reviewedById).filter((id): id is string => Boolean(id))),
    );
    const uniqueEmployees = Array.from(
      new Map(rows.map((r) => [r.employeeId, r.employee])).values(),
    );

    const [reviewers, profileMap] = await Promise.all([
      reviewerIds.length > 0
        ? this.prisma.user.findMany({
            where: { id: { in: reviewerIds } },
            select: { id: true, fullName: true },
          })
        : Promise.resolve([]),
      this.getOrCreateProfilesBatch(uniqueEmployees),
    ]);

    const reviewerMap = new Map(reviewers.map((u) => [u.id, u.fullName]));
    return rows.map((r) =>
      this.mapChangeRequestSync(r, reviewerMap, profileMap.get(r.employeeId)),
    );
  }

  async reviewChangeRequestByHr(
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote: string | null | undefined,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<CompensationChangeRequestDto> {
    const cleanNote = this.sanitizeNullableString(reviewNote);
    const updated = await this.prisma.$transaction(async (tx) => {
      const req = await tx.compensationChangeRequest.findUnique({
        where: { id: requestId },
        include: {
          employee: {
            include: {
              department: { select: { name: true } },
              position: { select: { title: true } },
            },
          },
        },
      });
      if (!req) throw new NotFoundException('Pengajuan perubahan tidak ditemukan.');
      if (req.status !== CompensationRequestStatus.PENDING) {
        throw new BadRequestException('Pengajuan ini sudah diproses sebelumnya.');
      }

      const claimed = await tx.compensationChangeRequest.updateMany({
        where: { id: requestId, status: CompensationRequestStatus.PENDING },
        data: {
          status:
            decision === 'APPROVED'
              ? CompensationRequestStatus.APPROVED
              : CompensationRequestStatus.REJECTED,
          reviewedById: actor.id,
          reviewedAt: new Date(),
          reviewNote:
            cleanNote ??
            (decision === 'APPROVED'
              ? 'Disetujui & diverifikasi oleh Admin HR'
              : 'Ditolak oleh Admin HR'),
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException('Pengajuan ini sedang/sudah diproses secara bersamaan.');
      }

      if (decision === 'APPROVED') {
        const rawProposed =
          req.proposedData && typeof req.proposedData === 'object'
            ? (req.proposedData as Record<string, unknown>)
            : {};
        const dtoInstance = plainToInstance(UpsertCompensationProfileDto, rawProposed);
        const errors = await validate(dtoInstance, {
          whitelist: true,
          forbidNonWhitelisted: false,
        });
        if (errors.length > 0) {
          throw new BadRequestException(
            'Data pengajuan kompensasi tidak valid dan tidak dapat disetujui.',
          );
        }
        await this.saveProfileInternal(
          req.employeeId,
          dtoInstance,
          actor.id,
          'HR_UPDATE',
          ipAddress,
          tx,
        );
        await this.setHrVerification(req.employeeId, true, actor, ipAddress, tx);
      }

      return tx.compensationChangeRequest.findUniqueOrThrow({
        where: { id: requestId },
        include: {
          employee: {
            include: {
              department: { select: { name: true } },
              position: { select: { title: true } },
            },
          },
        },
      });
    });

    await this.audit.record({
      action: AuditAction.COMPENSATION_VERIFIED,
      entityType: 'CompensationChangeRequest',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        employeeId: updated.employeeId,
        decision,
        reviewNote: updated.reviewNote,
      },
      ipAddress,
    });

    return this.mapChangeRequest(updated, true);
  }

  private async saveProfileInternal(
    employeeId: string,
    dto: UpsertCompensationProfileDto,
    _actorId: string,
    _source: 'SELF_UPDATE' | 'HR_UPDATE',
    _ipAddress?: string,
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<CompensationProfileDto> {
    await this.getOrCreateProfile(employeeId, db);

    const data: Prisma.EmployeeCompensationProfileUpdateInput = {
      ...(dto.gradeLabel !== undefined && typeof dto.gradeLabel === 'string'
        ? { gradeLabel: dto.gradeLabel.trim() }
        : {}),
      ...(dto.contractType !== undefined && typeof dto.contractType === 'string'
        ? { contractType: dto.contractType.trim() }
        : {}),
      ...(dto.pohLocation !== undefined && typeof dto.pohLocation === 'string'
        ? { pohLocation: dto.pohLocation.trim() }
        : {}),
      ...(dto.workLocation !== undefined && typeof dto.workLocation === 'string'
        ? { workLocation: dto.workLocation.trim() }
        : {}),
      ...(dto.ptkpStatus !== undefined ? { ptkpStatus: dto.ptkpStatus } : {}),
      ...(dto.isCampProvided !== undefined ? { isCampProvided: dto.isCampProvided } : {}),
      ...(dto.basicSalary !== undefined ? { basicSalary: dto.basicSalary } : {}),
      ...(dto.accomFixedRate !== undefined ? { accomFixedRate: dto.accomFixedRate } : {}),
      ...(dto.accomFixedDays !== undefined ? { accomFixedDays: dto.accomFixedDays } : {}),
      ...(dto.accomDailyRate !== undefined ? { accomDailyRate: dto.accomDailyRate } : {}),
      ...(dto.accomZeroAlpaRate !== undefined ? { accomZeroAlpaRate: dto.accomZeroAlpaRate } : {}),
      ...(dto.fieldDailyRate !== undefined ? { fieldDailyRate: dto.fieldDailyRate } : {}),
      ...(dto.fieldNoAbsenceRate !== undefined
        ? { fieldNoAbsenceRate: dto.fieldNoAbsenceRate }
        : {}),
      ...(dto.nightShiftRate !== undefined ? { nightShiftRate: dto.nightShiftRate } : {}),
      ...(dto.includeFixedInOtBase !== undefined
        ? { includeFixedInOtBase: dto.includeFixedInOtBase }
        : {}),
      ...(dto.includeFixedInBpjsBase !== undefined
        ? { includeFixedInBpjsBase: dto.includeFixedInBpjsBase }
        : {}),
      ...(dto.workPatternDays !== undefined ? { workPatternDays: dto.workPatternDays } : {}),
      ...(dto.defaultShiftHours !== undefined ? { defaultShiftHours: dto.defaultShiftHours } : {}),
      ...(dto.jkkRatePct !== undefined ? { jkkRatePct: dto.jkkRatePct } : {}),
      ...(dto.jkmRatePct !== undefined ? { jkmRatePct: dto.jkmRatePct } : {}),
      ...(dto.bpjsKesEmpPct !== undefined ? { bpjsKesEmpPct: dto.bpjsKesEmpPct } : {}),
      ...(dto.bpjsKesCompPct !== undefined ? { bpjsKesCompPct: dto.bpjsKesCompPct } : {}),
      ...(dto.bpjsKesCap !== undefined ? { bpjsKesCap: dto.bpjsKesCap } : {}),
      ...(dto.jhtEmpPct !== undefined ? { jhtEmpPct: dto.jhtEmpPct } : {}),
      ...(dto.jpEmpPct !== undefined ? { jpEmpPct: dto.jpEmpPct } : {}),
      ...(dto.jpCap !== undefined ? { jpCap: dto.jpCap } : {}),
      ...(dto.naturaTaxEstimate !== undefined ? { naturaTaxEstimate: dto.naturaTaxEstimate } : {}),
      ...(dto.bankName !== undefined
        ? { bankName: this.sanitizeNullableString(dto.bankName) }
        : {}),
      ...(dto.bankAccountNo !== undefined
        ? { bankAccountNo: this.sanitizeNullableString(dto.bankAccountNo) }
        : {}),
      ...(dto.notes !== undefined ? { notes: this.sanitizeNullableString(dto.notes) } : {}),
      ...(dto.customAllowances !== undefined
        ? {
            customAllowances: dto.customAllowances
              .filter((c) => c && typeof c.label === 'string' && c.label.trim())
              .map((c) => ({
                label: c.label.trim(),
                amount: this.sanitizePositiveAmount(c.amount),
              })) as Prisma.InputJsonValue,
          }
        : {}),
      ...(dto.customDeductions !== undefined
        ? {
            customDeductions: dto.customDeductions
              .filter((c) => c && typeof c.label === 'string' && c.label.trim())
              .map((c) => ({
                label: c.label.trim(),
                amount: this.sanitizePositiveAmount(c.amount),
              })) as Prisma.InputJsonValue,
          }
        : {}),
    };

    const updated = await db.employeeCompensationProfile.update({
      where: { employeeId },
      data,
    });

    return this.mapProfile(updated);
  }

  async setHrVerification(
    employeeId: string,
    verified: boolean,
    actor: AuthenticatedUser,
    ipAddress?: string,
    db?: Prisma.TransactionClient,
  ): Promise<CompensationProfileDto> {
    const client = db ?? this.prisma;
    await this.getOrCreateProfile(employeeId, client);

    const updated = await client.employeeCompensationProfile.update({
      where: { employeeId },
      data: {
        isHrVerified: verified,
        verifiedById: verified ? actor.id : null,
        verifiedAt: verified ? new Date() : null,
      },
    });

    if (!db) {
      await this.audit.record({
        action: AuditAction.COMPENSATION_VERIFIED,
        entityType: 'EmployeeCompensationProfile',
        entityId: updated.id,
        actorId: actor.id,
        metadata: { employeeId, verified },
        ipAddress,
      });
    }

    return this.mapProfile(updated);
  }

  private parseHhMmToMinutes(hhmm: string | null | undefined): number | null {
    if (!hhmm || !hhmm.includes(':')) return null;
    const [h, m] = hhmm.split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  }

  private computeTemplateNetHours(
    startTime: string,
    endTime: string,
    breakMinutes: number,
  ): number {
    const start = this.parseHhMmToMinutes(startTime);
    const end = this.parseHhMmToMinutes(endTime);
    if (start === null || end === null) return 8;
    const rawMins = end > start ? end - start : end + 1440 - start;
    // Standard 8-10h office/day shift subtracts break; 12h+ mining shift counts full shift hours
    const netMins = rawMins <= 600 && rawMins > breakMinutes + 120 ? rawMins - breakMinutes : rawMins;
    return Math.round((netMins / 60) * 2) / 2;
  }

  private normalizeDataMode(mode?: string): PayrollDataMode {
    if (mode === 'forecast' || mode === 'actual_verified') return mode;
    return 'hybrid';
  }

  // --- STATEMENT & PAYSLIP ENGINE (CUTOFF 16–15 DEFAULT, LIVE ROSTER + CLOCK + ON-CALL SYNC) ---
  async getMyStatement(
    actor: AuthenticatedUser,
    params: {
      periodId?: string;
      from?: string;
      to?: string;
      includeThr?: boolean;
      dataMode?: PayrollDataMode;
    },
  ): Promise<PayrollStatementDto> {
    if (!actor.employee?.id) {
      throw new BadRequestException(
        'Akun Anda belum terhubung dengan profil karyawan. Hubungi Admin HR.',
      );
    }
    return this.buildStatementForEmployee(actor.employee.id, params);
  }

  private computeExplicitOvertimeBreakdown(
    kind: PayrollDailyKind,
    explicitOtHours: number,
    hourlyRate: number,
  ): {
    overtimeHours: number;
    idx15: number;
    idx20: number;
    idx30: number;
    idx40: number;
    calcHours: number;
    amount: number;
  } {
    const otHrs = Number.isFinite(explicitOtHours) ? Math.max(0, explicitOtHours) : 0;
    const safeHourlyRate = Number.isFinite(hourlyRate) ? Math.max(0, hourlyRate) : 0;
    let idx15 = 0;
    let idx20 = 0;
    let idx30 = 0;
    let idx40 = 0;

    if (kind === 'DAY' || kind === 'NIGHT') {
      idx15 = Math.min(1, otHrs);
      idx20 = Math.max(0, otHrs - 1);
    } else if (kind === 'DAY_OVERTIME') {
      idx20 = Math.min(8, otHrs);
      idx30 = Math.min(1, Math.max(0, otHrs - 8));
      idx40 = Math.max(0, otHrs - 9);
    } else if (kind === 'NIGHT_OVERTIME') {
      idx20 = Math.min(7, otHrs);
      idx30 = Math.min(1, Math.max(0, otHrs - 7));
      idx40 = Math.max(0, otHrs - 8);
    }

    const calcHours =
      Math.round((idx15 * 1.5 + idx20 * 2 + idx30 * 3 + idx40 * 4) * 100) / 100;
    const amount = Math.round(calcHours * safeHourlyRate * 100) / 100;

    return {
      overtimeHours: Math.round(otHrs * 100) / 100,
      idx15: Math.round(idx15 * 100) / 100,
      idx20: Math.round(idx20 * 100) / 100,
      idx30: Math.round(idx30 * 100) / 100,
      idx40: Math.round(idx40 * 100) / 100,
      calcHours,
      amount,
    };
  }

  private computeStatementFromPreloaded(input: {
    roster: RosterCalendarResponseDto;
    fallbackRangeName: string;
    dataMode: PayrollDataMode;
    includeThr?: boolean;
    employee: {
      id: string;
      employeeCode: string;
      fullName: string;
      hireDate: Date | null;
      department?: { name: string } | null;
      position?: { title: string } | null;
    };
    profile: CompensationProfileDto;
    rosterRow?: RosterRowDto;
    attendanceLogs: Array<
      Prisma.AttendanceLogGetPayload<{
        include: { verifiedBy: { select: { fullName: true } } };
      }>
    >;
    shiftByCode: Map<string, Prisma.ShiftTemplateGetPayload<Record<string, never>>>;
    onCallCallouts: Array<Prisma.OnCallCalloutGetPayload<Record<string, never>>>;
    pendingChangeRequest: CompensationChangeRequestDto | null;
    lastChangeRequest: CompensationChangeRequestDto | null;
  }): PayrollStatementDto {
    const {
      roster,
      fallbackRangeName,
      dataMode,
      includeThr,
      employee,
      profile,
      rosterRow,
      attendanceLogs,
      shiftByCode,
      onCallCallouts,
      pendingChangeRequest,
      lastChangeRequest,
    } = input;

    const endUtc = new Date(`${roster.to}T23:59:59.999Z`);
    const attByDate = new Map(
      attendanceLogs.map((a) => [a.workDate.toISOString().slice(0, 10), a]),
    );

    // Aggregate On-Call Callout hours per YYYY-MM-DD date (site timezone)
    const onCallHoursByDate = new Map<string, number>();
    for (const c of onCallCallouts) {
      const key = toSiteDateKey(c.calledAt);
      let mins = c.durationMinutes || 0;
      if (mins <= 0 && c.arrivedAt && c.resolvedAt && c.resolvedAt > c.arrivedAt) {
        mins = Math.round((c.resolvedAt.getTime() - c.arrivedAt.getTime()) / 60_000);
      }
      if (mins <= 0) mins = 60; // minimum 1h callout if logged without duration
      const hrs = Math.round((mins / 60) * 2) / 2;
      onCallHoursByDate.set(key, (onCallHoursByDate.get(key) || 0) + hrs);
    }

    const accomFixedFull = profile.isCampProvided
      ? 0
      : profile.accomFixedRate * profile.accomFixedDays;
    const otBaseWage = profile.includeFixedInOtBase
      ? profile.basicSalary + accomFixedFull
      : profile.basicSalary;
    const hourlyRate = otBaseWage / 173;

    const isOfficeByRow =
      rosterRow?.rosterGroup === RosterPositionGroup.OFFICE ||
      rosterRow?.scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE ||
      rosterRow?.scheduleCategory === ScheduleCategory.STAFF_OFFICE;

    const summary: PayrollAttendanceSummaryDto = {
      workDays: 0,
      nightDays: 0,
      overtimeHours: 0,
      calcHoursTotal: 0,
      absentDays: 0,
      swpDays: 0,
      swopDays: 0,
      pwpDays: 0,
      pwopDays: 0,
      offDays: 0,
      rrDays: 0,
      publicHolidayDays: 0,
    };

    const sourceCounts = {
      verifiedDays: 0,
      actualDays: 0,
      forecastDays: 0,
      onCallDays: 0,
      onCallHoursTotal: 0,
    };

    const dailyRows: PayrollDailyRowDto[] = [];
    let consecutiveWorkStreak = 0;

    for (let i = 0; i < roster.dates.length; i++) {
      const dateStr = roster.dates[i];
      const cell = rosterRow?.days[i];
      const att = dataMode === 'forecast' ? undefined : attByDate.get(dateStr);
      const onCallHrs = dataMode === 'forecast' ? 0 : onCallHoursByDate.get(dateStr) || 0;
      const rosterShiftCode = cell?.shiftCode ?? null;
      const shiftTpl = rosterShiftCode ? shiftByCode.get(rosterShiftCode) : undefined;

      const isOfficeDay =
        isOfficeByRow ||
        rosterShiftCode === 'NON_STAFF_OFFICE' ||
        rosterShiftCode === 'NON_SHIFT';

      const hasSpvVerified = Boolean(att?.isVerifiedBySpv);
      const hasActualClock = Boolean(
        att &&
          (att.clockInAt ||
            att.workedMinutes > 0 ||
            att.status === AttendanceStatus.PRESENT ||
            att.status === AttendanceStatus.LATE),
      );

      // 1. Explicit Absent recorded in Attendance
      if (att?.status === AttendanceStatus.ABSENT) {
        consecutiveWorkStreak = 0;
        summary.absentDays += 1;
        if (hasSpvVerified) sourceCounts.verifiedDays += 1;
        else sourceCounts.actualDays += 1;
        dailyRows.push({
          date: dateStr,
          statusCode: 'A',
          inTime: '00:00',
          outTime: '00:00',
          workHours: 0,
          paidWorkHours: 0,
          overtimeHours: 0,
          idx15: 0,
          idx20: 0,
          idx30: 0,
          idx40: 0,
          calcHours: 0,
          amount: 0,
          kind: 'ABSENT',
          remark: hasSpvVerified ? 'Alpa (Verified SPV)' : 'Alpa / Absent',
          dataSource: hasSpvVerified ? 'VERIFIED' : 'ACTUAL',
          rosterShiftCode,
          onCallHours: 0,
          isVerifiedBySpv: hasSpvVerified,
          verifiedByName: att.verifiedBy?.fullName ?? null,
        });
        continue;
      }

      // 2. Approved Leave
      if (cell?.dayType === 'LEAVE') {
        consecutiveWorkStreak = 0;
        const isSick = cell.leaveType === (LeaveType.SICK as unknown);
        const isUnpaid = cell.leaveType === (LeaveType.UNPAID as unknown);
        if (isSick) summary.swpDays += 1;
        else if (isUnpaid) summary.pwopDays += 1;
        else summary.pwpDays += 1;
        dailyRows.push({
          date: dateStr,
          statusCode: isSick ? 'S' : 'I',
          inTime: '00:00',
          outTime: '00:00',
          workHours: 0,
          paidWorkHours: 0,
          overtimeHours: 0,
          idx15: 0,
          idx20: 0,
          idx30: 0,
          idx40: 0,
          calcHours: 0,
          amount: 0,
          kind: isSick ? 'SICK' : 'PERMIT',
          remark: isSick ? 'Sick (SWP)' : isUnpaid ? 'Permit (PWOP)' : 'Permit / Leave (PWP)',
          dataSource: 'FORECAST',
          rosterShiftCode,
          onCallHours: 0,
          isVerifiedBySpv: false,
          verifiedByName: null,
        });
        continue;
      }

      // 3. Roster Leave / OTW / OS (R&R)
      if (
        cell?.dayType === 'ROSTER_LEAVE' ||
        cell?.dayType === 'OTW' ||
        cell?.dayType === 'OS'
      ) {
        consecutiveWorkStreak = 0;
        summary.rrDays += 1;
        dailyRows.push({
          date: dateStr,
          statusCode: 'RR',
          inTime: '00:00',
          outTime: '00:00',
          workHours: 0,
          paidWorkHours: 0,
          overtimeHours: 0,
          idx15: 0,
          idx20: 0,
          idx30: 0,
          idx40: 0,
          calcHours: 0,
          amount: 0,
          kind: 'RR',
          remark: cell.dayType === 'OTW' ? 'OTW' : cell.dayType === 'OS' ? 'On Site' : 'R&R',
          dataSource: 'FORECAST',
          rosterShiftCode,
          onCallHours: 0,
          isVerifiedBySpv: false,
          verifiedByName: null,
        });
        continue;
      }

      // 4. Scheduled OFF Day (check if employee actually worked via On-Call or Verified/Actual Clock-In!)
      const isScheduledOff = !cell || cell.dayType === 'OFF' || att?.status === AttendanceStatus.OFF;
      if (isScheduledOff) {
        consecutiveWorkStreak = 0;
        const workedOnOff =
          dataMode !== 'forecast' && (onCallHrs > 0 || hasSpvVerified || hasActualClock);

        if (!workedOnOff) {
          summary.offDays += 1;
          dailyRows.push({
            date: dateStr,
            statusCode: 'OFF',
            inTime: '00:00',
            outTime: '00:00',
            workHours: 0,
            paidWorkHours: 0,
            overtimeHours: 0,
            idx15: 0,
            idx20: 0,
            idx30: 0,
            idx40: 0,
            calcHours: 0,
            amount: 0,
            kind: 'OFF',
            remark: 'OFF',
            dataSource: hasSpvVerified ? 'VERIFIED' : hasActualClock ? 'ACTUAL' : 'FORECAST',
            rosterShiftCode,
            onCallHours: 0,
            isVerifiedBySpv: hasSpvVerified,
            verifiedByName: att?.verifiedBy?.fullName ?? null,
          });
          continue;
        }

        // Worked on OFF day -> Holiday/Rest-Day Overtime (L: 2x/3x/4x)!
        const actualHrs =
          hasSpvVerified && att?.verifiedWorkHours != null
            ? att.verifiedWorkHours
            : att && att.workedMinutes > 0
              ? Math.round((att.workedMinutes / 60) * 2) / 2
              : 0;
        let totalOffWorkHrs = Math.round((actualHrs + onCallHrs) * 2) / 2;
        const hasExplicitOffOt =
          hasSpvVerified && att?.verifiedOvertimeHrs != null && att.verifiedOvertimeHrs >= 0;
        const ot = hasExplicitOffOt
          ? this.computeExplicitOvertimeBreakdown(
              'DAY_OVERTIME',
              Math.round(((att?.verifiedOvertimeHrs ?? 0) + onCallHrs) * 2) / 2,
              hourlyRate,
            )
          : computeDailyOvertimeBreakdown('DAY_OVERTIME', totalOffWorkHrs, hourlyRate);
        if (hasExplicitOffOt) {
          totalOffWorkHrs = Math.max(totalOffWorkHrs, ot.overtimeHours);
        }

        summary.workDays += 1;
        summary.overtimeHours = Math.round((summary.overtimeHours + ot.overtimeHours) * 100) / 100;
        summary.calcHoursTotal = Math.round((summary.calcHoursTotal + ot.calcHours) * 100) / 100;
        if (hasSpvVerified) sourceCounts.verifiedDays += 1;
        else sourceCounts.actualDays += 1;
        if (onCallHrs > 0) {
          sourceCounts.onCallDays += 1;
          sourceCounts.onCallHoursTotal =
            Math.round((sourceCounts.onCallHoursTotal + onCallHrs) * 100) / 100;
        }

        dailyRows.push({
          date: dateStr,
          statusCode: 'L',
          inTime: att?.clockInAt ? this.formatHhMm(att.clockInAt) : '00:00',
          outTime: att?.clockOutAt ? this.formatHhMm(att.clockOutAt) : '00:00',
          workHours: totalOffWorkHrs,
          paidWorkHours: 0,
          overtimeHours: ot.overtimeHours,
          idx15: ot.idx15,
          idx20: ot.idx20,
          idx30: ot.idx30,
          idx40: ot.idx40,
          calcHours: ot.calcHours,
          amount: ot.amount,
          kind: 'DAY_OVERTIME',
          remark:
            onCallHrs > 0
              ? `OFF + On-Call (${onCallHrs}j)`
              : hasSpvVerified
                ? 'OFF Worked (Verified SPV)'
                : 'OFF Worked (Actual)',
          dataSource: hasSpvVerified ? 'VERIFIED' : 'ACTUAL',
          rosterShiftCode,
          onCallHours: onCallHrs,
          isVerifiedBySpv: hasSpvVerified,
          verifiedByName: att?.verifiedBy?.fullName ?? null,
        });
        continue;
      }

      // 5. Scheduled Active Work Day (WORK / NS / LS / NS-OFF / OFFICE)
      const isNight = cell.dayType === 'NS' || Boolean(shiftTpl?.isOvernight);

      // Resolve exact Roster Shift Template times & scheduled duration!
      let rosterIn = shiftTpl?.startTime || (isNight ? '19:00' : isOfficeDay ? '07:30' : '06:00');
      let rosterOut = shiftTpl?.endTime || (isNight ? '07:00' : isOfficeDay ? '16:30' : '18:30');
      let rosterScheduledHours: number;

      if (isOfficeDay) {
        // Non-Staff Office (07:30-16:30) / Staff Office (08:00-17:00): exact template net hours (8.0h -> 0h OT!)
        rosterScheduledHours = shiftTpl
          ? this.computeTemplateNetHours(shiftTpl.startTime, shiftTpl.endTime, shiftTpl.breakMinutes)
          : 8;
      } else if (shiftTpl && shiftTpl.code !== 'SHIFT_PAGI' && shiftTpl.code !== 'SHIFT_MALAM') {
        // Custom shift template (e.g. LONG_SHIFT, SHIFT_SIANG, custom hours)
        rosterScheduledHours = this.computeTemplateNetHours(
          shiftTpl.startTime,
          shiftTpl.endTime,
          shiftTpl.breakMinutes,
        );
      } else {
        // Mining field rotating shift (SHIFT_PAGI / SHIFT_MALAM)
        rosterScheduledHours = profile.defaultShiftHours || 12.5;
        if (!shiftTpl) {
          rosterIn = isNight ? '18:00' : '06:00';
          rosterOut = isNight ? '06:30' : '18:30';
        }
      }

      // In 'actual_verified' mode, skip unlogged days (zero earned until Clock-In or SPV Verified)
      if (dataMode === 'actual_verified' && !hasSpvVerified && !hasActualClock && onCallHrs === 0) {
        consecutiveWorkStreak = 0;
        dailyRows.push({
          date: dateStr,
          statusCode: 'OFF',
          inTime: rosterIn,
          outTime: rosterOut,
          workHours: 0,
          paidWorkHours: 0,
          overtimeHours: 0,
          idx15: 0,
          idx20: 0,
          idx30: 0,
          idx40: 0,
          calcHours: 0,
          amount: 0,
          kind: 'OFF',
          remark: `${rosterShiftCode === 'NON_STAFF_OFFICE' ? 'NS-OFF' : rosterShiftCode || 'Shift'} · Belum Actual/Verified`,
          dataSource: 'FORECAST',
          rosterShiftCode,
          onCallHours: 0,
          isVerifiedBySpv: false,
          verifiedByName: null,
        });
        continue;
      }

      consecutiveWorkStreak += 1;
      const isSixthConsecutiveDay =
        !isOfficeDay &&
        profile.workPatternDays === 6 &&
        (consecutiveWorkStreak % 6 === 0 || cell.dayType === 'LS');

      let workHours = rosterScheduledHours;
      let inTime = rosterIn;
      let outTime = rosterOut;
      let dataSource: PayrollDailySource = 'FORECAST';

      if (dataMode !== 'forecast' && hasSpvVerified && att) {
        dataSource = 'VERIFIED';
        sourceCounts.verifiedDays += 1;
        if (att.clockInAt) inTime = this.formatHhMm(att.clockInAt);
        if (att.clockOutAt) outTime = this.formatHhMm(att.clockOutAt);
        if (att.verifiedWorkHours != null && att.verifiedWorkHours > 0) {
          workHours = att.verifiedWorkHours;
        } else if (att.workedMinutes > 0) {
          workHours = Math.round((att.workedMinutes / 60) * 2) / 2;
        }
      } else if (dataMode !== 'forecast' && hasActualClock && att) {
        dataSource = 'ACTUAL';
        sourceCounts.actualDays += 1;
        if (att.clockInAt) inTime = this.formatHhMm(att.clockInAt);
        if (att.clockOutAt) outTime = this.formatHhMm(att.clockOutAt);
        if (att.workedMinutes > 0) {
          const loggedHrs = Math.round((att.workedMinutes / 60) * 2) / 2;
          // Preserve exact actual hours (including extra OT beyond roster!)
          workHours = loggedHrs;
        }
      } else {
        sourceCounts.forecastDays += 1;
      }

      // Add On-Call Callout hours on top of the day's work hours
      if (onCallHrs > 0) {
        workHours = Math.round((workHours + onCallHrs) * 2) / 2;
        sourceCounts.onCallDays += 1;
        sourceCounts.onCallHoursTotal =
          Math.round((sourceCounts.onCallHoursTotal + onCallHrs) * 100) / 100;
      }

      const kind: PayrollDailyKind = isNight
        ? isSixthConsecutiveDay
          ? 'NIGHT_OVERTIME'
          : 'NIGHT'
        : isSixthConsecutiveDay
          ? 'DAY_OVERTIME'
          : 'DAY';

      const hasExplicitVerifiedOt =
        dataMode !== 'forecast' &&
        hasSpvVerified &&
        att?.verifiedOvertimeHrs != null &&
        att.verifiedOvertimeHrs >= 0;

      const ot = hasExplicitVerifiedOt
        ? this.computeExplicitOvertimeBreakdown(
            kind,
            Math.round(((att?.verifiedOvertimeHrs ?? 0) + onCallHrs) * 2) / 2,
            hourlyRate,
          )
        : computeDailyOvertimeBreakdown(kind, workHours, hourlyRate);

      const paidWorkHours =
        kind === 'DAY_OVERTIME' || kind === 'NIGHT_OVERTIME'
          ? 0
          : Math.max(0, Math.round((workHours - ot.overtimeHours) * 100) / 100);

      summary.workDays += 1;
      if (isNight) summary.nightDays += 1;
      summary.overtimeHours = Math.round((summary.overtimeHours + ot.overtimeHours) * 100) / 100;
      summary.calcHoursTotal = Math.round((summary.calcHoursTotal + ot.calcHours) * 100) / 100;

      const baseRemark =
        rosterShiftCode === 'NON_STAFF_OFFICE'
          ? 'NS-OFF'
          : isOfficeDay
            ? 'Office'
            : kind === 'DAY_OVERTIME'
              ? cell.dayType === 'LS'
                ? 'Long Shift (LS) OT'
                : 'Day Overtime'
              : kind === 'NIGHT_OVERTIME'
                ? 'Night Overtime'
                : kind === 'NIGHT'
                  ? 'Night'
                  : 'Day';

      const remarkParts = [baseRemark];
      if (onCallHrs > 0) remarkParts.push(`+${onCallHrs}j On-Call`);
      if (dataSource === 'VERIFIED') remarkParts.push('Verified SPV');
      else if (dataSource === 'ACTUAL') remarkParts.push('Actual Clock');

      dailyRows.push({
        date: dateStr,
        statusCode: isSixthConsecutiveDay ? 'L' : 'K',
        inTime,
        outTime,
        workHours,
        paidWorkHours,
        overtimeHours: ot.overtimeHours,
        idx15: ot.idx15,
        idx20: ot.idx20,
        idx30: ot.idx30,
        idx40: ot.idx40,
        calcHours: ot.calcHours,
        amount: ot.amount,
        kind,
        remark: remarkParts.join(' · '),
        dataSource,
        rosterShiftCode,
        onCallHours: onCallHrs,
        isVerifiedBySpv: hasSpvVerified,
        verifiedByName: att?.verifiedBy?.fullName ?? null,
      });
    }

    const overtimeTotal =
      Math.round(dailyRows.reduce((acc, r) => acc + r.amount, 0) * 100) / 100;

    // Deterministic tenureMonths anchored to period end date (roster.to)
    let tenureMonths = 12;
    if (employee.hireDate) {
      const diffMs = Math.max(0, endUtc.getTime() - employee.hireDate.getTime());
      tenureMonths = Math.max(1, Math.floor(diffMs / (30.44 * 86400_000)));
    }

    const computed = calculatePayrollTotals({
      profile,
      attendanceSummary: summary,
      overtimeTotal,
      includeThr,
      tenureMonths,
    });

    return {
      period: {
        id: roster.period?.id ?? null,
        code: roster.period?.code ?? 'TB-16-15',
        name: roster.period?.name ?? fallbackRangeName,
        from: roster.from,
        to: roster.to,
        totalDays: roster.totalDays,
      },
      employee: {
        id: employee.id,
        employeeCode: employee.employeeCode,
        fullName: employee.fullName,
        departmentName: employee.department?.name ?? null,
        positionTitle: employee.position?.title ?? null,
        hireDate: employee.hireDate ? employee.hireDate.toISOString() : null,
      },
      profile,
      dailyRows,
      attendanceSummary: summary,
      ...computed,
      dataMode,
      sourceCounts,
      pendingChangeRequest,
      lastChangeRequest,
    };
  }

  private buildSnapshotMeta(run: {
    id: string;
    periodId: string;
    frozenAt: Date;
    dataMode: string;
    includeThr: boolean;
    notes: string | null;
    frozenBy?: { fullName: string } | null;
  }): PayrollSnapshotMetaDto {
    return {
      runId: run.id,
      periodId: run.periodId,
      frozenAt: run.frozenAt.toISOString(),
      frozenByName: run.frozenBy?.fullName ?? null,
      dataMode: this.normalizeDataMode(run.dataMode),
      includeThr: run.includeThr,
      notes: run.notes,
    };
  }

  private summarizeHrRows(rows: HrPayrollSummaryRowDto[]): HrPayrollSummaryDto['totals'] {
    const round2 = (v: number) => Math.round(v * 100) / 100;
    return {
      employeeCount: rows.length,
      verifiedCount: rows.filter((r) => r.isHrVerified).length,
      selfInputCount: rows.filter((r) => !r.isHrVerified).length,
      pendingRequestsCount: rows.filter((r) => r.hasPendingChangeRequest).length,
      totalBasicSalary: round2(rows.reduce((a, r) => a + r.basicSalary, 0)),
      totalAllowances: round2(rows.reduce((a, r) => a + r.allowancesTotal, 0)),
      totalOvertime: round2(rows.reduce((a, r) => a + r.overtimeTotal, 0)),
      totalGross: round2(rows.reduce((a, r) => a + r.totalGross, 0)),
      totalBpjsEmployee: round2(rows.reduce((a, r) => a + r.bpjsEmployeeTotal, 0)),
      totalPph21: round2(rows.reduce((a, r) => a + r.pph21Amount, 0)),
      totalDeductions: round2(rows.reduce((a, r) => a + r.totalDeductions, 0)),
      totalNetSalary: round2(rows.reduce((a, r) => a + r.netSalary, 0)),
    };
  }

  async buildStatementForEmployee(
    employeeId: string,
    params: {
      periodId?: string;
      from?: string;
      to?: string;
      includeThr?: boolean;
      dataMode?: PayrollDataMode;
    },
  ): Promise<PayrollStatementDto> {
    // Serve immutable frozen snapshot when viewing a frozen closing period
    if (params.periodId) {
      const frozenRun = await this.prisma.payrollRun.findUnique({
        where: { periodId: params.periodId },
        include: {
          frozenBy: { select: { fullName: true } },
          items: { where: { employeeId }, take: 1 },
        },
      });
      if (frozenRun && frozenRun.items[0]) {
        const frozenStatement = frozenRun.items[0]
          .statementJson as unknown as PayrollStatementDto;
        return {
          ...frozenStatement,
          snapshot: this.buildSnapshotMeta(frozenRun),
        };
      }
    }

    const dataMode = this.normalizeDataMode(params.dataMode);
    const fallbackRange = this.resolveDefaultCutoff16To15();
    const useExplicit = Boolean(params.periodId || (params.from && params.to));

    const [roster, employee] = await Promise.all([
      this.workforce.getRosterCalendar({
        periodId: params.periodId,
        from: useExplicit ? params.from : fallbackRange.from,
        to: useExplicit ? params.to : fallbackRange.to,
      }),
      this.prisma.employee.findUnique({
        where: { id: employeeId },
        include: {
          department: { select: { name: true } },
          position: { select: { title: true } },
        },
      }),
    ]);
    if (!employee) throw new NotFoundException('Employee not found');

    const startUtc = new Date(`${roster.from}T00:00:00.000Z`);
    const endUtc = new Date(`${roster.to}T23:59:59.999Z`);

    const [profile, attendanceLogs, shiftTemplates, onCallCallouts, pendingReqRow, lastReqRow] =
      await Promise.all([
        this.getOrCreateProfile(employeeId),
        this.prisma.attendanceLog.findMany({
          where: {
            employeeId,
            workDate: { gte: startUtc, lte: endUtc },
          },
          include: {
            verifiedBy: { select: { fullName: true } },
          },
        }),
        this.prisma.shiftTemplate.findMany(),
        this.prisma.onCallCallout.findMany({
          where: {
            employeeId,
            calledAt: { gte: startUtc, lte: endUtc },
          },
        }),
        this.prisma.compensationChangeRequest.findFirst({
          where: { employeeId, status: CompensationRequestStatus.PENDING },
          include: {
            employee: {
              include: {
                department: { select: { name: true } },
                position: { select: { title: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.compensationChangeRequest.findFirst({
          where: { employeeId },
          include: {
            employee: {
              include: {
                department: { select: { name: true } },
                position: { select: { title: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

    const reviewerIds = Array.from(
      new Set(
        [pendingReqRow?.reviewedById, lastReqRow?.reviewedById].filter(
          (id): id is string => Boolean(id),
        ),
      ),
    );
    const reviewers =
      reviewerIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: reviewerIds } },
            select: { id: true, fullName: true },
          })
        : [];
    const reviewerMap = new Map(reviewers.map((u) => [u.id, u.fullName]));

    return {
      ...this.computeStatementFromPreloaded({
        roster,
        fallbackRangeName: fallbackRange.name,
        dataMode,
        includeThr: params.includeThr,
        employee,
        profile,
        rosterRow: roster.rows.find((r) => r.employeeId === employeeId),
        attendanceLogs,
        shiftByCode: new Map(shiftTemplates.map((s) => [s.code, s])),
        onCallCallouts,
        pendingChangeRequest: pendingReqRow
          ? this.mapChangeRequestSync(pendingReqRow, reviewerMap)
          : null,
        lastChangeRequest: lastReqRow
          ? this.mapChangeRequestSync(lastReqRow, reviewerMap)
          : null,
      }),
      snapshot: null,
    };
  }

  private async computeLiveHrBatch(params: {
    periodId?: string;
    from?: string;
    to?: string;
    departmentId?: string;
    includeThr?: boolean;
    dataMode: PayrollDataMode;
  }): Promise<{
    periodMeta: HrPayrollSummaryDto['period'];
    statements: Array<{ statement: PayrollStatementDto; departmentId: string | null }>;
    rows: HrPayrollSummaryRowDto[];
  }> {
    const fallbackRange = this.resolveDefaultCutoff16To15();
    const useExplicit = Boolean(params.periodId || (params.from && params.to));

    const [employees, roster] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE] },
          ...(params.departmentId ? { departmentId: params.departmentId } : {}),
        },
        include: {
          department: { select: { name: true } },
          position: { select: { title: true } },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      this.workforce.getRosterCalendar({
        periodId: params.periodId,
        from: useExplicit ? params.from : fallbackRange.from,
        to: useExplicit ? params.to : fallbackRange.to,
        departmentId: params.departmentId,
      }),
    ]);

    const periodMeta = {
      id: roster.period?.id ?? null,
      code: roster.period?.code ?? 'TB-16-15',
      name: roster.period?.name ?? fallbackRange.name,
      from: roster.from,
      to: roster.to,
      totalDays: roster.totalDays,
    };

    if (employees.length === 0) {
      return { periodMeta, statements: [], rows: [] };
    }

    const employeeIds = employees.map((e) => e.id);
    const startUtc = new Date(`${roster.from}T00:00:00.000Z`);
    const endUtc = new Date(`${roster.to}T23:59:59.999Z`);

    const [profileMap, attendanceLogs, shiftTemplates, onCallCallouts, pendingReqRows] =
      await Promise.all([
        this.getOrCreateProfilesBatch(employees),
        this.prisma.attendanceLog.findMany({
          where: {
            employeeId: { in: employeeIds },
            workDate: { gte: startUtc, lte: endUtc },
          },
          include: {
            verifiedBy: { select: { fullName: true } },
          },
        }),
        this.prisma.shiftTemplate.findMany(),
        this.prisma.onCallCallout.findMany({
          where: {
            employeeId: { in: employeeIds },
            calledAt: { gte: startUtc, lte: endUtc },
          },
        }),
        this.prisma.compensationChangeRequest.findMany({
          where: {
            employeeId: { in: employeeIds },
            status: CompensationRequestStatus.PENDING,
          },
          include: {
            employee: {
              include: {
                department: { select: { name: true } },
                position: { select: { title: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

    const shiftByCode = new Map(shiftTemplates.map((s) => [s.code, s]));
    const rosterRowByEmp = new Map(roster.rows.map((r) => [r.employeeId, r]));

    const attByEmp = new Map<string, typeof attendanceLogs>();
    for (const log of attendanceLogs) {
      const list = attByEmp.get(log.employeeId);
      if (list) list.push(log);
      else attByEmp.set(log.employeeId, [log]);
    }

    const calloutByEmp = new Map<string, typeof onCallCallouts>();
    for (const callout of onCallCallouts) {
      const list = calloutByEmp.get(callout.employeeId);
      if (list) list.push(callout);
      else calloutByEmp.set(callout.employeeId, [callout]);
    }

    const emptyReviewerMap = new Map<string, string>();
    const pendingReqByEmp = new Map<string, CompensationChangeRequestDto>();
    for (const req of pendingReqRows) {
      if (!pendingReqByEmp.has(req.employeeId)) {
        pendingReqByEmp.set(
          req.employeeId,
          this.mapChangeRequestSync(req, emptyReviewerMap),
        );
      }
    }

    const statements = employees.map((emp) => {
      const profile = profileMap.get(emp.id)!;
      const pendingReq = pendingReqByEmp.get(emp.id) ?? null;
      const statement = this.computeStatementFromPreloaded({
        roster,
        fallbackRangeName: fallbackRange.name,
        dataMode: params.dataMode,
        includeThr: params.includeThr,
        employee: emp,
        profile,
        rosterRow: rosterRowByEmp.get(emp.id),
        attendanceLogs: attByEmp.get(emp.id) ?? [],
        shiftByCode,
        onCallCallouts: calloutByEmp.get(emp.id) ?? [],
        pendingChangeRequest: pendingReq,
        lastChangeRequest: pendingReq,
      });
      return { statement, departmentId: emp.departmentId ?? null };
    });

    const rows: HrPayrollSummaryRowDto[] = statements.map(({ statement: st }) => {
      const allowancesTotal =
        Math.round(
          (st.earnings.accomTotal +
            st.earnings.fieldTotal +
            st.earnings.nightShiftTotal +
            st.earnings.customAllowancesTotal +
            st.earnings.thrAmount) *
            100,
        ) / 100;
      const bpjsEmployeeTotal =
        Math.round(
          (st.deductions.jhtEmployee +
            st.deductions.bpjsKesEmployee +
            st.deductions.jpEmployee) *
            100,
        ) / 100;

      return {
        employeeId: st.employee.id,
        employeeCode: st.employee.employeeCode,
        fullName: st.employee.fullName,
        departmentName: st.employee.departmentName,
        positionTitle: st.employee.positionTitle,
        gradeLabel: st.profile.gradeLabel,
        ptkpStatus: st.profile.ptkpStatus,
        isCampProvided: st.profile.isCampProvided,
        isHrVerified: st.profile.isHrVerified,
        hasPendingChangeRequest: Boolean(st.pendingChangeRequest),
        pendingChangeRequestId: st.pendingChangeRequest?.id ?? null,
        workDays: st.attendanceSummary.workDays,
        nightDays: st.attendanceSummary.nightDays,
        overtimeHours: st.attendanceSummary.overtimeHours,
        absentDays: st.attendanceSummary.absentDays,
        verifiedDays: st.sourceCounts.verifiedDays,
        actualDays: st.sourceCounts.actualDays,
        forecastDays: st.sourceCounts.forecastDays,
        onCallHours: st.sourceCounts.onCallHoursTotal,
        basicSalary: st.earnings.basicSalary,
        allowancesTotal,
        overtimeTotal: st.earnings.overtimeTotal,
        totalGross: st.earnings.totalGross,
        bpjsEmployeeTotal,
        pph21Amount: st.deductions.pph21Amount,
        totalDeductions: st.deductions.totalDeductions,
        netSalary: st.netSalary,
      };
    });

    return { periodMeta, statements, rows };
  }

  // --- STRICT ADMIN HR & SUPER ADMIN SUMMARY REPORT (FROZEN SNAPSHOT OR O(1) LIVE BATCH) ---
  async getHrSummary(params: {
    periodId?: string;
    from?: string;
    to?: string;
    departmentId?: string;
    includeThr?: boolean;
    dataMode?: PayrollDataMode;
  }): Promise<HrPayrollSummaryDto> {
    if (params.periodId) {
      const frozenRun = await this.prisma.payrollRun.findUnique({
        where: { periodId: params.periodId },
        include: {
          frozenBy: { select: { fullName: true } },
          items: {
            where: params.departmentId ? { departmentId: params.departmentId } : undefined,
            orderBy: { employeeCode: 'asc' },
          },
        },
      });
      if (frozenRun) {
        const rows = frozenRun.items.map(
          (item) => item.summaryRowJson as unknown as HrPayrollSummaryRowDto,
        );
        return {
          dataMode: this.normalizeDataMode(frozenRun.dataMode),
          period: {
            id: frozenRun.periodId,
            code: frozenRun.periodCode,
            name: frozenRun.periodName,
            from: frozenRun.fromDate,
            to: frozenRun.toDate,
            totalDays: frozenRun.totalDays,
          },
          totals: this.summarizeHrRows(rows),
          rows,
          snapshot: this.buildSnapshotMeta(frozenRun),
        };
      }
    }

    const dataMode = this.normalizeDataMode(params.dataMode);
    const { periodMeta, rows } = await this.computeLiveHrBatch({
      periodId: params.periodId,
      from: params.from,
      to: params.to,
      departmentId: params.departmentId,
      includeThr: params.includeThr,
      dataMode,
    });

    return {
      dataMode,
      period: periodMeta,
      totals: this.summarizeHrRows(rows),
      rows,
      snapshot: null,
    };
  }

  // --- IMMUTABLE PAYROLL RUN SNAPSHOT (FREEZE / UNFREEZE PERIOD) ---
  async freezePayrollRun(
    dto: FreezePayrollRunDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<HrPayrollSummaryDto> {
    const period = await this.prisma.rosterPeriod.findUnique({
      where: { id: dto.periodId },
    });
    if (!period) throw new NotFoundException('Periode tutup buku tidak ditemukan.');

    const existingRun = await this.prisma.payrollRun.findUnique({
      where: { periodId: dto.periodId },
      select: { id: true },
    });
    if (existingRun) {
      throw new ConflictException(
        'Periode ini sudah dibekukan (Frozen Snapshot). Hapus/buka snapshot terlebih dahulu jika ingin membekukan ulang.',
      );
    }

    const dataMode = this.normalizeDataMode(dto.dataMode);
    const includeThr = Boolean(dto.includeThr);
    const cleanNotes = this.sanitizeNullableString(dto.notes);

    const { periodMeta, statements, rows } = await this.computeLiveHrBatch({
      periodId: period.id,
      includeThr,
      dataMode,
    });
    const totals = this.summarizeHrRows(rows);

    const createdRun = await this.prisma.$transaction(async (tx) => {
      // Automatically lock RosterPeriod.isClosed so source roster/attendance stays immutable
      if (!period.isClosed) {
        await tx.rosterPeriod.update({
          where: { id: period.id },
          data: { isClosed: true },
        });
      }

      const run = await tx.payrollRun.create({
        data: {
          periodId: period.id,
          periodCode: periodMeta.code,
          periodName: periodMeta.name,
          fromDate: periodMeta.from,
          toDate: periodMeta.to,
          totalDays: periodMeta.totalDays,
          dataMode,
          includeThr,
          frozenById: actor.id,
          notes: cleanNotes,
          totalsJson: totals as unknown as Prisma.InputJsonValue,
        },
        include: {
          frozenBy: { select: { fullName: true } },
        },
      });

      if (statements.length > 0) {
        await tx.payrollRunItem.createMany({
          data: statements.map(({ statement: st, departmentId }, idx) => ({
            runId: run.id,
            employeeId: st.employee.id,
            employeeCode: st.employee.employeeCode,
            fullName: st.employee.fullName,
            departmentId,
            basicSalary: st.earnings.basicSalary,
            totalGross: st.earnings.totalGross,
            totalDeductions: st.deductions.totalDeductions,
            netSalary: st.netSalary,
            statementJson: st as unknown as Prisma.InputJsonValue,
            summaryRowJson: rows[idx] as unknown as Prisma.InputJsonValue,
          })),
        });
      }

      return run;
    });

    await this.audit.record({
      action: AuditAction.COMPENSATION_VERIFIED,
      entityType: 'PayrollRun',
      entityId: createdRun.id,
      actorId: actor.id,
      metadata: {
        operation: 'PAYROLL_RUN_FROZEN',
        periodId: period.id,
        periodCode: period.code,
        employeeCount: rows.length,
        totalNetSalary: totals.totalNetSalary,
        dataMode,
        includeThr,
      },
      ipAddress,
    });

    return {
      dataMode,
      period: periodMeta,
      totals,
      rows,
      snapshot: this.buildSnapshotMeta(createdRun),
    };
  }

  async unfreezePayrollRun(
    periodId: string,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<{ unfrozen: boolean; periodId: string }> {
    const existing = await this.prisma.payrollRun.findUnique({
      where: { periodId },
      select: { id: true, periodCode: true, periodName: true },
    });
    if (!existing) {
      throw new NotFoundException('Tidak ada Payroll Snapshot aktif pada periode ini.');
    }

    await this.prisma.payrollRun.delete({
      where: { id: existing.id },
    });

    await this.audit.record({
      action: AuditAction.COMPENSATION_VERIFIED,
      entityType: 'PayrollRun',
      entityId: existing.id,
      actorId: actor.id,
      metadata: {
        operation: 'PAYROLL_RUN_UNFROZEN',
        periodId,
        periodCode: existing.periodCode,
        periodName: existing.periodName,
      },
      ipAddress,
    });

    return { unfrozen: true, periodId };
  }
}
