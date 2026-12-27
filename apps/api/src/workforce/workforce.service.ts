import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  AuditAction,
  EmploymentStatus,
  LeaveStatus,
  Prisma,
  RoleCode,
  RosterPositionGroup,
  ScheduleCategory,
  TrainingCategory,
} from '@prisma/client';
import {
  PERMISSIONS,
  RosterCalendarResponseDto,
  RosterCellDayType,
  RosterDailyCoverageDto,
  RosterDayCellDto,
  RosterPositionGroup as SharedRosterPositionGroup,
  RosterRowDto,
  ScheduleCategory as SharedScheduleCategory,
  WeeklyShiftSlotDto,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  siteLocalTimeToUtc,
  toSiteMidnightUtc,
} from '../common/utils/timezone.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignRosterDto,
  BulkRosterOverrideDto,
  ClockActionDto,
  CreateLeaveRequestDto,
  CreateOnCallCalloutDto,
  CreateOnCallScheduleDto,
  CreateRosterPeriodDto,
  CreateShiftTemplateDto,
  CreateTrainingCatalogDto,
  CreateWorkCyclePatternDto,
  DecideLeaveRequestDto,
  ManualAttendanceDto,
  RecordTrainingDto,
  SetRosterPeriodClosedDto,
  ToggleKimperDto,
  UpdateShiftTemplateDto,
  VerifyAttendanceDto,
} from './dto/workforce.dto';

@Injectable()
export class WorkforceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '-');
  }

  private toUtcMidnight(dateInput?: string | Date): Date {
    return toSiteMidnightUtc(dateInput);
  }

  private async assertDatesNotInClosedPeriod(dates: Date[]): Promise<void> {
    if (dates.length === 0) return;
    const sorted = dates
      .map((d) => this.toUtcMidnight(d))
      .sort((a, b) => a.getTime() - b.getTime());
    const minDate = sorted[0];
    const maxDate = sorted[sorted.length - 1];

    const closedPeriods = await this.prisma.rosterPeriod.findMany({
      where: {
        isClosed: true,
        startDate: { lte: maxDate },
        endDate: { gte: minDate },
      },
      select: { code: true, name: true, startDate: true, endDate: true },
    });

    for (const period of closedPeriods) {
      const pStart = this.toUtcMidnight(period.startDate).getTime();
      const pEnd = this.toUtcMidnight(period.endDate).getTime();
      const hit = sorted.find((d) => {
        const t = d.getTime();
        return t >= pStart && t <= pEnd;
      });
      if (hit) {
        const dateStr = hit.toISOString().slice(0, 10);
        throw new BadRequestException(
          `Tanggal ${dateStr} berada pada periode tutup buku yang sudah dikunci (${period.code} — ${period.name}). Buka kunci periode terlebih dahulu melalui Admin HR.`,
        );
      }
    }
  }

  private async assertRangeNotInClosedPeriod(startDate: Date, endDate: Date): Promise<void> {
    const start = this.toUtcMidnight(startDate);
    const end = this.toUtcMidnight(endDate);
    const closed = await this.prisma.rosterPeriod.findFirst({
      where: {
        isClosed: true,
        startDate: { lte: end },
        endDate: { gte: start },
      },
      select: { code: true, name: true },
    });
    if (closed) {
      throw new BadRequestException(
        `Rentang tanggal bersinggungan dengan periode tutup buku yang sudah dikunci (${closed.code} — ${closed.name}).`,
      );
    }
  }

  private resolveSelfServiceEmployeeId(
    requestedEmployeeId: string | undefined,
    actor: AuthenticatedUser,
    actionLabel: string,
  ): string {
    const canActForOthers =
      actor.role === RoleCode.SUPER_ADMIN ||
      actor.permissions?.includes(PERMISSIONS.WORKFORCE_WRITE);

    if (requestedEmployeeId && requestedEmployeeId !== actor.employee?.id) {
      if (!canActForOthers) {
        throw new ForbiddenException(
          `You are not authorized to perform ${actionLabel} on behalf of another employee`,
        );
      }
      return requestedEmployeeId;
    }

    const employeeId = requestedEmployeeId || actor.employee?.id;
    if (!employeeId) {
      throw new BadRequestException(
        `No linked employee profile found for ${actionLabel}`,
      );
    }
    return employeeId;
  }

  private parseHhMm(hhmm: string): { h: number; m: number } {
    const [hStr, mStr] = hhmm.split(':');
    return { h: Number(hStr) || 0, m: Number(mStr) || 0 };
  }

  private isTimeOvernight(startTime: string, endTime: string): boolean {
    const s = this.parseHhMm(startTime);
    const e = this.parseHhMm(endTime);
    return e.h * 60 + e.m <= s.h * 60 + s.m;
  }

  // --- Shift Templates (Custom Jam Masuk & Jam Keluar) ---
  findShifts() {
    return this.prisma.shiftTemplate.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
  }

  async createShift(dto: CreateShiftTemplateDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.shiftTemplate.findUnique({ where: { code } });
    if (exists && exists.isActive) {
      throw new ConflictException(`Shift code ${code} already exists`);
    }

    const isOvernight =
      dto.isOvernight !== undefined
        ? dto.isOvernight
        : this.isTimeOvernight(dto.startTime, dto.endTime);

    const shift = exists
      ? await this.prisma.shiftTemplate.update({
          where: { id: exists.id },
          data: {
            name: dto.name.trim(),
            startTime: dto.startTime,
            endTime: dto.endTime,
            breakMinutes: dto.breakMinutes ?? 60,
            isOvernight,
            isActive: true,
          },
        })
      : await this.prisma.shiftTemplate.create({
          data: {
            code,
            name: dto.name.trim(),
            startTime: dto.startTime,
            endTime: dto.endTime,
            breakMinutes: dto.breakMinutes ?? 60,
            isOvernight,
          },
        });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'ShiftTemplate',
      entityId: shift.id,
      actorId,
      metadata: {
        operation: exists ? 'REACTIVATE_SHIFT' : 'CREATE_SHIFT',
        code: shift.code,
        startTime: shift.startTime,
        endTime: shift.endTime,
        breakMinutes: shift.breakMinutes,
        isOvernight: shift.isOvernight,
      },
      ipAddress,
    });
    return shift;
  }

  async updateShift(
    id: string,
    dto: UpdateShiftTemplateDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.shiftTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Shift template not found');

    const nextStart = dto.startTime ?? existing.startTime;
    const nextEnd = dto.endTime ?? existing.endTime;
    const nextOvernight =
      dto.isOvernight !== undefined
        ? dto.isOvernight
        : dto.startTime !== undefined || dto.endTime !== undefined
          ? this.isTimeOvernight(nextStart, nextEnd)
          : existing.isOvernight;

    const updated = await this.prisma.shiftTemplate.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        startTime: nextStart,
        endTime: nextEnd,
        ...(dto.breakMinutes !== undefined ? { breakMinutes: dto.breakMinutes } : {}),
        isOvernight: nextOvernight,
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'ShiftTemplate',
      entityId: updated.id,
      actorId,
      metadata: {
        operation: 'UPDATE_SHIFT',
        code: updated.code,
        startTime: updated.startTime,
        endTime: updated.endTime,
        breakMinutes: updated.breakMinutes,
        isOvernight: updated.isOvernight,
      },
      ipAddress,
    });
    return updated;
  }

  async deactivateShift(id: string, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.shiftTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Shift template not found');

    await this.prisma.shiftTemplate.update({
      where: { id },
      data: { isActive: false },
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'ShiftTemplate',
      entityId: id,
      actorId,
      metadata: { operation: 'DEACTIVATE_SHIFT', code: existing.code },
      ipAddress,
    });
    return { ok: true };
  }

  private parseWeeklyShiftPlan(raw: Prisma.JsonValue | null | undefined): WeeklyShiftSlotDto[] {
    if (!Array.isArray(raw)) return [];
    const parsed: WeeklyShiftSlotDto[] = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const weekIndex = Number(obj.weekIndex);
      const dayType = obj.dayType;
      if (
        !Number.isFinite(weekIndex) ||
        weekIndex < 1 ||
        (dayType !== 'WORK' && dayType !== 'OFF' && dayType !== 'ROSTER_LEAVE')
      ) {
        continue;
      }
      parsed.push({
        weekIndex,
        dayType,
        shiftCode: typeof obj.shiftCode === 'string' && obj.shiftCode ? obj.shiftCode : null,
        label: typeof obj.label === 'string' ? obj.label : undefined,
      });
    }
    return parsed.sort((a, b) => a.weekIndex - b.weekIndex);
  }

  // --- Work & Leave Cycle Patterns (including Custom Manual Cycles, 90-Day Weekly Rotations & Non-Staff Office) ---
  findPatterns() {
    return this.prisma.workCyclePattern.findMany({
      where: { isActive: true },
      orderBy: [{ scheduleCategory: 'asc' }, { isCustom: 'asc' }, { code: 'asc' }],
    });
  }

  async createPattern(dto: CreateWorkCyclePatternDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.workCyclePattern.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Work cycle code ${code} already exists`);

    const scheduleCategory = dto.scheduleCategory ?? ScheduleCategory.FIELD_SHIFT;
    const periodDays = dto.periodDays ?? 30;
    const officeWorkWeekdays =
      dto.officeWorkWeekdays && dto.officeWorkWeekdays.length > 0
        ? Array.from(new Set(dto.officeWorkWeekdays)).sort((a, b) => a - b)
        : scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
          ? [1, 2, 3, 4, 5, 6]
          : [1, 2, 3, 4, 5];

    const weeklyShiftPlanJson =
      dto.weeklyShiftPlan && dto.weeklyShiftPlan.length > 0
        ? (dto.weeklyShiftPlan.map((slot) => ({
            weekIndex: slot.weekIndex,
            dayType: slot.dayType,
            shiftCode: slot.shiftCode ?? null,
            ...(slot.label ? { label: slot.label.trim() } : {}),
          })) as Prisma.InputJsonValue)
        : Prisma.JsonNull;

    const pattern = await this.prisma.workCyclePattern.create({
      data: {
        code,
        name: dto.name.trim(),
        scheduleCategory,
        periodDays,
        workDays: dto.workDays,
        offDays: dto.offDays,
        leaveCycleWorkDays: dto.leaveCycleWorkDays ?? 0,
        leaveCycleOffDays: dto.leaveCycleOffDays ?? 0,
        weeklyShiftPlan: weeklyShiftPlanJson,
        officeWorkWeekdays,
        isCustom: dto.isCustom ?? true,
        description: dto.description?.trim() || null,
      },
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'WorkCyclePattern',
      entityId: pattern.id,
      actorId,
      metadata: {
        code: pattern.code,
        scheduleCategory: pattern.scheduleCategory,
        periodDays: pattern.periodDays,
        workDays: pattern.workDays,
        offDays: pattern.offDays,
        weeklyWeeksConfigured: dto.weeklyShiftPlan?.length ?? 0,
      },
      ipAddress,
    });
    return pattern;
  }

  // --- Custom Closing / Cutoff Periods (Periode Tutup Buku) ---
  findPeriods() {
    return this.prisma.rosterPeriod.findMany({
      orderBy: [{ isDefault: 'desc' }, { startDate: 'desc' }],
    });
  }

  async createPeriod(dto: CreateRosterPeriodDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.rosterPeriod.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Roster period code ${code} already exists`);

    const startDate = this.toUtcMidnight(dto.startDate);
    const endDate = this.toUtcMidnight(dto.endDate);
    if (endDate < startDate) {
      throw new BadRequestException('Period end date cannot be earlier than start date');
    }
    const spanDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86400_000) + 1;
    if (spanDays > 120) {
      throw new BadRequestException('Roster period cannot exceed 120 days');
    }

    const period = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.rosterPeriod.updateMany({ data: { isDefault: false } });
      }
      return tx.rosterPeriod.create({
        data: {
          code,
          name: dto.name.trim(),
          startDate,
          endDate,
          cutoffDay: dto.cutoffDay ?? endDate.getUTCDate(),
          isDefault: dto.isDefault ?? false,
          notes: dto.notes?.trim() || null,
        },
      });
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'RosterPeriod',
      entityId: period.id,
      actorId,
      metadata: {
        code: period.code,
        startDate: period.startDate.toISOString().slice(0, 10),
        endDate: period.endDate.toISOString().slice(0, 10),
        spanDays,
      },
      ipAddress,
    });
    return period;
  }

  async setPeriodClosed(
    periodId: string,
    dto: SetRosterPeriodClosedDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const canClose =
      actor.role === RoleCode.SUPER_ADMIN ||
      actor.role === RoleCode.ADMIN ||
      actor.permissions?.includes(PERMISSIONS.PAYROLL_ADMIN) ||
      actor.permissions?.includes(PERMISSIONS.WORKFORCE_APPROVE);
    const canReopen =
      actor.role === RoleCode.SUPER_ADMIN ||
      actor.role === RoleCode.ADMIN ||
      actor.permissions?.includes(PERMISSIONS.PAYROLL_ADMIN);

    if (dto.isClosed && !canClose) {
      throw new ForbiddenException(
        'Hanya Supervisor, Admin HR, atau Super Admin yang dapat mengunci periode tutup buku.',
      );
    }
    if (!dto.isClosed && !canReopen) {
      throw new ForbiddenException(
        'Hanya Admin HR atau Super Admin yang dapat membuka kembali periode tutup buku yang sudah dikunci.',
      );
    }

    const existing = await this.prisma.rosterPeriod.findUnique({ where: { id: periodId } });
    if (!existing) throw new NotFoundException('Roster period not found');

    const updated = await this.prisma.rosterPeriod.update({
      where: { id: periodId },
      data: { isClosed: dto.isClosed },
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'RosterPeriod',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        operation: dto.isClosed ? 'PERIOD_CLOSED' : 'PERIOD_REOPENED',
        code: updated.code,
        name: updated.name,
        isClosed: updated.isClosed,
      },
      ipAddress,
    });
    return updated;
  }

  async bulkUpsertOverrides(
    dto: BulkRosterOverrideDto,
    actorId: string,
    ipAddress?: string,
  ) {
    if (!dto.dates || dto.dates.length === 0) {
      throw new BadRequestException('At least one date must be selected');
    }
    if (dto.dates.length > 120) {
      throw new BadRequestException('Cannot update more than 120 dates in a single batch');
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { rosterAssignment: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const normalizedDates = Array.from(
      new Set(dto.dates.map((d) => this.toUtcMidnight(d).toISOString())),
    ).map((iso) => new Date(iso));

    await this.assertDatesNotInClosedPeriod(normalizedDates);

    if (dto.clear) {
      const deleted = await this.prisma.employeeRosterOverride.deleteMany({
        where: {
          employeeId: dto.employeeId,
          workDate: { in: normalizedDates },
        },
      });
      await this.audit.record({
        action: AuditAction.WORKFORCE_ROSTER_UPDATED,
        entityType: 'EmployeeRosterOverride',
        entityId: employee.id,
        actorId,
        metadata: {
          operation: 'CLEAR_OVERRIDES',
          employeeCode: employee.employeeCode,
          datesCount: normalizedDates.length,
          deletedCount: deleted.count,
        },
        ipAddress,
      });
      return { ok: true, cleared: deleted.count };
    }

    const dayType = dto.dayType ?? 'WORK';
    let shiftTemplateId: string | null = null;
    if ((dayType === 'WORK' || dayType === 'NS' || dayType === 'LS') && dto.shiftTemplateId) {
      const shift = await this.prisma.shiftTemplate.findUnique({
        where: { id: dto.shiftTemplateId },
      });
      if (!shift) throw new NotFoundException('Shift template not found');
      shiftTemplateId = shift.id;
    } else if (dayType === 'NS') {
      const ns = await this.prisma.shiftTemplate.findUnique({ where: { code: 'SHIFT_MALAM' } });
      shiftTemplateId = ns?.id ?? null;
    } else if (dayType === 'LS') {
      const ls = await this.prisma.shiftTemplate.findUnique({ where: { code: 'LONG_SHIFT' } });
      shiftTemplateId = ls?.id ?? null;
    }

    const fixedOffs = employee.rosterAssignment?.fixedOffWeekdays ?? [];
    const respectFixedOff = dto.respectFixedOff === true && (dayType === 'WORK' || dayType === 'NS');

    await this.prisma.$transaction(
      normalizedDates.map((workDate) => {
        const isFixedOff = respectFixedOff && fixedOffs.includes(workDate.getUTCDay());
        const effectiveType = isFixedOff ? 'OFF' : dayType;
        const effectiveShiftId = isFixedOff ? null : shiftTemplateId;
        return this.prisma.employeeRosterOverride.upsert({
          where: {
            employeeId_workDate: {
              employeeId: dto.employeeId,
              workDate,
            },
          },
          update: {
            dayType: effectiveType,
            shiftTemplateId: effectiveShiftId,
            notes: dto.notes?.trim() || null,
          },
          create: {
            employeeId: dto.employeeId,
            workDate,
            dayType: effectiveType,
            shiftTemplateId: effectiveShiftId,
            notes: dto.notes?.trim() || null,
          },
        });
      }),
    );

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'EmployeeRosterOverride',
      entityId: employee.id,
      actorId,
      metadata: {
        operation: 'BULK_UPSERT',
        employeeCode: employee.employeeCode,
        dayType,
        shiftTemplateId,
        respectFixedOff,
        datesCount: normalizedDates.length,
      },
      ipAddress,
    });

    return { ok: true, updatedCount: normalizedDates.length };
  }

  // --- 2-Way KIMPER Sync (Roster KIMPER Checklist <-> Training Matrix HSE-KIMPER) ---
  async toggleKimper(dto: ToggleKimperDto, actorId: string, ipAddress?: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    let kimperCatalog = await this.prisma.trainingCatalog.findUnique({
      where: { code: 'HSE-KIMPER' },
    });
    if (!kimperCatalog) {
      kimperCatalog = await this.prisma.trainingCatalog.create({
        data: {
          code: 'HSE-KIMPER',
          name: 'Mine Permit & Induction (KIMPER)',
          category: TrainingCategory.PERMIT,
          validityMonths: 12,
          isMandatory: true,
        },
      });
    }

    const now = new Date();

    if (dto.active) {
      const months = dto.validityMonths ?? (kimperCatalog.validityMonths || 12);
      const expiresAt = new Date(now);
      expiresAt.setUTCMonth(expiresAt.getUTCMonth() + months);

      const record = await this.prisma.employeeTrainingRecord.create({
        data: {
          employeeId: employee.id,
          trainingId: kimperCatalog.id,
          completedAt: now,
          expiresAt,
          certificateNo:
            dto.certificateNo?.trim() ||
            `KMP-${now.getUTCFullYear()}-${employee.employeeCode}`,
          provider: 'Roster KIMPER Sync',
          score: 100,
          notes: 'Activated & synced via Workforce Roster KIMPER checklist',
        },
      });

      await this.audit.record({
        action: AuditAction.TRAINING_RECORDED,
        entityType: 'EmployeeTrainingRecord',
        entityId: record.id,
        actorId,
        metadata: {
          operation: 'KIMPER_SYNC_ACTIVATE',
          employeeCode: employee.employeeCode,
          expiresAt: expiresAt.toISOString().slice(0, 10),
        },
        ipAddress,
      });

      return { ok: true, active: true, recordId: record.id, expiresAt };
    }

    // Deactivate: expire any currently valid HSE-KIMPER records for this employee
    const yesterday = new Date(now.getTime() - 86400_000);
    const updated = await this.prisma.employeeTrainingRecord.updateMany({
      where: {
        employeeId: employee.id,
        trainingId: kimperCatalog.id,
        OR: [{ expiresAt: null }, { expiresAt: { gte: now } }],
      },
      data: {
        expiresAt: yesterday,
        notes: 'Deactivated via Workforce Roster KIMPER checklist',
      },
    });

    await this.audit.record({
      action: AuditAction.TRAINING_RECORDED,
      entityType: 'EmployeeTrainingRecord',
      entityId: employee.id,
      actorId,
      metadata: {
        operation: 'KIMPER_SYNC_DEACTIVATE',
        employeeCode: employee.employeeCode,
        expiredRecords: updated.count,
      },
      ipAddress,
    });

    return { ok: true, active: false, expiredRecords: updated.count };
  }

  private inferRosterGroup(
    positionTitle?: string | null,
    scheduleCategory?: ScheduleCategory,
  ): RosterPositionGroup {
    if (
      scheduleCategory === ScheduleCategory.STAFF_OFFICE ||
      scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
    ) {
      return RosterPositionGroup.OFFICE;
    }
    const title = (positionTitle || '').toUpperCase();
    if (title.includes('SUPERVISOR') || title.includes('SPV') || title.includes('DIRECTOR')) {
      return RosterPositionGroup.SPV;
    }
    if (title.includes('FOREMAN') || title.includes('LEADER')) {
      return RosterPositionGroup.FM;
    }
    return RosterPositionGroup.NST;
  }

  // --- Roster Assignment & Dynamic Calendar ---
  async assignRoster(dto: AssignRosterDto, actorId: string, ipAddress?: string) {
    const [employee, pattern, shift] = await Promise.all([
      this.prisma.employee.findUnique({
        where: { id: dto.employeeId },
        include: { position: { select: { title: true } } },
      }),
      this.prisma.workCyclePattern.findUnique({ where: { id: dto.patternId } }),
      this.prisma.shiftTemplate.findUnique({ where: { id: dto.shiftTemplateId } }),
    ]);

    if (!employee) throw new NotFoundException('Employee not found');
    if (!pattern) throw new NotFoundException('Work cycle pattern not found');
    if (!shift) throw new NotFoundException('Shift template not found');

    const effectiveStartDate = this.toUtcMidnight(dto.effectiveStartDate);
    const weeklySlots = this.parseWeeklyShiftPlan(pattern.weeklyShiftPlan);
    const resolvedGroup =
      dto.rosterGroup ??
      this.inferRosterGroup(employee.position?.title, pattern.scheduleCategory);

    const defaultMaxOnSite =
      resolvedGroup === RosterPositionGroup.SPV || resolvedGroup === RosterPositionGroup.FM
        ? 60
        : 90;
    const maxOnSiteDays =
      dto.maxOnSiteDays ??
      (pattern.leaveCycleWorkDays > 0 ? pattern.leaveCycleWorkDays : defaultMaxOnSite);
    const rrDays =
      dto.rrDays ?? (pattern.leaveCycleOffDays > 0 ? pattern.leaveCycleOffDays : 14);
    const fixedOffWeekdays =
      dto.fixedOffWeekdays !== undefined
        ? Array.from(new Set(dto.fixedOffWeekdays)).sort((a, b) => a - b)
        : undefined;

    const patternSummary =
      pattern.scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
        ? `Non-Staff Office (${pattern.officeWorkWeekdays.length}d/w)`
        : pattern.scheduleCategory === ScheduleCategory.STAFF_OFFICE
          ? `Staff Office (${pattern.officeWorkWeekdays.length}d/w)`
          : `${resolvedGroup} ${maxOnSiteDays}:${rrDays} (${pattern.workDays}:${pattern.offDays})`;

    const assignment = await this.prisma.$transaction(async (tx) => {
      await tx.employee.update({
        where: { id: employee.id },
        data: {
          workPatternLabel: patternSummary,
          defaultShiftLabel: shift.code,
        },
      });

      return tx.employeeRosterAssignment.upsert({
        where: { employeeId: employee.id },
        update: {
          patternId: pattern.id,
          shiftTemplateId: shift.id,
          effectiveStartDate,
          cycleOffsetDays: dto.cycleOffsetDays ?? 0,
          rosterGroup: resolvedGroup,
          maxOnSiteDays,
          rrDays,
          ...(fixedOffWeekdays !== undefined ? { fixedOffWeekdays } : {}),
          ...(dto.useOtwDay !== undefined ? { useOtwDay: dto.useOtwDay } : {}),
          ...(dto.useOsDay !== undefined ? { useOsDay: dto.useOsDay } : {}),
          ...(dto.initialDayCounter !== undefined
            ? { initialDayCounter: dto.initialDayCounter }
            : {}),
          ...(dto.annualLeaveQuota !== undefined
            ? { annualLeaveQuota: dto.annualLeaveQuota }
            : {}),
        },
        create: {
          employeeId: employee.id,
          patternId: pattern.id,
          shiftTemplateId: shift.id,
          effectiveStartDate,
          cycleOffsetDays: dto.cycleOffsetDays ?? 0,
          annualLeaveQuota: dto.annualLeaveQuota ?? 12,
          rosterGroup: resolvedGroup,
          fixedOffWeekdays: fixedOffWeekdays ?? [],
          maxOnSiteDays,
          rrDays,
          useOtwDay:
            dto.useOtwDay ??
            (resolvedGroup === RosterPositionGroup.SPV ||
              resolvedGroup === RosterPositionGroup.FM),
          useOsDay: dto.useOsDay ?? false,
          initialDayCounter: dto.initialDayCounter ?? 1,
        },
        include: {
          employee: { select: { id: true, employeeCode: true, fullName: true } },
          pattern: true,
          shiftTemplate: true,
        },
      });
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'EmployeeRosterAssignment',
      entityId: assignment.id,
      actorId,
      metadata: {
        employeeCode: employee.employeeCode,
        rosterGroup: assignment.rosterGroup,
        maxOnSiteDays: assignment.maxOnSiteDays,
        rrDays: assignment.rrDays,
        fixedOffWeekdays: assignment.fixedOffWeekdays,
        patternCode: pattern.code,
        shiftCode: shift.code,
        weeklySlots: weeklySlots.length,
      },
      ipAddress,
    });

    return assignment;
  }

  async getRosterCalendar(params: {
    periodId?: string;
    from?: string;
    to?: string;
    days?: number;
    departmentId?: string;
    scheduleCategory?: string;
  }): Promise<RosterCalendarResponseDto> {
    let activePeriod: {
      id: string;
      code: string;
      name: string;
      startDate: Date;
      endDate: Date;
      cutoffDay: number;
      isClosed: boolean;
      isDefault: boolean;
      notes: string | null;
    } | null = null;

    if (params.periodId) {
      activePeriod = await this.prisma.rosterPeriod.findUnique({
        where: { id: params.periodId },
      });
    }

    let startDate: Date;
    let numDays: number;

    if (activePeriod) {
      startDate = this.toUtcMidnight(activePeriod.startDate);
      const pEnd = this.toUtcMidnight(activePeriod.endDate);
      numDays = Math.min(
        Math.max(Math.floor((pEnd.getTime() - startDate.getTime()) / 86400_000) + 1, 1),
        120,
      );
    } else if (params.from && params.to) {
      startDate = this.toUtcMidnight(params.from);
      const endTarget = this.toUtcMidnight(params.to);
      numDays = Math.min(
        Math.max(Math.floor((endTarget.getTime() - startDate.getTime()) / 86400_000) + 1, 1),
        120,
      );
    } else {
      startDate = this.toUtcMidnight(params.from);
      numDays = Math.min(Math.max(params.days ?? 14, 1), 120);
    }

    const endDate = new Date(startDate.getTime() + (numDays - 1) * 86400_000);

    const dates: string[] = [];
    for (let i = 0; i < numDays; i++) {
      const d = new Date(startDate.getTime() + i * 86400_000);
      dates.push(d.toISOString().slice(0, 10));
    }

    const weeks: RosterCalendarResponseDto['weeks'] = [];
    for (let i = 0; i < dates.length; i += 7) {
      const slice = dates.slice(i, i + 7);
      const weekIndex = Math.floor(i / 7) + 1;
      weeks.push({
        weekIndex,
        label: `W${weekIndex} (${slice[0].slice(5)} – ${slice[slice.length - 1].slice(5)})`,
        startDate: slice[0],
        endDate: slice[slice.length - 1],
        dates: slice,
      });
    }

    const [
      employees,
      approvedLeaves,
      onCalls,
      overrides,
      shiftTemplates,
      kimperRecords,
    ] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE] },
          ...(params.departmentId ? { departmentId: params.departmentId } : {}),
        },
        include: {
          department: { select: { name: true } },
          position: { select: { title: true } },
          rosterAssignment: {
            include: { pattern: true, shiftTemplate: true },
          },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      this.prisma.leaveRequest.findMany({
        where: {
          status: LeaveStatus.APPROVED,
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
      }),
      this.prisma.onCallSchedule.findMany({
        where: {
          isActive: true,
          startAt: { lte: new Date(endDate.getTime() + 86400_000) },
          endAt: { gte: startDate },
        },
      }),
      this.prisma.employeeRosterOverride.findMany({
        where: {
          workDate: { gte: startDate, lte: endDate },
        },
        include: { shiftTemplate: true },
      }),
      this.prisma.shiftTemplate.findMany({
        where: { isActive: true },
      }),
      this.prisma.employeeTrainingRecord.findMany({
        where: {
          training: { code: 'HSE-KIMPER' },
        },
        orderBy: { completedAt: 'desc' },
      }),
    ]);

    const shiftByCode = new Map(shiftTemplates.map((s) => [s.code, s]));
    const overrideMap = new Map(
      overrides.map((o) => [`${o.employeeId}:${o.workDate.toISOString().slice(0, 10)}`, o]),
    );

    // Map latest HSE-KIMPER record per employee (synced directly with Training Matrix!)
    const nowMs = Date.now();
    const kimperByEmp = new Map<
      string,
      {
        hasValidKimper: boolean;
        status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
        expiresAt: string | null;
      }
    >();
    for (const rec of kimperRecords) {
      if (kimperByEmp.has(rec.employeeId)) continue;
      if (!rec.expiresAt) {
        kimperByEmp.set(rec.employeeId, {
          hasValidKimper: true,
          status: 'VALID',
          expiresAt: null,
        });
      } else {
        const daysLeft = Math.floor((rec.expiresAt.getTime() - nowMs) / 86400_000);
        if (daysLeft < 0) {
          kimperByEmp.set(rec.employeeId, {
            hasValidKimper: false,
            status: 'EXPIRED',
            expiresAt: rec.expiresAt.toISOString(),
          });
        } else if (daysLeft <= 30) {
          kimperByEmp.set(rec.employeeId, {
            hasValidKimper: true,
            status: 'EXPIRING_SOON',
            expiresAt: rec.expiresAt.toISOString(),
          });
        } else {
          kimperByEmp.set(rec.employeeId, {
            hasValidKimper: true,
            status: 'VALID',
            expiresAt: rec.expiresAt.toISOString(),
          });
        }
      }
    }

    const GROUP_ORDER: Record<string, number> = {
      SPV: 0,
      FM: 1,
      NST: 2,
      OFFICE: 3,
    };

    const rows: RosterRowDto[] = employees
      .map((emp) => {
        const assign = emp.rosterAssignment;
        const pattern = assign?.pattern;
        const shift = assign?.shiftTemplate;
        const effStart = assign ? this.toUtcMidnight(assign.effectiveStartDate) : startDate;
        const offset = assign?.cycleOffsetDays ?? 0;
        const weeklyPlan = this.parseWeeklyShiftPlan(pattern?.weeklyShiftPlan);
        const scheduleCategory = (pattern?.scheduleCategory ??
          (emp.defaultShiftLabel === 'NON_STAFF_OFFICE'
            ? ScheduleCategory.NON_STAFF_OFFICE
            : emp.defaultShiftLabel === 'NON_SHIFT'
              ? ScheduleCategory.STAFF_OFFICE
              : ScheduleCategory.FIELD_SHIFT)) as unknown as SharedScheduleCategory;

        const rosterGroup = (assign?.rosterGroup ??
          this.inferRosterGroup(
            emp.position?.title,
            pattern?.scheduleCategory,
          )) as unknown as SharedRosterPositionGroup;

        const isOfficeSchedule =
          pattern?.scheduleCategory === ScheduleCategory.STAFF_OFFICE ||
          pattern?.scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE;

        const maxOnSiteDays =
          assign?.maxOnSiteDays ??
          (rosterGroup === SharedRosterPositionGroup.SPV ||
          rosterGroup === SharedRosterPositionGroup.FM
            ? 60
            : 90);
        const rrDays = isOfficeSchedule ? 0 : assign?.rrDays ?? 14;
        const useOtwDay = isOfficeSchedule ? false : assign?.useOtwDay ?? false;
        const useOsDay = isOfficeSchedule ? false : assign?.useOsDay ?? false;
        const fixedOffWeekdays = assign?.fixedOffWeekdays ?? [];
        const initialDayCounter = Math.max(1, assign?.initialDayCounter ?? 1);

        const kimperInfo = kimperByEmp.get(emp.id) ?? {
          hasValidKimper: false,
          status: 'NONE' as const,
          expiresAt: null,
        };

        const empLeaves = approvedLeaves.filter((l) => l.employeeId === emp.id);
        const empOnCalls = onCalls.filter((oc) => oc.employeeId === emp.id);

        const dayCells: RosterDayCellDto[] = dates.map((dateStr, idx) => {
          const weekIndex = Math.floor(idx / 7) + 1;
          const dayUtc = new Date(`${dateStr}T00:00:00.000Z`);
          const dayEndUtc = new Date(dayUtc.getTime() + 86399_000);
          const dow = dayUtc.getUTCDay();
          const isWeekend = dow === 0 || dow === 6;

          const isOnCall = empOnCalls.some(
            (oc) => oc.startAt <= dayEndUtc && oc.endAt >= dayUtc,
          );

          // Calculate continuous on-site day counter (1..60 SPV/FM, 1..90 NST) and macro travel/RR phase
          const diffDays = Math.floor((dayUtc.getTime() - effStart.getTime()) / 86400_000);
          const totalShifted = diffDays + offset + (initialDayCounter - 1);

          let macroPhase: 'ONSITE' | 'OTW' | 'ROSTER_LEAVE' | 'OS' = 'ONSITE';
          let computedDayCounter: number | null = null;
          let isCountdownAlert = false;

          if (!isOfficeSchedule && rrDays > 0) {
            const otwLen = useOtwDay ? 1 : 0;
            const osLen = useOsDay ? 1 : 0;
            const macroLen = maxOnSiteDays + otwLen + rrDays + osLen;
            const macroPos = ((totalShifted % macroLen) + macroLen) % macroLen;

            if (macroPos < maxOnSiteDays) {
              macroPhase = 'ONSITE';
              computedDayCounter = macroPos + 1;
              isCountdownAlert = computedDayCounter >= Math.max(1, maxOnSiteDays - 6);
            } else if (macroPos < maxOnSiteDays + otwLen) {
              macroPhase = 'OTW';
            } else if (macroPos < maxOnSiteDays + otwLen + rrDays) {
              macroPhase = 'ROSTER_LEAVE';
            } else {
              macroPhase = 'OS';
            }
          }

          // 1. Approved Leave Request takes top priority
          const matchingLeave = empLeaves.find((l) => {
            const ls = this.toUtcMidnight(l.startDate);
            const le = this.toUtcMidnight(l.endDate);
            return dayUtc >= ls && dayUtc <= le;
          });

          if (matchingLeave) {
            return {
              date: dateStr,
              weekIndex,
              dayType: 'LEAVE',
              shiftCode: null,
              shiftTime: null,
              dayCounter: null,
              isWeekend,
              isOnCall,
              leaveType: matchingLeave.leaveType as unknown as RosterDayCellDto['leaveType'],
            };
          }

          // 2. Explicit Per-Day / Per-Week Period Override (supports WORK/DS, NS, LS, OFF, OTW, ROSTER_LEAVE, OS)
          const override = overrideMap.get(`${emp.id}:${dateStr}`);
          if (override) {
            const validTypes: RosterCellDayType[] = [
              'WORK',
              'NS',
              'LS',
              'OFF',
              'OTW',
              'ROSTER_LEAVE',
              'OS',
            ];
            let ovType: RosterCellDayType = validTypes.includes(
              override.dayType as RosterCellDayType,
            )
              ? (override.dayType as RosterCellDayType)
              : 'WORK';

            const ovShift =
              override.shiftTemplate ??
              (ovType === 'NS'
                ? shiftByCode.get('SHIFT_MALAM')
                : ovType === 'LS'
                  ? shiftByCode.get('LONG_SHIFT')
                  : shift) ??
              null;

            // Backward compatibility: if override stored WORK with SHIFT_MALAM, treat as NS
            if (ovType === 'WORK' && ovShift?.isOvernight) {
              ovType = 'NS';
            }
            if (ovType === 'WORK' && ovShift?.code === 'LONG_SHIFT') {
              ovType = 'LS';
            }

            const isTravelOrRr =
              ovType === 'OTW' || ovType === 'ROSTER_LEAVE' || ovType === 'OS';

            return {
              date: dateStr,
              weekIndex,
              dayType: ovType,
              shiftCode:
                ovType === 'WORK' || ovType === 'NS' || ovType === 'LS'
                  ? ovShift?.code ?? (ovType === 'NS' ? 'SHIFT_MALAM' : ovType === 'LS' ? 'LONG_SHIFT' : 'SHIFT_PAGI')
                  : null,
              shiftTime:
                (ovType === 'WORK' || ovType === 'NS' || ovType === 'LS') && ovShift
                  ? `${ovShift.startTime}-${ovShift.endTime}`
                  : null,
              dayCounter: isTravelOrRr ? null : computedDayCounter,
              isCountdownAlert: !isTravelOrRr && ovType === 'WORK' && isCountdownAlert,
              isWeekend,
              isOnCall,
              isOverride: true,
              overrideNote: override.notes,
            };
          }

          // 3. Macro Travel / RR Phase (OTW -> RR -> OS -> resets to Day 1)
          if (macroPhase !== 'ONSITE') {
            return {
              date: dateStr,
              weekIndex,
              dayType: macroPhase,
              shiftCode: null,
              shiftTime: null,
              dayCounter: null,
              isWeekend,
              isOnCall,
            };
          }

          // 4. Fallback when employee has no pattern assignment
          if (!pattern || !shift) {
            const isWork = dow >= 1 && dow <= 5;
            return {
              date: dateStr,
              weekIndex,
              dayType: isWork ? 'WORK' : 'OFF',
              shiftCode: isWork ? emp.defaultShiftLabel || 'SHIFT_PAGI' : null,
              shiftTime: isWork ? '07:00-16:00' : null,
              dayCounter: computedDayCounter,
              isCountdownAlert: isWork && isCountdownAlert,
              isWeekend,
              isOnCall,
            };
          }

          // 5. Weekly Rotation Slot (e.g., 90-day 2W Pagi / 2W Malam)
          let activeWeekSlot: WeeklyShiftSlotDto | null = null;
          if (weeklyPlan.length > 0) {
            const totalPlanDays = Math.max(
              pattern.periodDays || weeklyPlan.length * 7,
              weeklyPlan.length * 7,
            );
            const planPos = ((totalShifted % totalPlanDays) + totalPlanDays) % totalPlanDays;
            const slotIdx = Math.floor(planPos / 7) % weeklyPlan.length;
            activeWeekSlot = weeklyPlan[slotIdx] ?? null;
          }

          if (activeWeekSlot?.dayType === 'ROSTER_LEAVE') {
            return {
              date: dateStr,
              weekIndex,
              dayType: 'ROSTER_LEAVE',
              shiftCode: null,
              shiftTime: null,
              dayCounter: null,
              isWeekend,
              isOnCall,
            };
          }
          if (activeWeekSlot?.dayType === 'OFF') {
            return {
              date: dateStr,
              weekIndex,
              dayType: 'OFF',
              shiftCode: null,
              shiftTime: null,
              dayCounter: computedDayCounter,
              isWeekend,
              isOnCall,
            };
          }

          // 6. Fixed Weekly Off-Day (applies consistently across both DS and NS weeks!)
          if (fixedOffWeekdays.length > 0 && fixedOffWeekdays.includes(dow)) {
            return {
              date: dateStr,
              weekIndex,
              dayType: 'OFF',
              shiftCode: null,
              shiftTime: null,
              dayCounter: computedDayCounter,
              isWeekend,
              isOnCall,
            };
          }

          // 7. Resolve WORK vs OFF for Staff/Non-Staff Office or Field cycle (when no fixedOffWeekdays)
          let isWork = true;
          if (isOfficeSchedule) {
            const allowedDays =
              pattern.officeWorkWeekdays && pattern.officeWorkWeekdays.length > 0
                ? pattern.officeWorkWeekdays
                : [1, 2, 3, 4, 5];
            isWork = allowedDays.includes(dow);
          } else if (fixedOffWeekdays.length === 0) {
            const cycleLen = Math.max(1, pattern.workDays + pattern.offDays);
            const pos = ((totalShifted % cycleLen) + cycleLen) % cycleLen;
            isWork = pos < pattern.workDays;
          }

          if (!isWork) {
            return {
              date: dateStr,
              weekIndex,
              dayType: 'OFF',
              shiftCode: null,
              shiftTime: null,
              dayCounter: computedDayCounter,
              isWeekend,
              isOnCall,
            };
          }

          const resolvedShift =
            (activeWeekSlot?.shiftCode ? shiftByCode.get(activeWeekSlot.shiftCode) : null) ??
            shift;
          const resolvedType: RosterCellDayType = resolvedShift.isOvernight
            ? 'NS'
            : resolvedShift.code === 'LONG_SHIFT'
              ? 'LS'
              : 'WORK';

          return {
            date: dateStr,
            weekIndex,
            dayType: resolvedType,
            shiftCode: resolvedShift.code,
            shiftTime: `${resolvedShift.startTime}-${resolvedShift.endTime}`,
            dayCounter: computedDayCounter,
            isCountdownAlert: resolvedType === 'WORK' && isCountdownAlert,
            isWeekend,
            isOnCall,
          };
        });

        // Fatigue Guard: flag NS -> WORK/LS direct transition without OFF day
        for (let i = 1; i < dayCells.length; i++) {
          if (
            dayCells[i - 1].dayType === 'NS' &&
            (dayCells[i].dayType === 'WORK' || dayCells[i].dayType === 'LS')
          ) {
            dayCells[i].isFatigueWarning = true;
          }
        }

        const baseLabel = pattern
          ? pattern.scheduleCategory === ScheduleCategory.NON_STAFF_OFFICE
            ? `Non-Staff Office (${pattern.officeWorkWeekdays.length}d/w)`
            : pattern.scheduleCategory === ScheduleCategory.STAFF_OFFICE
              ? `Staff Office (${pattern.officeWorkWeekdays.length}d/w)`
              : `${maxOnSiteDays}:${rrDays} · ${pattern.workDays}:${pattern.offDays}${weeklyPlan.length > 0 ? ' (Rot)' : ''}`
          : emp.workPatternLabel || '5:2';

        return {
          employeeId: emp.id,
          employeeCode: emp.employeeCode,
          fullName: emp.fullName,
          departmentName: emp.department?.name ?? null,
          positionTitle: emp.position?.title ?? null,
          rosterGroup,
          hasValidKimper: kimperInfo.hasValidKimper,
          kimperStatus: kimperInfo.status,
          kimperExpiresAt: kimperInfo.expiresAt,
          scheduleCategory,
          patternCode: pattern?.code ?? null,
          patternLabel: baseLabel,
          periodDays: pattern?.periodDays ?? 30,
          maxOnSiteDays,
          rrDays,
          useOtwDay,
          useOsDay,
          fixedOffWeekdays,
          hasWeeklyRotation: weeklyPlan.length > 0,
          shiftCode: shift?.code ?? emp.defaultShiftLabel ?? null,
          days: dayCells,
        };
      })
      .filter((row) =>
        params.scheduleCategory && params.scheduleCategory !== 'ALL'
          ? row.scheduleCategory === params.scheduleCategory
          : true,
      )
      .sort((a, b) => {
        const ga = GROUP_ORDER[a.rosterGroup] ?? 9;
        const gb = GROUP_ORDER[b.rosterGroup] ?? 9;
        if (ga !== gb) return ga - gb;
        return a.employeeCode.localeCompare(b.employeeCode);
      });

    // Compute Daily Manpower Coverage Matrix (Day Shift & Night Shift: SPV, FM, NST, KIMPER, PENGAWAS)
    let coverageAlertsCount = 0;
    const coverage: RosterDailyCoverageDto[] = dates.map((dateStr, idx) => {
      const dow = new Date(`${dateStr}T00:00:00.000Z`).getUTCDay();
      const isWeekend = dow === 0 || dow === 6;

      const dayShift = { total: 0, spv: 0, fm: 0, nst: 0, office: 0, kimper: 0, lsCount: 0 };
      const nightShift = { total: 0, spv: 0, fm: 0, nst: 0, kimper: 0, pengawas: 0 };

      for (const row of rows) {
        const cell = row.days[idx];
        if (!cell) continue;

        if (cell.dayType === 'WORK' || cell.dayType === 'LS') {
          dayShift.total += 1;
          if (cell.dayType === 'LS') dayShift.lsCount += 1;
          if (row.rosterGroup === SharedRosterPositionGroup.SPV) dayShift.spv += 1;
          else if (row.rosterGroup === SharedRosterPositionGroup.FM) dayShift.fm += 1;
          else if (row.rosterGroup === SharedRosterPositionGroup.NST) dayShift.nst += 1;
          else dayShift.office += 1;
          if (row.hasValidKimper) dayShift.kimper += 1;
        } else if (cell.dayType === 'NS') {
          nightShift.total += 1;
          if (row.rosterGroup === SharedRosterPositionGroup.SPV) {
            nightShift.spv += 1;
            nightShift.pengawas += 1;
          } else if (row.rosterGroup === SharedRosterPositionGroup.FM) {
            nightShift.fm += 1;
            nightShift.pengawas += 1;
          } else if (row.rosterGroup === SharedRosterPositionGroup.NST) {
            nightShift.nst += 1;
          }
          if (row.hasValidKimper) nightShift.kimper += 1;
        }
      }

      const alerts: string[] = [];
      if (nightShift.total > 0 && nightShift.pengawas === 0) {
        alerts.push('Night Shift: PENGAWAS = 0');
      }
      if (nightShift.total > 0 && nightShift.kimper === 0) {
        alerts.push('Night Shift: KIMPER = 0');
      }
      if (dayShift.total > 0 && dayShift.spv + dayShift.fm === 0) {
        alerts.push('Day Shift: PENGAWAS = 0');
      }
      if (dayShift.total > 0 && dayShift.kimper === 0) {
        alerts.push('Day Shift: KIMPER = 0');
      }
      coverageAlertsCount += alerts.length;

      return {
        date: dateStr,
        isWeekend,
        dayShift,
        nightShift,
        alerts,
      };
    });

    return {
      from: dates[0],
      to: dates[dates.length - 1],
      totalDays: dates.length,
      period: activePeriod
        ? {
            id: activePeriod.id,
            code: activePeriod.code,
            name: activePeriod.name,
            startDate: activePeriod.startDate.toISOString(),
            endDate: activePeriod.endDate.toISOString(),
            cutoffDay: activePeriod.cutoffDay,
            isClosed: activePeriod.isClosed,
            isDefault: activePeriod.isDefault,
            notes: activePeriod.notes,
          }
        : null,
      dates,
      weeks,
      rows,
      coverage,
      coverageAlertsCount,
    };
  }

  // --- Leave Requests ---
  findLeaves() {
    return this.prisma.leaveRequest.findMany({
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
        approver: { select: { id: true, email: true, fullName: true, role: true } },
      },
      orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
    });
  }

  async createLeave(dto: CreateLeaveRequestDto, actor: AuthenticatedUser, ipAddress?: string) {
    const employeeId = this.resolveSelfServiceEmployeeId(
      dto.employeeId,
      actor,
      'leave request',
    );

    const startDate = this.toUtcMidnight(dto.startDate);
    const endDate = this.toUtcMidnight(dto.endDate);
    if (endDate < startDate) {
      throw new BadRequestException('End date cannot be earlier than start date');
    }

    const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86400_000) + 1;

    const req = await this.prisma.leaveRequest.create({
      data: {
        employeeId,
        leaveType: dto.leaveType,
        startDate,
        endDate,
        totalDays,
        reason: dto.reason.trim(),
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
        approver: { select: { id: true, email: true, fullName: true, role: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.LEAVE_REQUESTED,
      entityType: 'LeaveRequest',
      entityId: req.id,
      actorId: actor.id,
      metadata: {
        employeeCode: req.employee.employeeCode,
        leaveType: req.leaveType,
        totalDays: req.totalDays,
      },
      ipAddress,
    });
    return req;
  }

  async decideLeave(
    id: string,
    dto: DecideLeaveRequestDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    if (dto.status === LeaveStatus.PENDING) {
      throw new BadRequestException('Decision must be APPROVED or REJECTED');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.leaveRequest.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Leave request not found');
      if (existing.status !== LeaveStatus.PENDING) {
        throw new BadRequestException(
          `Leave request has already been decided (${existing.status})`,
        );
      }
      if (dto.status === LeaveStatus.APPROVED) {
        await this.assertRangeNotInClosedPeriod(existing.startDate, existing.endDate);
      }

      const claimed = await tx.leaveRequest.updateMany({
        where: { id, status: LeaveStatus.PENDING },
        data: {
          status: dto.status,
          approverId: actor.id,
          approvedAt: new Date(),
          decisionNote: dto.decisionNote?.trim() || null,
        },
      });
      if (claimed.count !== 1) {
        throw new ConflictException('Leave request was already processed concurrently');
      }

      return tx.leaveRequest.findUniqueOrThrow({
        where: { id },
        include: {
          employee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
          approver: { select: { id: true, email: true, fullName: true, role: true } },
        },
      });
    });

    await this.audit.record({
      action: AuditAction.LEAVE_DECIDED,
      entityType: 'LeaveRequest',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        employeeCode: updated.employee.employeeCode,
        status: updated.status,
        decisionNote: updated.decisionNote,
      },
      ipAddress,
    });
    return updated;
  }

  // --- Attendance (Jam Masuk / Jam Pulang & Foreman/SPV Verification) ---
  async findAttendance(params: { from?: string; to?: string; employeeId?: string }) {
    const fromDate = params.from
      ? this.toUtcMidnight(params.from)
      : new Date(this.toUtcMidnight().getTime() - 14 * 86400_000);
    const toDate = params.to ? this.toUtcMidnight(params.to) : this.toUtcMidnight();

    const rows = await this.prisma.attendanceLog.findMany({
      where: {
        workDate: { gte: fromDate, lte: toDate },
        ...(params.employeeId ? { employeeId: params.employeeId } : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
        verifiedBy: { select: { fullName: true } },
      },
      orderBy: [{ workDate: 'desc' }, { clockInAt: 'desc' }],
    });

    return rows.map((r) => ({
      ...r,
      verifiedByName: r.verifiedBy?.fullName ?? null,
    }));
  }

  private resolveOfflineClockTimestamp(clientTimestamp?: string): {
    effectiveNow: Date;
    offlineCaptured: boolean;
  } {
    const serverNow = new Date();
    if (!clientTimestamp) {
      return { effectiveNow: serverNow, offlineCaptured: false };
    }
    const parsed = new Date(clientTimestamp);
    if (Number.isNaN(parsed.getTime())) {
      return { effectiveNow: serverNow, offlineCaptured: false };
    }
    const maxFutureMs = 5 * 60_000; // allow at most 5m clock skew ahead
    const maxPastMs = 72 * 3_600_000; // allow offline pit capture up to 72h back
    const diffMs = serverNow.getTime() - parsed.getTime();
    if (diffMs < -maxFutureMs || diffMs > maxPastMs) {
      return { effectiveNow: serverNow, offlineCaptured: false };
    }
    return {
      effectiveNow: parsed,
      offlineCaptured: Math.abs(diffMs) > 60_000,
    };
  }

  async clockIn(dto: ClockActionDto, actor: AuthenticatedUser, ipAddress?: string) {
    const employeeId = this.resolveSelfServiceEmployeeId(
      dto.employeeId,
      actor,
      'clock-in',
    );

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { rosterAssignment: { include: { shiftTemplate: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const { effectiveNow: now, offlineCaptured } = this.resolveOfflineClockTimestamp(
      dto.clientTimestamp,
    );
    const workDate = this.toUtcMidnight(now);
    await this.assertDatesNotInClosedPeriod([workDate]);

    const existingToday = await this.prisma.attendanceLog.findUnique({
      where: { employeeId_workDate: { employeeId, workDate } },
      select: { id: true, clockInAt: true, isVerifiedBySpv: true },
    });
    if (existingToday?.isVerifiedBySpv) {
      throw new BadRequestException('Attendance for today has already been verified');
    }
    if (existingToday?.clockInAt) {
      throw new ConflictException('Employee has already clocked in today');
    }

    const todayOverride = await this.prisma.employeeRosterOverride.findUnique({
      where: { employeeId_workDate: { employeeId, workDate } },
      include: { shiftTemplate: true },
    });
    const shift = todayOverride?.shiftTemplate ?? employee.rosterAssignment?.shiftTemplate;
    const schedStart = shift?.startTime ?? '07:00';
    const schedEnd = shift?.endTime ?? '16:00';

    const expectedStart = siteLocalTimeToUtc(workDate, schedStart);
    const lateMinutes = Math.max(
      0,
      Math.round((now.getTime() - expectedStart.getTime()) / 60_000),
    );
    const status = lateMinutes > 10 ? AttendanceStatus.LATE : AttendanceStatus.PRESENT;

    const record = await this.prisma.attendanceLog.upsert({
      where: { employeeId_workDate: { employeeId, workDate } },
      update: {
        clockInAt: now,
        shiftCode: shift?.code ?? employee.defaultShiftLabel ?? 'SHIFT_PAGI',
        scheduledStart: schedStart,
        scheduledEnd: schedEnd,
        lateMinutes,
        status,
        clockInLat: dto.lat ?? null,
        clockInLng: dto.lng ?? null,
        notes: dto.notes?.trim() || null,
      },
      create: {
        employeeId,
        workDate,
        shiftCode: shift?.code ?? employee.defaultShiftLabel ?? 'SHIFT_PAGI',
        scheduledStart: schedStart,
        scheduledEnd: schedEnd,
        clockInAt: now,
        lateMinutes,
        status,
        clockInLat: dto.lat ?? null,
        clockInLng: dto.lng ?? null,
        notes: dto.notes?.trim() || null,
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
    });

    await this.audit.record({
      action: AuditAction.ATTENDANCE_LOGGED,
      entityType: 'AttendanceLog',
      entityId: record.id,
      actorId: actor.id,
      metadata: {
        type: 'CLOCK_IN',
        employeeCode: employee.employeeCode,
        lateMinutes,
        status,
        ...(offlineCaptured
          ? {
              offlineCaptured: true,
              clientTimestamp: now.toISOString(),
              syncedAt: new Date().toISOString(),
            }
          : {}),
      },
      ipAddress,
    });
    return record;
  }

  async clockOut(dto: ClockActionDto, actor: AuthenticatedUser, ipAddress?: string) {
    const employeeId = this.resolveSelfServiceEmployeeId(
      dto.employeeId,
      actor,
      'clock-out',
    );

    const { effectiveNow: now, offlineCaptured } = this.resolveOfflineClockTimestamp(
      dto.clientTimestamp,
    );
    const openWindowStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const existing = await this.prisma.attendanceLog.findFirst({
      where: {
        employeeId,
        clockInAt: { not: null, gte: openWindowStart },
        clockOutAt: null,
      },
      orderBy: { clockInAt: 'desc' },
      include: {
        employee: { include: { rosterAssignment: { include: { shiftTemplate: true } } } },
      },
    });

    if (!existing || !existing.clockInAt) {
      throw new BadRequestException('No open clock-in session found in the last 24 hours');
    }
    if (existing.isVerifiedBySpv) {
      throw new BadRequestException('This attendance record has already been verified');
    }
    await this.assertDatesNotInClosedPeriod([existing.workDate]);

    const shiftOverride = await this.prisma.employeeRosterOverride.findUnique({
      where: { employeeId_workDate: { employeeId, workDate: existing.workDate } },
      include: { shiftTemplate: true },
    });
    const shiftTemplate =
      shiftOverride?.shiftTemplate ?? existing.employee.rosterAssignment?.shiftTemplate;
    const breakMins = shiftTemplate?.breakMinutes ?? 60;
    const rawMins = Math.max(
      0,
      Math.round((now.getTime() - existing.clockInAt.getTime()) / 60_000),
    );
    const workedMinutes = rawMins > breakMins + 120 ? rawMins - breakMins : rawMins;
    const standardShiftMins = 480;
    const overtimeMinutes = Math.max(0, workedMinutes - standardShiftMins);

    const updated = await this.prisma.attendanceLog.update({
      where: { id: existing.id },
      data: {
        clockOutAt: now,
        workedMinutes,
        overtimeMinutes,
        ...(dto.notes ? { notes: dto.notes.trim() } : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
    });

    await this.audit.record({
      action: AuditAction.ATTENDANCE_LOGGED,
      entityType: 'AttendanceLog',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        type: 'CLOCK_OUT',
        employeeCode: existing.employee.employeeCode,
        workedMinutes,
        overtimeMinutes,
        ...(offlineCaptured
          ? {
              offlineCaptured: true,
              clientTimestamp: now.toISOString(),
              syncedAt: new Date().toISOString(),
            }
          : {}),
      },
      ipAddress,
    });
    return updated;
  }

  async recordManualAttendance(
    dto: ManualAttendanceDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
      include: { rosterAssignment: { include: { shiftTemplate: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const workDate = this.toUtcMidnight(dto.workDate);
    await this.assertDatesNotInClosedPeriod([workDate]);
    const shiftCode =
      dto.shiftCode ||
      employee.rosterAssignment?.shiftTemplate?.code ||
      employee.defaultShiftLabel ||
      null;
    const matchedShift = shiftCode
      ? await this.prisma.shiftTemplate.findUnique({ where: { code: shiftCode } })
      : null;

    const clockInAt = dto.clockInAt ? new Date(dto.clockInAt) : null;
    const clockOutAt = dto.clockOutAt ? new Date(dto.clockOutAt) : null;

    const breakMins = matchedShift?.breakMinutes ?? 60;
    let workedMinutes = dto.workedMinutes ?? 0;
    if (
      (dto.workedMinutes === undefined || dto.workedMinutes === 0) &&
      clockInAt &&
      clockOutAt &&
      clockOutAt > clockInAt
    ) {
      const raw = Math.round((clockOutAt.getTime() - clockInAt.getTime()) / 60_000);
      workedMinutes = raw > breakMins + 120 ? raw - breakMins : raw;
    }

    const record = await this.prisma.attendanceLog.upsert({
      where: { employeeId_workDate: { employeeId: dto.employeeId, workDate } },
      update: {
        shiftCode,
        scheduledStart: matchedShift?.startTime ?? null,
        scheduledEnd: matchedShift?.endTime ?? null,
        clockInAt,
        clockOutAt,
        status: dto.status,
        lateMinutes: dto.lateMinutes ?? 0,
        workedMinutes,
        overtimeMinutes: dto.overtimeMinutes ?? Math.max(0, workedMinutes - 480),
        notes: dto.notes?.trim() || null,
        ...(dto.verifyBySpv
          ? {
              isVerifiedBySpv: true,
              verifiedById: actorId,
              verifiedAt: new Date(),
              verifiedWorkHours:
                workedMinutes > 0 ? Math.round((workedMinutes / 60) * 2) / 2 : null,
            }
          : {}),
      },
      create: {
        employeeId: dto.employeeId,
        workDate,
        shiftCode,
        scheduledStart: matchedShift?.startTime ?? null,
        scheduledEnd: matchedShift?.endTime ?? null,
        clockInAt,
        clockOutAt,
        status: dto.status,
        lateMinutes: dto.lateMinutes ?? 0,
        workedMinutes,
        overtimeMinutes: dto.overtimeMinutes ?? Math.max(0, workedMinutes - 480),
        notes: dto.notes?.trim() || null,
        ...(dto.verifyBySpv
          ? {
              isVerifiedBySpv: true,
              verifiedById: actorId,
              verifiedAt: new Date(),
              verifiedWorkHours:
                workedMinutes > 0 ? Math.round((workedMinutes / 60) * 2) / 2 : null,
            }
          : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
    });

    await this.audit.record({
      action: AuditAction.ATTENDANCE_LOGGED,
      entityType: 'AttendanceLog',
      entityId: record.id,
      actorId,
      metadata: {
        type: 'MANUAL',
        employeeCode: employee.employeeCode,
        workDate: workDate.toISOString().slice(0, 10),
        shiftCode: record.shiftCode,
        clockInAt: record.clockInAt?.toISOString() ?? null,
        clockOutAt: record.clockOutAt?.toISOString() ?? null,
        status: record.status,
      },
      ipAddress,
    });
    return record;
  }

  async verifyAttendance(
    attendanceId: string,
    dto: VerifyAttendanceDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.attendanceLog.findUnique({
      where: { id: attendanceId },
      include: { employee: { select: { employeeCode: true, fullName: true } } },
    });
    if (!existing) throw new NotFoundException('Attendance log not found');
    await this.assertDatesNotInClosedPeriod([existing.workDate]);

    const cleanNote =
      typeof dto.verificationNote === 'string' && dto.verificationNote.trim()
        ? dto.verificationNote.trim()
        : null;

    const updated = await this.prisma.attendanceLog.update({
      where: { id: attendanceId },
      data: {
        isVerifiedBySpv: dto.verified,
        verifiedById: dto.verified ? actor.id : null,
        verifiedAt: dto.verified ? new Date() : null,
        verifiedWorkHours:
          dto.verified && dto.verifiedWorkHours !== undefined
            ? dto.verifiedWorkHours
            : dto.verified
              ? existing.verifiedWorkHours
              : null,
        verifiedOvertimeHrs:
          dto.verified && dto.verifiedOvertimeHrs !== undefined
            ? dto.verifiedOvertimeHrs
            : dto.verified
              ? existing.verifiedOvertimeHrs
              : null,
        verificationNote: dto.verified ? cleanNote : null,
        ...(dto.verified && dto.verifiedWorkHours !== undefined && dto.verifiedWorkHours !== null
          ? { workedMinutes: Math.round(dto.verifiedWorkHours * 60) }
          : {}),
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
        verifiedBy: { select: { fullName: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ATTENDANCE_LOGGED,
      entityType: 'AttendanceLog',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        type: dto.verified ? 'SPV_VERIFIED' : 'SPV_UNVERIFIED',
        employeeCode: existing.employee.employeeCode,
        workDate: existing.workDate.toISOString().slice(0, 10),
        verifiedWorkHours: updated.verifiedWorkHours,
        verifiedOvertimeHrs: updated.verifiedOvertimeHrs,
        verificationNote: updated.verificationNote,
      },
      ipAddress,
    });

    return {
      ...updated,
      verifiedByName: updated.verifiedBy?.fullName ?? null,
    };
  }

  // --- On-Call Schedules & Callouts ---
  findOnCallSchedules() {
    return this.prisma.onCallSchedule.findMany({
      where: { isActive: true },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            phone: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
      orderBy: { startAt: 'asc' },
    });
  }

  async createOnCallSchedule(
    dto: CreateOnCallScheduleDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    if (endAt <= startAt) {
      throw new BadRequestException('On-call end time must be after start time');
    }

    const sched = await this.prisma.onCallSchedule.create({
      data: {
        employeeId: dto.employeeId,
        startAt,
        endAt,
        scopeArea: dto.scopeArea.trim(),
        priorityLevel: dto.priorityLevel?.trim().toUpperCase() || 'PRIMARY',
        notes: dto.notes?.trim() || null,
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            phone: true,
            department: { select: { name: true } },
            position: { select: { title: true } },
          },
        },
      },
    });

    await this.audit.record({
      action: AuditAction.ONCALL_UPDATED,
      entityType: 'OnCallSchedule',
      entityId: sched.id,
      actorId,
      metadata: {
        employeeCode: sched.employee.employeeCode,
        scopeArea: sched.scopeArea,
        priorityLevel: sched.priorityLevel,
      },
      ipAddress,
    });
    return sched;
  }

  async deleteOnCallSchedule(id: string, actorId: string, ipAddress?: string) {
    await this.prisma.onCallSchedule.update({
      where: { id },
      data: { isActive: false },
    });
    await this.audit.record({
      action: AuditAction.ONCALL_UPDATED,
      entityType: 'OnCallSchedule',
      entityId: id,
      actorId,
      metadata: { operation: 'DEACTIVATE' },
      ipAddress,
    });
    return { ok: true };
  }

  findOnCallCallouts() {
    return this.prisma.onCallCallout.findMany({
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        ticket: { select: { id: true, code: true, title: true } },
      },
      orderBy: { calledAt: 'desc' },
      take: 50,
    });
  }

  async createOnCallCallout(
    dto: CreateOnCallCalloutDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const calledAt = dto.calledAt ? new Date(dto.calledAt) : new Date();
    await this.assertDatesNotInClosedPeriod([this.toUtcMidnight(calledAt)]);
    const arrivedAt = dto.arrivedAt ? new Date(dto.arrivedAt) : null;
    const resolvedAt = dto.resolvedAt ? new Date(dto.resolvedAt) : null;

    const responseMinutes =
      dto.responseMinutes ??
      (arrivedAt && arrivedAt > calledAt
        ? Math.round((arrivedAt.getTime() - calledAt.getTime()) / 60_000)
        : 0);
    const durationMinutes =
      dto.durationMinutes ??
      (resolvedAt && arrivedAt && resolvedAt > arrivedAt
        ? Math.round((resolvedAt.getTime() - arrivedAt.getTime()) / 60_000)
        : 0);

    const callout = await this.prisma.onCallCallout.create({
      data: {
        employeeId: dto.employeeId,
        ticketId: dto.ticketId || null,
        calledAt,
        arrivedAt,
        resolvedAt,
        responseMinutes,
        durationMinutes,
        summary: dto.summary.trim(),
      },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true } },
        ticket: { select: { id: true, code: true, title: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ONCALL_UPDATED,
      entityType: 'OnCallCallout',
      entityId: callout.id,
      actorId,
      metadata: {
        employeeCode: callout.employee.employeeCode,
        responseMinutes: callout.responseMinutes,
        durationMinutes: callout.durationMinutes,
      },
      ipAddress,
    });
    return callout;
  }

  // --- Training Catalog & Compliance Matrix ---
  async createTrainingCatalog(
    dto: CreateTrainingCatalogDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.trainingCatalog.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Training code ${code} already exists`);

    const item = await this.prisma.trainingCatalog.create({
      data: {
        code,
        name: dto.name.trim(),
        category: dto.category,
        validityMonths: dto.validityMonths,
        isMandatory: dto.isMandatory ?? true,
      },
    });

    await this.audit.record({
      action: AuditAction.TRAINING_RECORDED,
      entityType: 'TrainingCatalog',
      entityId: item.id,
      actorId,
      metadata: { code: item.code, name: item.name, isMandatory: item.isMandatory },
      ipAddress,
    });
    return item;
  }

  async recordTraining(dto: RecordTrainingDto, actorId: string, ipAddress?: string) {
    const [employee, training] = await Promise.all([
      this.prisma.employee.findUnique({ where: { id: dto.employeeId } }),
      this.prisma.trainingCatalog.findUnique({ where: { id: dto.trainingId } }),
    ]);
    if (!employee) throw new NotFoundException('Employee not found');
    if (!training) throw new NotFoundException('Training program not found');

    const completedAt = new Date(dto.completedAt);
    let expiresAt: Date | null = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (!expiresAt && training.validityMonths > 0) {
      expiresAt = new Date(completedAt);
      expiresAt.setMonth(expiresAt.getMonth() + training.validityMonths);
    }

    const rec = await this.prisma.employeeTrainingRecord.create({
      data: {
        employeeId: employee.id,
        trainingId: training.id,
        completedAt,
        expiresAt,
        certificateNo: dto.certificateNo?.trim() || null,
        provider: dto.provider?.trim() || null,
        score: dto.score ?? null,
        notes: dto.notes?.trim() || null,
      },
      include: { training: true },
    });

    await this.audit.record({
      action: AuditAction.TRAINING_RECORDED,
      entityType: 'EmployeeTrainingRecord',
      entityId: rec.id,
      actorId,
      metadata: {
        employeeCode: employee.employeeCode,
        trainingCode: training.code,
        certificateNo: rec.certificateNo,
      },
      ipAddress,
    });
    return rec;
  }

  async getTrainingMatrix(departmentId?: string) {
    const [catalog, employees] = await Promise.all([
      this.prisma.trainingCatalog.findMany({
        where: { isActive: true },
        orderBy: [{ isMandatory: 'desc' }, { code: 'asc' }],
      }),
      this.prisma.employee.findMany({
        where: {
          employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE] },
          ...(departmentId ? { departmentId } : {}),
        },
        include: {
          department: { select: { name: true } },
          position: { select: { title: true } },
          trainingRecords: {
            orderBy: { completedAt: 'desc' },
          },
        },
        orderBy: { employeeCode: 'asc' },
      }),
    ]);

    const now = Date.now();
    const mandatoryIds = new Set(catalog.filter((c) => c.isMandatory).map((c) => c.id));

    let validCount = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;
    let missingMandatoryCount = 0;
    let mandatoryValidCount = 0;
    const totalMandatoryChecks = employees.length * mandatoryIds.size;

    const rows = employees.map((emp) => {
      const recordsByTrainingId: Record<
        string,
        {
          recordId: string;
          status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
          completedAt: string;
          expiresAt: string | null;
          certificateNo: string | null;
          daysUntilExpiry: number | null;
        }
      > = {};

      for (const rec of emp.trainingRecords) {
        if (recordsByTrainingId[rec.trainingId]) continue; // keep latest
        const daysUntilExpiry = rec.expiresAt
          ? Math.ceil((rec.expiresAt.getTime() - now) / 86400_000)
          : null;

        let status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' = 'VALID';
        if (daysUntilExpiry !== null && daysUntilExpiry < 0) {
          status = 'EXPIRED';
          expiredCount++;
        } else if (daysUntilExpiry !== null && daysUntilExpiry <= 30) {
          status = 'EXPIRING_SOON';
          expiringSoonCount++;
        } else {
          validCount++;
        }

        recordsByTrainingId[rec.trainingId] = {
          recordId: rec.id,
          status,
          completedAt: rec.completedAt.toISOString(),
          expiresAt: rec.expiresAt ? rec.expiresAt.toISOString() : null,
          certificateNo: rec.certificateNo,
          daysUntilExpiry,
        };
      }

      let empMandatoryValid = 0;
      for (const mId of mandatoryIds) {
        const entry = recordsByTrainingId[mId];
        if (!entry) {
          missingMandatoryCount++;
        } else if (entry.status !== 'EXPIRED') {
          empMandatoryValid++;
          mandatoryValidCount++;
        }
      }

      const compliancePct =
        mandatoryIds.size > 0
          ? Math.round((empMandatoryValid / mandatoryIds.size) * 100)
          : 100;

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        departmentName: emp.department?.name ?? null,
        positionTitle: emp.position?.title ?? null,
        compliancePct,
        recordsByTrainingId,
      };
    });

    const complianceRatePct =
      totalMandatoryChecks > 0
        ? Math.round((mandatoryValidCount / totalMandatoryChecks) * 100)
        : 100;

    return {
      catalog,
      summary: {
        totalMandatoryChecks,
        validCount,
        expiringSoonCount,
        expiredCount,
        missingMandatoryCount,
        complianceRatePct,
      },
      rows,
    };
  }
}
