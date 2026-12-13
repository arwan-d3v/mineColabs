import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  AuditAction,
  EmploymentStatus,
  LeaveStatus,
} from '@prisma/client';
import { RosterDayCellDto, RosterRowDto } from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  AssignRosterDto,
  ClockActionDto,
  CreateLeaveRequestDto,
  CreateOnCallCalloutDto,
  CreateOnCallScheduleDto,
  CreateShiftTemplateDto,
  CreateTrainingCatalogDto,
  CreateWorkCyclePatternDto,
  DecideLeaveRequestDto,
  ManualAttendanceDto,
  RecordTrainingDto,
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
    const d = dateInput ? new Date(dateInput) : new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  private parseHhMm(hhmm: string): { h: number; m: number } {
    const [hStr, mStr] = hhmm.split(':');
    return { h: Number(hStr) || 0, m: Number(mStr) || 0 };
  }

  // --- Shift Templates ---
  findShifts() {
    return this.prisma.shiftTemplate.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
    });
  }

  async createShift(dto: CreateShiftTemplateDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.shiftTemplate.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Shift code ${code} already exists`);

    const shift = await this.prisma.shiftTemplate.create({
      data: {
        code,
        name: dto.name.trim(),
        startTime: dto.startTime,
        endTime: dto.endTime,
        breakMinutes: dto.breakMinutes ?? 60,
        isOvernight: dto.isOvernight ?? false,
      },
    });

    await this.audit.record({
      action: AuditAction.WORKFORCE_ROSTER_UPDATED,
      entityType: 'ShiftTemplate',
      entityId: shift.id,
      actorId,
      metadata: { code: shift.code, startTime: shift.startTime, endTime: shift.endTime },
      ipAddress,
    });
    return shift;
  }

  // --- Work & Leave Cycle Patterns (including Custom Manual Cycles) ---
  findPatterns() {
    return this.prisma.workCyclePattern.findMany({
      where: { isActive: true },
      orderBy: [{ isCustom: 'asc' }, { code: 'asc' }],
    });
  }

  async createPattern(dto: CreateWorkCyclePatternDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.workCyclePattern.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Work cycle code ${code} already exists`);

    const pattern = await this.prisma.workCyclePattern.create({
      data: {
        code,
        name: dto.name.trim(),
        workDays: dto.workDays,
        offDays: dto.offDays,
        leaveCycleWorkDays: dto.leaveCycleWorkDays ?? 0,
        leaveCycleOffDays: dto.leaveCycleOffDays ?? 0,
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
        workDays: pattern.workDays,
        offDays: pattern.offDays,
        leaveCycleWorkDays: pattern.leaveCycleWorkDays,
        leaveCycleOffDays: pattern.leaveCycleOffDays,
      },
      ipAddress,
    });
    return pattern;
  }

  // --- Roster Assignment & Dynamic Calendar ---
  async assignRoster(dto: AssignRosterDto, actorId: string, ipAddress?: string) {
    const [employee, pattern, shift] = await Promise.all([
      this.prisma.employee.findUnique({ where: { id: dto.employeeId } }),
      this.prisma.workCyclePattern.findUnique({ where: { id: dto.patternId } }),
      this.prisma.shiftTemplate.findUnique({ where: { id: dto.shiftTemplateId } }),
    ]);

    if (!employee) throw new NotFoundException('Employee not found');
    if (!pattern) throw new NotFoundException('Work cycle pattern not found');
    if (!shift) throw new NotFoundException('Shift template not found');

    const effectiveStartDate = this.toUtcMidnight(dto.effectiveStartDate);
    const patternSummary =
      pattern.leaveCycleWorkDays > 0 && pattern.leaveCycleOffDays > 0
        ? `${pattern.workDays}:${pattern.offDays} / R${pattern.leaveCycleWorkDays}:${pattern.leaveCycleOffDays}`
        : `${pattern.workDays}:${pattern.offDays}`;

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
        patternCode: pattern.code,
        shiftCode: shift.code,
        cycleOffsetDays: assignment.cycleOffsetDays,
      },
      ipAddress,
    });

    return assignment;
  }

  async getRosterCalendar(params: {
    from?: string;
    days?: number;
    departmentId?: string;
  }): Promise<{ dates: string[]; rows: RosterRowDto[] }> {
    const startDate = this.toUtcMidnight(params.from);
    const numDays = Math.min(Math.max(params.days ?? 14, 1), 31);
    const endDate = new Date(startDate.getTime() + (numDays - 1) * 86400_000);

    const dates: string[] = [];
    for (let i = 0; i < numDays; i++) {
      const d = new Date(startDate.getTime() + i * 86400_000);
      dates.push(d.toISOString().slice(0, 10));
    }

    const [employees, approvedLeaves, onCalls] = await Promise.all([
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
    ]);

    const rows: RosterRowDto[] = employees.map((emp) => {
      const assign = emp.rosterAssignment;
      const pattern = assign?.pattern;
      const shift = assign?.shiftTemplate;
      const effStart = assign ? this.toUtcMidnight(assign.effectiveStartDate) : startDate;
      const offset = assign?.cycleOffsetDays ?? 0;

      const empLeaves = approvedLeaves.filter((l) => l.employeeId === emp.id);
      const empOnCalls = onCalls.filter((oc) => oc.employeeId === emp.id);

      const dayCells: RosterDayCellDto[] = dates.map((dateStr) => {
        const dayUtc = new Date(`${dateStr}T00:00:00.000Z`);
        const dayEndUtc = new Date(dayUtc.getTime() + 86399_000);

        const isOnCall = empOnCalls.some(
          (oc) => oc.startAt <= dayEndUtc && oc.endAt >= dayUtc,
        );

        const matchingLeave = empLeaves.find((l) => {
          const ls = this.toUtcMidnight(l.startDate);
          const le = this.toUtcMidnight(l.endDate);
          return dayUtc >= ls && dayUtc <= le;
        });

        if (matchingLeave) {
          return {
            date: dateStr,
            dayType: 'LEAVE',
            shiftCode: null,
            shiftTime: null,
            isOnCall,
            leaveType: matchingLeave.leaveType as unknown as RosterDayCellDto['leaveType'],
          };
        }

        if (!pattern || !shift) {
          // Default 5:2 Mon-Fri fallback
          const dow = dayUtc.getUTCDay();
          const isWork = dow >= 1 && dow <= 5;
          return {
            date: dateStr,
            dayType: isWork ? 'WORK' : 'OFF',
            shiftCode: isWork ? emp.defaultShiftLabel || 'SHIFT_PAGI' : null,
            shiftTime: isWork ? '07:00-16:00' : null,
            isOnCall,
          };
        }

        const diffDays = Math.floor((dayUtc.getTime() - effStart.getTime()) / 86400_000);
        const totalShifted = diffDays + offset;

        // Check long roster leave cycle first (e.g. 42d on : 14d field break)
        if (pattern.leaveCycleWorkDays > 0 && pattern.leaveCycleOffDays > 0) {
          const macroLen = pattern.leaveCycleWorkDays + pattern.leaveCycleOffDays;
          const macroPos = ((totalShifted % macroLen) + macroLen) % macroLen;
          if (macroPos >= pattern.leaveCycleWorkDays) {
            return {
              date: dateStr,
              dayType: 'ROSTER_LEAVE',
              shiftCode: null,
              shiftTime: null,
              isOnCall,
            };
          }
        }

        // Standard work:off cycle (5:2, 6:1, 4:2, or custom)
        const cycleLen = Math.max(1, pattern.workDays + pattern.offDays);
        const pos = ((totalShifted % cycleLen) + cycleLen) % cycleLen;
        const isWork = pos < pattern.workDays;

        return {
          date: dateStr,
          dayType: isWork ? 'WORK' : 'OFF',
          shiftCode: isWork ? shift.code : null,
          shiftTime: isWork ? `${shift.startTime}-${shift.endTime}` : null,
          isOnCall,
        };
      });

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        departmentName: emp.department?.name ?? null,
        positionTitle: emp.position?.title ?? null,
        patternCode: pattern?.code ?? null,
        patternLabel: pattern
          ? pattern.leaveCycleOffDays > 0
            ? `${pattern.workDays}:${pattern.offDays} (Leave ${pattern.leaveCycleWorkDays}:${pattern.leaveCycleOffDays})`
            : `${pattern.workDays}:${pattern.offDays}`
          : emp.workPatternLabel || '5:2',
        shiftCode: shift?.code ?? emp.defaultShiftLabel ?? null,
        days: dayCells,
      };
    });

    return { dates, rows };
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
    const employeeId = dto.employeeId || actor.employee?.id;
    if (!employeeId) {
      throw new BadRequestException('Employee ID is required for leave request');
    }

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
    const existing = await this.prisma.leaveRequest.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Leave request not found');

    if (dto.status === LeaveStatus.PENDING) {
      throw new BadRequestException('Decision must be APPROVED or REJECTED');
    }

    const updated = await this.prisma.leaveRequest.update({
      where: { id },
      data: {
        status: dto.status,
        approverId: actor.id,
        approvedAt: new Date(),
        decisionNote: dto.decisionNote?.trim() || null,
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

  // --- Attendance (Jam Masuk / Jam Pulang) ---
  findAttendance(params: { from?: string; to?: string; employeeId?: string }) {
    const fromDate = params.from
      ? this.toUtcMidnight(params.from)
      : new Date(this.toUtcMidnight().getTime() - 14 * 86400_000);
    const toDate = params.to ? this.toUtcMidnight(params.to) : this.toUtcMidnight();

    return this.prisma.attendanceLog.findMany({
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
      },
      orderBy: [{ workDate: 'desc' }, { clockInAt: 'desc' }],
    });
  }

  async clockIn(dto: ClockActionDto, actor: AuthenticatedUser, ipAddress?: string) {
    const employeeId = dto.employeeId || actor.employee?.id;
    if (!employeeId) {
      throw new BadRequestException('No linked employee profile found for clock-in');
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: { rosterAssignment: { include: { shiftTemplate: true } } },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const now = new Date();
    const workDate = this.toUtcMidnight(now);
    const shift = employee.rosterAssignment?.shiftTemplate;
    const schedStart = shift?.startTime ?? '07:00';
    const schedEnd = shift?.endTime ?? '16:00';

    const { h, m } = this.parseHhMm(schedStart);
    const expectedStart = new Date(now);
    expectedStart.setHours(h, m, 0, 0);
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
      },
      ipAddress,
    });
    return record;
  }

  async clockOut(dto: ClockActionDto, actor: AuthenticatedUser, ipAddress?: string) {
    const employeeId = dto.employeeId || actor.employee?.id;
    if (!employeeId) {
      throw new BadRequestException('No linked employee profile found for clock-out');
    }

    const now = new Date();
    const workDate = this.toUtcMidnight(now);
    const existing = await this.prisma.attendanceLog.findUnique({
      where: { employeeId_workDate: { employeeId, workDate } },
      include: {
        employee: { include: { rosterAssignment: { include: { shiftTemplate: true } } } },
      },
    });

    if (!existing || !existing.clockInAt) {
      throw new BadRequestException('You must clock in before clocking out today');
    }

    const breakMins = existing.employee.rosterAssignment?.shiftTemplate?.breakMinutes ?? 60;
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
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const workDate = this.toUtcMidnight(dto.workDate);
    const clockInAt = dto.clockInAt ? new Date(dto.clockInAt) : null;
    const clockOutAt = dto.clockOutAt ? new Date(dto.clockOutAt) : null;

    let workedMinutes = dto.workedMinutes ?? 0;
    if (!dto.workedMinutes && clockInAt && clockOutAt && clockOutAt > clockInAt) {
      const raw = Math.round((clockOutAt.getTime() - clockInAt.getTime()) / 60_000);
      workedMinutes = raw > 180 ? raw - 60 : raw;
    }

    const record = await this.prisma.attendanceLog.upsert({
      where: { employeeId_workDate: { employeeId: dto.employeeId, workDate } },
      update: {
        shiftCode: dto.shiftCode ?? employee.defaultShiftLabel ?? null,
        clockInAt,
        clockOutAt,
        status: dto.status,
        lateMinutes: dto.lateMinutes ?? 0,
        workedMinutes,
        overtimeMinutes: dto.overtimeMinutes ?? Math.max(0, workedMinutes - 480),
        notes: dto.notes?.trim() || null,
      },
      create: {
        employeeId: dto.employeeId,
        workDate,
        shiftCode: dto.shiftCode ?? employee.defaultShiftLabel ?? null,
        clockInAt,
        clockOutAt,
        status: dto.status,
        lateMinutes: dto.lateMinutes ?? 0,
        workedMinutes,
        overtimeMinutes: dto.overtimeMinutes ?? Math.max(0, workedMinutes - 480),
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
      actorId,
      metadata: {
        type: 'MANUAL',
        employeeCode: employee.employeeCode,
        workDate: workDate.toISOString().slice(0, 10),
        status: record.status,
      },
      ipAddress,
    });
    return record;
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
