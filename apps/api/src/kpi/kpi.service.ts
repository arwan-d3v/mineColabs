import { Injectable } from '@nestjs/common';
import {
  AttendanceStatus,
  EmploymentStatus,
  TicketStatus,
  WorkType,
} from '@prisma/client';
import {
  computeWeightedCompositeIndex,
  EquipmentReliabilityRowDto,
  KpiDashboardDto,
  mergeDowntimeIntervalsHours,
  TechnicianKpiRowDto,
} from '@minecolabs/shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkforceService } from '../workforce/workforce.service';

@Injectable()
export class KpiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workforce: WorkforceService,
  ) {}

  private round1(val: number): number {
    return Math.round(val * 10) / 10;
  }

  async getDashboard(params: {
    days?: number;
    departmentId?: string;
  }): Promise<KpiDashboardDto> {
    const days = Math.min(Math.max(params.days ?? 30, 1), 365);
    const toDate = new Date();
    const fromDate = new Date(toDate.getTime() - days * 86400_000);

    const [
      tickets,
      employees,
      attendanceLogs,
      manpowerEntries,
      callouts,
      equipmentList,
      trainingMatrix,
    ] = await Promise.all([
      this.prisma.ticket.findMany({
        where: {
          createdAt: { gte: fromDate },
          ...(params.departmentId ? { departmentId: params.departmentId } : {}),
        },
        include: {
          statusHistory: true,
          manpower: true,
        },
      }),
      this.prisma.employee.findMany({
        where: {
          employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE] },
          ...(params.departmentId ? { departmentId: params.departmentId } : {}),
        },
        include: {
          department: { select: { name: true } },
          position: { select: { title: true } },
          rosterAssignment: { include: { pattern: true } },
        },
        orderBy: { employeeCode: 'asc' },
      }),
      this.prisma.attendanceLog.findMany({
        where: {
          workDate: { gte: fromDate, lte: toDate },
          ...(params.departmentId
            ? { employee: { departmentId: params.departmentId } }
            : {}),
        },
      }),
      this.prisma.ticketManpower.findMany({
        where: {
          createdAt: { gte: fromDate },
          ...(params.departmentId
            ? { employee: { departmentId: params.departmentId } }
            : {}),
        },
      }),
      this.prisma.onCallCallout.findMany({
        where: {
          calledAt: { gte: fromDate },
          ...(params.departmentId
            ? { employee: { departmentId: params.departmentId } }
            : {}),
        },
      }),
      this.prisma.equipment.findMany({
        where: {
          isActive: true,
          ...(params.departmentId ? { departmentId: params.departmentId } : {}),
        },
        orderBy: { assetCode: 'asc' },
      }),
      this.workforce.getTrainingMatrix(params.departmentId),
    ]);

    // --- 1. Work Order Completion, Redo/Rework & SLA ---
    const issuedWorkOrders = tickets.filter(
      (t) => t.status !== TicketStatus.CANCELLED,
    ).length;
    const completedList = tickets.filter(
      (t) => t.status === TicketStatus.APPROVED || t.status === TicketStatus.CLOSED,
    );
    const completedWorkOrders = completedList.length;
    const issuedCompletionPct =
      issuedWorkOrders > 0
        ? this.round1((completedWorkOrders / issuedWorkOrders) * 100)
        : 0;

    const reworkedTicketIds = new Set(
      tickets
        .filter((t) =>
          t.statusHistory.some((h) => h.toStatus === TicketStatus.REWORK_REQUIRED),
        )
        .map((t) => t.id),
    );
    const redoJobsCount = reworkedTicketIds.size;

    const evaluatedForQuality = tickets.filter(
      (t) =>
        t.status === TicketStatus.PENDING_APPROVAL ||
        t.status === TicketStatus.REWORK_REQUIRED ||
        t.status === TicketStatus.APPROVED ||
        t.status === TicketStatus.CLOSED,
    ).length;
    const redoJobsIndexPct =
      evaluatedForQuality > 0
        ? this.round1((redoJobsCount / evaluatedForQuality) * 100)
        : 0;
    const firstTimeFixRatePct =
      evaluatedForQuality > 0
        ? this.round1(Math.max(0, 100 - redoJobsIndexPct))
        : 0;

    // SLA On-Time Compliance (among tickets with slaDueAt)
    const slaScoped = completedList.filter((t) => t.slaDueAt);
    const slaMet = slaScoped.filter((t) => {
      const finishTime = t.approvedAt ?? t.closedAt ?? t.updatedAt;
      return finishTime <= t.slaDueAt!;
    }).length;
    const slaOnTimePct =
      slaScoped.length > 0 ? this.round1((slaMet / slaScoped.length) * 100) : 0;

    // --- 2. MTTR (Active Repair vs Hold Wait), MTBF & Availability ---
    const repairTickets = tickets.filter((t) => t.activeRepairMinutes > 0);
    const avgMttrActiveHours =
      repairTickets.length > 0
        ? this.round1(
            repairTickets.reduce((s, t) => s + t.activeRepairMinutes, 0) /
              repairTickets.length /
              60,
          )
        : 0;
    const avgHoldWaitHours =
      repairTickets.length > 0
        ? this.round1(
            repairTickets.reduce((s, t) => s + t.holdWaitMinutes, 0) /
              repairTickets.length /
              60,
          )
        : 0;

    const periodHours = days * 24;
    const windowStartMs = fromDate.getTime();
    const windowEndMs = toDate.getTime();

    const equipmentRows: EquipmentReliabilityRowDto[] = equipmentList.map((eq) => {
      const eqTickets = tickets.filter((t) => t.equipmentId === eq.id);
      const breakdowns = eqTickets.filter((t) => t.workType === WorkType.BREAKDOWN);
      const activeRepairHours = this.round1(
        eqTickets.reduce((s, t) => s + t.activeRepairMinutes, 0) / 60,
      );
      const holdWaitHours = this.round1(
        eqTickets.reduce((s, t) => s + t.holdWaitMinutes, 0) / 60,
      );

      // Build and merge overlapping downtime intervals so concurrent tickets never double-count
      const downtimeIntervals: Array<{ startMs: number; endMs: number }> = [];
      for (const t of eqTickets) {
        const loggedDowntimeMins = t.activeRepairMinutes + t.holdWaitMinutes;
        if (t.breakdownStartedAt) {
          const startMs = t.breakdownStartedAt.getTime();
          const isTerminal =
            t.status === TicketStatus.APPROVED ||
            t.status === TicketStatus.CLOSED ||
            t.status === TicketStatus.CANCELLED;
          const finishDt = t.approvedAt ?? t.closedAt ?? (isTerminal ? t.updatedAt : toDate);
          const endMs = Math.max(
            finishDt.getTime(),
            startMs + loggedDowntimeMins * 60_000,
          );
          if (endMs > startMs) downtimeIntervals.push({ startMs, endMs });
        } else if (loggedDowntimeMins > 0) {
          const startMs = (t.workStartedAt ?? t.createdAt).getTime();
          const endMs = startMs + loggedDowntimeMins * 60_000;
          if (endMs > startMs) downtimeIntervals.push({ startMs, endMs });
        }
      }

      const uniqueDowntimeHours = mergeDowntimeIntervalsHours(
        downtimeIntervals,
        windowStartMs,
        windowEndMs,
      );

      const mttrHours =
        breakdowns.length > 0
          ? this.round1(
              breakdowns.reduce((s, t) => s + t.activeRepairMinutes, 0) /
                breakdowns.length /
                60,
            )
          : eqTickets.length > 0
            ? this.round1(activeRepairHours / eqTickets.length)
            : 0;

      const operatingHours = Math.max(0, periodHours - uniqueDowntimeHours);
      const mtbfHours =
        breakdowns.length > 0
          ? this.round1(operatingHours / breakdowns.length)
          : periodHours;
      const availabilityPct =
        periodHours > 0
          ? this.round1((operatingHours / periodHours) * 100)
          : 100;

      return {
        equipmentId: eq.id,
        assetCode: eq.assetCode,
        name: eq.name,
        category: eq.category,
        status: eq.status as unknown as EquipmentReliabilityRowDto['status'],
        totalTickets: eqTickets.length,
        breakdownCount: breakdowns.length,
        activeRepairHours,
        holdWaitHours,
        mttrHours,
        mtbfHours,
        availabilityPct,
      };
    });

    const avgMtbfHours =
      equipmentRows.length > 0
        ? this.round1(
            equipmentRows.reduce((s, e) => s + e.mtbfHours, 0) / equipmentRows.length,
          )
        : 0;
    const fleetAvailabilityPct =
      equipmentRows.length > 0
        ? this.round1(
            equipmentRows.reduce((s, e) => s + e.availabilityPct, 0) /
              equipmentRows.length,
          )
        : 100;

    // --- 3. Attendance, Wrench Time Utilization & Per-Technician Scorecard ---
    const trainingRowMap = new Map(
      trainingMatrix.rows.map((r) => [r.employeeId, r.compliancePct]),
    );

    let totalScheduledDays = 0;
    let totalAttendedDays = 0;
    let totalPresentOnTime = 0;
    let totalAttendedHours = 0;
    let totalLoggedManHours = 0;

    const technicians: TechnicianKpiRowDto[] = employees.map((emp) => {
      const empAtt = attendanceLogs.filter((a) => a.employeeId === emp.id);
      const attended = empAtt.filter(
        (a) =>
          a.status === AttendanceStatus.PRESENT ||
          a.status === AttendanceStatus.LATE ||
          a.status === AttendanceStatus.HALF_DAY,
      );
      const onTime = empAtt.filter((a) => a.status === AttendanceStatus.PRESENT);

      // Estimate scheduled work days across the full reporting window based on employee's cycle pattern
      const pat = emp.rosterAssignment?.pattern;
      const workRatio = pat
        ? pat.workDays / Math.max(1, pat.workDays + pat.offDays)
        : 5 / 7;
      const expectedScheduled = Math.max(
        attended.length,
        Math.round(days * workRatio),
      );

      const attendanceRatioPct =
        expectedScheduled > 0
          ? this.round1(Math.min(100, (attended.length / expectedScheduled) * 100))
          : 0;
      const punctualityPct =
        attended.length > 0
          ? this.round1((onTime.length / attended.length) * 100)
          : 0;
      const attendedHours = this.round1(
        attended.reduce((s, a) => s + a.workedMinutes, 0) / 60,
      );

      // Tickets assigned to linked user OR where employee logged manpower
      const empManpower = manpowerEntries.filter((m) => m.employeeId === emp.id);
      const empTicketIds = new Set(empManpower.map((m) => m.ticketId));
      const empTickets = tickets.filter(
        (t) =>
          (emp.userId && t.assigneeId === emp.userId) || empTicketIds.has(t.id),
      );
      const empIssued = empTickets.filter(
        (t) => t.status !== TicketStatus.CANCELLED,
      ).length;
      const empCompleted = empTickets.filter(
        (t) => t.status === TicketStatus.APPROVED || t.status === TicketStatus.CLOSED,
      ).length;
      const completionRatePct =
        empIssued > 0 ? this.round1((empCompleted / empIssued) * 100) : 0;

      const empRedoCount = empTickets.filter((t) => reworkedTicketIds.has(t.id)).length;
      const empRedoIndexPct =
        empIssued > 0 ? this.round1((empRedoCount / empIssued) * 100) : 0;
      const empFtfrPct =
        empIssued > 0 ? this.round1(Math.max(0, 100 - empRedoIndexPct)) : 0;

      const empSlaScoped = empTickets.filter(
        (t) =>
          t.slaDueAt &&
          (t.status === TicketStatus.APPROVED || t.status === TicketStatus.CLOSED),
      );
      const empSlaMet = empSlaScoped.filter(
        (t) => (t.approvedAt ?? t.closedAt ?? t.updatedAt) <= t.slaDueAt!,
      ).length;
      const empSlaOnTimePct =
        empSlaScoped.length > 0
          ? this.round1((empSlaMet / empSlaScoped.length) * 100)
          : 0;

      const loggedManHours = this.round1(
        empManpower.reduce((s, m) => s + m.manHours, 0),
      );
      const wrenchTimeUtilizationPct =
        attendedHours > 0
          ? this.round1(Math.min(100, (loggedManHours / attendedHours) * 100))
          : 0;

      const trainingCompliancePct = trainingRowMap.get(emp.id) ?? 100;

      // Composite Performance Ratio Index (only weighted over applicable non-zero-denominator metrics):
      // 20% Attendance + 25% Completion + 25% First-Time Fix (Anti-Redo) + 15% SLA + 15% Training
      const performanceRatioIndex = computeWeightedCompositeIndex([
        { value: attendanceRatioPct, weight: 0.2, applicable: expectedScheduled > 0 },
        { value: completionRatePct, weight: 0.25, applicable: empIssued > 0 },
        { value: empFtfrPct, weight: 0.25, applicable: empIssued > 0 },
        { value: empSlaOnTimePct, weight: 0.15, applicable: empSlaScoped.length > 0 },
        {
          value: trainingCompliancePct,
          weight: 0.15,
          applicable: trainingMatrix.summary.totalMandatoryChecks > 0,
        },
      ]);

      totalScheduledDays += expectedScheduled;
      totalAttendedDays += attended.length;
      totalPresentOnTime += onTime.length;
      totalAttendedHours += attendedHours;
      totalLoggedManHours += loggedManHours;

      return {
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        departmentName: emp.department?.name ?? null,
        positionTitle: emp.position?.title ?? null,
        workPattern: emp.workPatternLabel,
        attendanceDays: attended.length,
        scheduledWorkDays: expectedScheduled,
        attendanceRatioPct,
        punctualityPct,
        attendedHours,
        ticketsIssued: empIssued,
        ticketsCompleted: empCompleted,
        completionRatePct,
        redoJobsCount: empRedoCount,
        redoIndexPct: empRedoIndexPct,
        firstTimeFixRatePct: empFtfrPct,
        slaOnTimePct: empSlaOnTimePct,
        loggedManHours,
        wrenchTimeUtilizationPct,
        trainingCompliancePct,
        performanceRatioIndex,
      };
    });

    const attendanceRatioPct =
      totalScheduledDays > 0
        ? this.round1(Math.min(100, (totalAttendedDays / totalScheduledDays) * 100))
        : 0;
    const punctualityRatePct =
      totalAttendedDays > 0
        ? this.round1((totalPresentOnTime / totalAttendedDays) * 100)
        : 0;
    const wrenchTimeUtilizationPct =
      totalAttendedHours > 0
        ? this.round1(Math.min(100, (totalLoggedManHours / totalAttendedHours) * 100))
        : 0;

    const avgOnCallResponseMin =
      callouts.length > 0
        ? this.round1(
            callouts.reduce((s, c) => s + c.responseMinutes, 0) / callouts.length,
          )
        : 0;

    const trainingCompliancePct = trainingMatrix.summary.complianceRatePct;

    // Overall Site Composite Performance Ratio Index (strictly over applicable weights)
    const performanceRatioIndex = computeWeightedCompositeIndex([
      { value: attendanceRatioPct, weight: 0.2, applicable: totalScheduledDays > 0 },
      { value: issuedCompletionPct, weight: 0.25, applicable: issuedWorkOrders > 0 },
      { value: firstTimeFixRatePct, weight: 0.25, applicable: evaluatedForQuality > 0 },
      { value: slaOnTimePct, weight: 0.15, applicable: slaScoped.length > 0 },
      {
        value: trainingCompliancePct,
        weight: 0.15,
        applicable: trainingMatrix.summary.totalMandatoryChecks > 0,
      },
    ]);

    const statusCounts = new Map<TicketStatus, number>();
    for (const st of Object.values(TicketStatus)) {
      statusCounts.set(st, 0);
    }
    for (const t of tickets) {
      statusCounts.set(t.status, (statusCounts.get(t.status) ?? 0) + 1);
    }

    return {
      period: {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        days,
      },
      summary: {
        performanceRatioIndex,
        attendanceRatioPct,
        punctualityRatePct,
        issuedWorkOrders,
        completedWorkOrders,
        issuedCompletionPct,
        redoJobsCount,
        redoJobsIndexPct,
        firstTimeFixRatePct,
        slaOnTimePct,
        avgMttrActiveHours,
        avgHoldWaitHours,
        avgMtbfHours,
        fleetAvailabilityPct,
        wrenchTimeUtilizationPct,
        avgOnCallResponseMin,
        onCallCalloutsCount: callouts.length,
        trainingCompliancePct,
        expiringCertsCount: trainingMatrix.summary.expiringSoonCount,
        expiredCertsCount: trainingMatrix.summary.expiredCount,
      },
      statusBreakdown: Array.from(statusCounts.entries()).map(([status, count]) => ({
        status: status as unknown as KpiDashboardDto['statusBreakdown'][number]['status'],
        count,
      })),
      technicians: technicians.sort(
        (a, b) => b.performanceRatioIndex - a.performanceRatioIndex,
      ),
      equipment: equipmentRows,
    };
  }
}
