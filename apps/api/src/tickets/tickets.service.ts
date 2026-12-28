import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  AuditAction,
  DefectReportStatus,
  EquipmentStatus,
  MaterialRequestStatus,
  NotificationCategory,
  NotificationSeverity,
  PrestartItemSeverity,
  Prisma,
  RoleCode,
  TicketPriority,
  TicketStatus,
  VehicleStatus,
  WorkType,
} from '@prisma/client';
import {
  ALLOWED_TICKET_TRANSITIONS,
  evaluateOptimisticConflict,
  PERMISSIONS,
  SOCKET_EVENTS,
  TicketStatus as SharedTicketStatus,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  AddTicketManpowerDto,
  AddTicketMaterialDto,
  AddTicketWorkDoneDto,
  AssignTicketDto,
  CreateCommentDto,
  CreateTicketDto,
  RejectTicketDto,
  TransitionTicketDto,
  UpdateTicketDto,
  UpdateTicketMaterialDto,
} from './dto/tickets.dto';

const USER_SUMMARY_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
};

const TICKET_LIST_INCLUDE = {
  site: { select: { id: true, code: true, name: true } },
  department: { select: { id: true, code: true, name: true } },
  equipment: {
    select: {
      id: true,
      assetCode: true,
      name: true,
      category: true,
      model: true,
      status: true,
    },
  },
  category: {
    select: {
      id: true,
      code: true,
      name: true,
      workType: true,
      defaultSlaHours: true,
    },
  },
  reporter: { select: USER_SUMMARY_SELECT },
  assignee: { select: USER_SUMMARY_SELECT },
  approver: { select: USER_SUMMARY_SELECT },
  _count: {
    select: {
      materials: true,
      manpower: true,
      workDone: true,
      comments: true,
      attachments: true,
    },
  },
};

const TICKET_DETAIL_INCLUDE = {
  ...TICKET_LIST_INCLUDE,
  comments: {
    include: { author: { select: USER_SUMMARY_SELECT } },
    orderBy: { createdAt: 'asc' as const },
  },
  materials: {
    orderBy: { createdAt: 'asc' as const },
  },
  manpower: {
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          fullName: true,
          position: { select: { title: true } },
          department: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' as const },
  },
  workDone: {
    include: {
      completedBy: { select: USER_SUMMARY_SELECT },
    },
    orderBy: [{ stepNumber: 'asc' as const }, { createdAt: 'asc' as const }],
  },
  statusHistory: {
    include: {
      changedBy: { select: USER_SUMMARY_SELECT },
    },
    orderBy: { createdAt: 'desc' as const },
  },
};

const PRIORITY_RANK: Record<TicketPriority, number> = {
  [TicketPriority.CRITICAL]: 4,
  [TicketPriority.HIGH]: 3,
  [TicketPriority.MEDIUM]: 2,
  [TicketPriority.LOW]: 1,
};

const OUTSTANDING_STATUSES: TicketStatus[] = [
  TicketStatus.QUEUED,
  TicketStatus.WAITING_PERMIT,
  TicketStatus.IN_PROGRESS,
  TicketStatus.WAITING_PART,
  TicketStatus.REWORK_REQUIRED,
  TicketStatus.PENDING_APPROVAL,
];

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
  ) {}

  private hasPermission(actor: AuthenticatedUser, perm: string): boolean {
    if (actor.role === RoleCode.SUPER_ADMIN) return true;
    return (actor.permissions ?? []).includes(perm);
  }

  async getLookups() {
    const [sites, departments, equipment, categories, materials, assignees, employees] =
      await Promise.all([
        this.prisma.site.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: { id: true, code: true, name: true },
        }),
        this.prisma.department.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: { id: true, code: true, name: true, siteId: true },
        }),
        this.prisma.equipment.findMany({
          where: { isActive: true },
          orderBy: { assetCode: 'asc' },
          select: {
            id: true,
            assetCode: true,
            name: true,
            category: true,
            model: true,
            status: true,
            siteId: true,
            departmentId: true,
          },
        }),
        this.prisma.ticketCategory.findMany({
          where: { isActive: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            code: true,
            name: true,
            workType: true,
            defaultSlaHours: true,
          },
        }),
        this.prisma.materialCatalog.findMany({
          where: { isActive: true },
          orderBy: { partNumber: 'asc' },
          select: {
            id: true,
            partNumber: true,
            name: true,
            unit: true,
            category: true,
          },
        }),
        this.prisma.user.findMany({
          where: { isActive: true, role: { not: RoleCode.GUEST } },
          orderBy: { fullName: 'asc' },
          select: {
            id: true,
            fullName: true,
            role: true,
            employee: { select: { employeeCode: true } },
          },
        }),
        this.prisma.employee.findMany({
          where: { employmentStatus: 'ACTIVE' },
          orderBy: { fullName: 'asc' },
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            position: { select: { title: true } },
            department: { select: { name: true } },
          },
        }),
      ]);

    return {
      sites,
      departments,
      equipment,
      categories,
      materials,
      assignees: assignees.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        role: u.role,
        employeeCode: u.employee?.employeeCode ?? null,
      })),
      employees: employees.map((e) => ({
        id: e.id,
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        positionTitle: e.position?.title ?? null,
        departmentName: e.department?.name ?? null,
      })),
    };
  }

  private async generateCode(attempt = 0): Promise<string> {
    const count = await this.prisma.ticket.count();
    const rand = randomBytes(2).toString('hex').toUpperCase();
    return `WO-${1001 + count + attempt}-${rand}`;
  }

  private async syncEquipmentStatus(equipmentId: string | null) {
    if (!equipmentId) return;
    const activeBreakdowns = await this.prisma.ticket.count({
      where: {
        equipmentId,
        workType: WorkType.BREAKDOWN,
        status: { in: OUTSTANDING_STATUSES },
      },
    });
    if (activeBreakdowns > 0) {
      await this.prisma.equipment.update({
        where: { id: equipmentId },
        data: { status: EquipmentStatus.BREAKDOWN },
      });
      return;
    }

    const activeOther = await this.prisma.ticket.count({
      where: {
        equipmentId,
        status: { in: [TicketStatus.IN_PROGRESS, TicketStatus.WAITING_PART, TicketStatus.WAITING_PERMIT] },
      },
    });
    await this.prisma.equipment.update({
      where: { id: equipmentId },
      data: {
        status: activeOther > 0 ? EquipmentStatus.MAINTENANCE : EquipmentStatus.RUNNING,
      },
    });
  }

  async findAll(filters?: {
    view?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
    equipmentId?: string;
    limit?: number;
    offset?: number;
  }) {
    if (
      filters?.status &&
      !(Object.values(TicketStatus) as string[]).includes(filters.status)
    ) {
      throw new BadRequestException(`Invalid ticket status: ${filters.status}`);
    }
    if (
      filters?.priority &&
      !(Object.values(TicketPriority) as string[]).includes(filters.priority)
    ) {
      throw new BadRequestException(`Invalid ticket priority: ${filters.priority}`);
    }

    let statusWhere: TicketStatus | { in: TicketStatus[] } | undefined = filters?.status;

    if (filters?.view === 'queue') {
      statusWhere = TicketStatus.QUEUED;
    } else if (filters?.view === 'outstanding') {
      statusWhere = { in: OUTSTANDING_STATUSES };
    } else if (filters?.view === 'hold') {
      statusWhere = { in: [TicketStatus.WAITING_PART, TicketStatus.WAITING_PERMIT] };
    }

    const where = {
      ...(statusWhere ? { status: statusWhere } : {}),
      ...(filters?.priority ? { priority: filters.priority } : {}),
      ...(filters?.equipmentId ? { equipmentId: filters.equipmentId } : {}),
    };

    const take =
      filters?.limit !== undefined && Number.isFinite(filters.limit)
        ? Math.min(Math.max(Math.floor(filters.limit), 1), 200)
        : undefined;
    const skip =
      filters?.offset !== undefined && Number.isFinite(filters.offset)
        ? Math.max(Math.floor(filters.offset), 0)
        : undefined;

    const tickets = await this.prisma.ticket.findMany({
      where,
      include: TICKET_LIST_INCLUDE,
      orderBy: [{ updatedAt: 'desc' }],
      ...(take !== undefined ? { take } : {}),
      ...(skip !== undefined ? { skip } : {}),
    });

    if (filters?.view === 'queue' || filters?.view === 'outstanding') {
      return tickets.sort((a, b) => {
        const pDiff = PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority];
        if (pDiff !== 0) return pDiff;
        const aSla = a.slaDueAt ? a.slaDueAt.getTime() : Number.MAX_SAFE_INTEGER;
        const bSla = b.slaDueAt ? b.slaDueAt.getTime() : Number.MAX_SAFE_INTEGER;
        if (aSla !== bSla) return aSla - bSla;
        return a.createdAt.getTime() - b.createdAt.getTime();
      });
    }

    return tickets;
  }

  async findOne(id: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: TICKET_DETAIL_INCLUDE,
    });
    if (!ticket) {
      throw new NotFoundException('Work order / ticket not found');
    }
    return ticket;
  }

  async create(dto: CreateTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    let resolvedWorkType = dto.workType ?? WorkType.CORRECTIVE;
    let defaultSlaHours = 24;

    if (dto.categoryId) {
      const cat = await this.prisma.ticketCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (cat) {
        if (!dto.workType) resolvedWorkType = cat.workType;
        defaultSlaHours = cat.defaultSlaHours;
      }
    }

    if (dto.priority === TicketPriority.CRITICAL) {
      defaultSlaHours = Math.min(defaultSlaHours, 4);
    } else if (dto.priority === TicketPriority.HIGH) {
      defaultSlaHours = Math.min(defaultSlaHours, 8);
    }

    const now = new Date();
    const slaDueAt = dto.slaDueAt
      ? new Date(dto.slaDueAt)
      : new Date(now.getTime() + defaultSlaHours * 3600_000);

    const breakdownStartedAt = dto.breakdownStartedAt
      ? new Date(dto.breakdownStartedAt)
      : resolvedWorkType === WorkType.BREAKDOWN
        ? now
        : null;

    let ticket: Prisma.TicketGetPayload<{ include: typeof TICKET_DETAIL_INCLUDE }> | null =
      null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = await this.generateCode(attempt);
      try {
        ticket = await this.prisma.ticket.create({
          data: {
            code,
            title: dto.title.trim(),
            description: dto.description.trim(),
            workType: resolvedWorkType,
            siteArea: dto.siteArea?.trim() || null,
            priority: dto.priority ?? TicketPriority.MEDIUM,
            status: TicketStatus.QUEUED,
            siteId: dto.siteId || null,
            departmentId: dto.departmentId || null,
            equipmentId: dto.equipmentId || null,
            categoryId: dto.categoryId || null,
            networkAssetId: dto.networkAssetId || null,
            slaDueAt,
            breakdownStartedAt,
            reporterId: actor.id,
            assigneeId: dto.assigneeId || null,
            statusHistory: {
              create: {
                fromStatus: null,
                toStatus: TicketStatus.QUEUED,
                reason: 'Work order created in job queue',
                changedById: actor.id,
              },
            },
          },
          include: TICKET_DETAIL_INCLUDE,
        });
        break;
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          attempt < 4
        ) {
          continue;
        }
        throw err;
      }
    }
    if (!ticket) {
      throw new ConflictException('Unable to allocate a unique Work Order code. Please retry.');
    }

    await this.syncEquipmentStatus(ticket.equipmentId);

    await this.audit.record({
      action: AuditAction.TICKET_CREATED,
      entityType: 'Ticket',
      entityId: ticket.id,
      actorId: actor.id,
      metadata: {
        code: ticket.code,
        title: ticket.title,
        workType: ticket.workType,
        priority: ticket.priority,
        equipmentId: ticket.equipmentId,
      },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_CREATED, ticket);

    if (ticket.priority === TicketPriority.CRITICAL) {
      void this.notifications
        .notifyRoles(
          [
            RoleCode.SUPER_ADMIN,
            RoleCode.ADMIN,
            RoleCode.SUPERVISOR,
            RoleCode.FOREMAN,
          ],
          {
            severity: NotificationSeverity.CRITICAL,
            category: NotificationCategory.TICKET_CRITICAL,
            title: `Work Order CRITICAL: ${ticket.code}`,
            body: `${ticket.title}${ticket.siteArea ? ` (${ticket.siteArea})` : ''}`,
            entityType: 'Ticket',
            entityId: ticket.id,
            actionUrl: `/tickets/${ticket.id}`,
          },
          actor.id,
        )
        .catch(() => undefined);
    }

    return ticket;
  }

  private async syncLinkedVehicleDefectOnCompletion(
    ticketId: string,
    ticketCode: string,
    actorId: string,
    ipAddress?: string,
  ) {
    const defect = await this.prisma.vehicleDefectReport.findUnique({
      where: { ticketId },
      include: { vehicle: true },
    });
    if (!defect || defect.status === DefectReportStatus.RESOLVED) return;

    await this.prisma.vehicleDefectReport.update({
      where: { id: defect.id },
      data: {
        status: DefectReportStatus.RESOLVED,
        resolvedAt: new Date(),
      },
    });

    const remainingCritical = await this.prisma.vehicleDefectReport.count({
      where: {
        vehicleId: defect.vehicleId,
        severity: PrestartItemSeverity.CRITICAL_NO_GO,
        status: { not: DefectReportStatus.RESOLVED },
      },
    });

    if (
      remainingCritical === 0 &&
      (defect.vehicle.status === VehicleStatus.GROUNDED_DO_NOT_OPERATE ||
        defect.vehicle.status === VehicleStatus.IN_MAINTENANCE)
    ) {
      await this.prisma.vehicle.update({
        where: { id: defect.vehicleId },
        data: {
          status: VehicleStatus.READY,
          groundingReason: null,
          groundedAt: null,
        },
      });

      await this.audit.record({
        action: AuditAction.VEHICLE_RESTORED,
        entityType: 'Vehicle',
        entityId: defect.vehicleId,
        actorId,
        metadata: {
          hullNumber: defect.vehicle.hullNumber,
          resolvedTicketCode: ticketCode,
          defectCode: defect.code,
          autoRestored: true,
        },
        ipAddress,
      });

      this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, {
        vehicleId: defect.vehicleId,
        restored: true,
      });

      void this.notifications
        .notifyRoles(
          [
            RoleCode.SUPER_ADMIN,
            RoleCode.ADMIN,
            RoleCode.SUPERVISOR,
            RoleCode.FOREMAN,
          ],
          {
            severity: NotificationSeverity.INFO,
            category: NotificationCategory.FLEET_GROUNDED,
            title: `Unit ${defect.vehicle.hullNumber} Kembali READY`,
            body: `Work Order ${ticketCode} selesai — Safety Interlock otomatis dibuka dan unit siap beroperasi.`,
            entityType: 'Vehicle',
            entityId: defect.vehicleId,
            actionUrl: '/fleet',
          },
        )
        .catch(() => undefined);
    }
  }

  private assertTicketEditable(status: TicketStatus, actionLabel = 'modify this work order') {
    if (status === TicketStatus.CLOSED || status === TicketStatus.CANCELLED) {
      throw new BadRequestException(
        `Cannot ${actionLabel} because the work order is ${status}`,
      );
    }
  }

  async transition(
    id: string,
    dto: TransitionTicketDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const precheck = await this.prisma.ticket.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!precheck) throw new NotFoundException('Work order not found');

    const targetStatus = dto.status;

    // Permission checks for privileged transitions
    if (
      (targetStatus === TicketStatus.APPROVED ||
        targetStatus === TicketStatus.REWORK_REQUIRED) &&
      !this.hasPermission(actor, PERMISSIONS.TICKET_APPROVE)
    ) {
      throw new ForbiddenException('Missing permission to approve or request rework');
    }

    if (
      (targetStatus === TicketStatus.CLOSED ||
        targetStatus === TicketStatus.CANCELLED) &&
      !this.hasPermission(actor, PERMISSIONS.TICKET_CLOSE)
    ) {
      throw new ForbiddenException('Missing permission to close or cancel work orders');
    }

    // Mandatory reason checks for hold & rework states
    if (
      (targetStatus === TicketStatus.WAITING_PART ||
        targetStatus === TicketStatus.WAITING_PERMIT ||
        targetStatus === TicketStatus.REWORK_REQUIRED) &&
      (!dto.reason || dto.reason.trim().length < 3)
    ) {
      throw new BadRequestException(
        `A clear reason is required when transitioning to ${targetStatus}`,
      );
    }

    const txResult = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.ticket.findUnique({
        where: { id },
        include: {
          statusHistory: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      if (!existing) throw new NotFoundException('Work order not found');

      const currentStatus = existing.status;
      const conflict = evaluateOptimisticConflict({
        expectedVersion: dto.expectedVersion,
        serverVersion: existing.version,
        expectedUpdatedAt: dto.expectedUpdatedAt,
        serverUpdatedAt: existing.updatedAt,
      });
      if (conflict.isConflict) {
        throw new ConflictException({
          message:
            'Konflik sinkronisasi: Work Order telah diubah oleh pengguna lain di server.',
          code: 'SYNC_CONFLICT',
          reason: conflict.reason,
          serverVersion: existing.version,
          serverUpdatedAt: existing.updatedAt.toISOString(),
          serverStatus: existing.status,
        });
      }

      if (currentStatus === targetStatus) {
        return { unchanged: true as const, ticket: await tx.ticket.findUniqueOrThrow({ where: { id }, include: TICKET_DETAIL_INCLUDE }) };
      }

      // Segregation of duties: prevent self-approval by assignee (or unassigned reporter), except Super Admin break-glass
      if (
        targetStatus === TicketStatus.APPROVED &&
        actor.role !== RoleCode.SUPER_ADMIN &&
        (existing.assigneeId === actor.id ||
          (!existing.assigneeId && existing.reporterId === actor.id))
      ) {
        throw new ForbiddenException(
          'Self-approval tidak diizinkan. Minta Supervisor/Pengawas lain untuk menyetujui Work Order ini.',
        );
      }

      const allowed =
        ALLOWED_TICKET_TRANSITIONS[currentStatus as unknown as SharedTicketStatus] ?? [];
      if (!allowed.includes(targetStatus as unknown as SharedTicketStatus)) {
        throw new BadRequestException(
          `Invalid workflow transition from ${currentStatus} to ${targetStatus}`,
        );
      }

      const now = new Date();
      const lastEntryTime = existing.statusHistory[0]?.createdAt ?? existing.updatedAt;
      const elapsedMinutes = Math.max(
        0,
        Math.round((now.getTime() - lastEntryTime.getTime()) / 60_000),
      );

      const addActive =
        currentStatus === TicketStatus.IN_PROGRESS ? elapsedMinutes : 0;
      const addHold =
        currentStatus === TicketStatus.WAITING_PART ||
        currentStatus === TicketStatus.WAITING_PERMIT
          ? elapsedMinutes
          : 0;

      const claimed = await tx.ticket.updateMany({
        where: { id, status: currentStatus, version: existing.version },
        data: {
          status: targetStatus,
          version: { increment: 1 },
          ...(addActive > 0 ? { activeRepairMinutes: { increment: addActive } } : {}),
          ...(addHold > 0 ? { holdWaitMinutes: { increment: addHold } } : {}),
          ...(targetStatus === TicketStatus.IN_PROGRESS && !existing.workStartedAt
            ? { workStartedAt: now }
            : {}),
          ...(targetStatus === TicketStatus.WAITING_PART ||
          targetStatus === TicketStatus.WAITING_PERMIT
            ? {
                holdReason: dto.reason?.trim() || null,
                permitReference:
                  targetStatus === TicketStatus.WAITING_PERMIT
                    ? dto.permitReference?.trim() || existing.permitReference
                    : existing.permitReference,
                expectedResumeAt: dto.expectedResumeAt
                  ? new Date(dto.expectedResumeAt)
                  : null,
              }
            : {
                holdReason: null,
                expectedResumeAt: null,
              }),
          ...(targetStatus === TicketStatus.PENDING_APPROVAL
            ? { submittedApprovalAt: now, reworkReason: null }
            : {}),
          ...(targetStatus === TicketStatus.REWORK_REQUIRED
            ? { reworkReason: dto.reason?.trim() || null }
            : {}),
          ...(targetStatus === TicketStatus.APPROVED
            ? { approverId: actor.id, approvedAt: now, reworkReason: null }
            : {}),
          ...(targetStatus === TicketStatus.CLOSED ? { closedAt: now } : {}),
        },
      });

      if (claimed.count !== 1) {
        throw new ConflictException('Work order status was modified concurrently');
      }

      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: currentStatus,
          toStatus: targetStatus,
          reason: dto.reason?.trim() || null,
          durationMinutes: elapsedMinutes,
          changedById: actor.id,
        },
      });

      const ticket = await tx.ticket.findUniqueOrThrow({
        where: { id },
        include: TICKET_DETAIL_INCLUDE,
      });

      return { unchanged: false as const, ticket, currentStatus, elapsedMinutes };
    });

    if (txResult.unchanged) {
      return txResult.ticket;
    }

    const { ticket: updated, currentStatus, elapsedMinutes } = txResult;

    await this.syncEquipmentStatus(updated.equipmentId);

    let action: AuditAction = AuditAction.TICKET_TRANSITIONED;
    if (targetStatus === TicketStatus.PENDING_APPROVAL) {
      action = AuditAction.TICKET_SUBMITTED_FOR_APPROVAL;
    } else if (targetStatus === TicketStatus.APPROVED) {
      action = AuditAction.TICKET_APPROVED;
    } else if (targetStatus === TicketStatus.REWORK_REQUIRED) {
      action = AuditAction.TICKET_REJECTED;
    } else if (targetStatus === TicketStatus.CLOSED) {
      action = AuditAction.TICKET_CLOSED;
    }

    await this.audit.record({
      action,
      entityType: 'Ticket',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        code: updated.code,
        fromStatus: currentStatus,
        toStatus: targetStatus,
        reason: dto.reason ?? null,
        permitReference: dto.permitReference ?? null,
        elapsedMinutes,
      },
      ipAddress,
    });

    const wsEvent =
      targetStatus === TicketStatus.APPROVED
        ? SOCKET_EVENTS.TICKET_APPROVED
        : SOCKET_EVENTS.TICKET_UPDATED;
    this.realtime.emitToOperations(wsEvent, updated);

    if (targetStatus === TicketStatus.PENDING_APPROVAL) {
      void this.notifications
        .notifyRoles(
          [RoleCode.SUPER_ADMIN, RoleCode.ADMIN, RoleCode.SUPERVISOR],
          {
            severity: NotificationSeverity.INFO,
            category: NotificationCategory.TICKET_APPROVAL,
            title: `Menunggu Approval: ${updated.code}`,
            body: `${updated.title} — diajukan oleh ${actor.fullName}`,
            entityType: 'Ticket',
            entityId: updated.id,
            actionUrl: `/tickets/${updated.id}`,
          },
          actor.id,
        )
        .catch(() => undefined);
    } else if (
      targetStatus === TicketStatus.APPROVED ||
      targetStatus === TicketStatus.REWORK_REQUIRED
    ) {
      const targetUserId = updated.assigneeId || updated.reporterId;
      if (targetUserId && targetUserId !== actor.id) {
        void this.notifications
          .dispatch({
            userIds: [targetUserId],
            severity:
              targetStatus === TicketStatus.REWORK_REQUIRED
                ? NotificationSeverity.WARNING
                : NotificationSeverity.INFO,
            category: NotificationCategory.TICKET_APPROVAL,
            title:
              targetStatus === TicketStatus.APPROVED
                ? `Work Order Disetujui: ${updated.code}`
                : `Rework Diminta: ${updated.code}`,
            body:
              targetStatus === TicketStatus.REWORK_REQUIRED
                ? dto.reason?.trim() || updated.title
                : `${updated.title} telah disetujui oleh ${actor.fullName}.`,
            entityType: 'Ticket',
            entityId: updated.id,
            actionUrl: `/tickets/${updated.id}`,
          })
          .catch(() => undefined);
      }
    }

    if (
      targetStatus === TicketStatus.APPROVED ||
      targetStatus === TicketStatus.CLOSED
    ) {
      await this.syncLinkedVehicleDefectOnCompletion(
        updated.id,
        updated.code,
        actor.id,
        ipAddress,
      );
    }

    return updated;
  }

  async update(id: string, dto: UpdateTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Work order not found');

    this.assertTicketEditable(existing.status);

    const conflict = evaluateOptimisticConflict({
      expectedVersion: dto.expectedVersion,
      serverVersion: existing.version,
      expectedUpdatedAt: dto.expectedUpdatedAt,
      serverUpdatedAt: existing.updatedAt,
    });
    if (conflict.isConflict) {
      throw new ConflictException({
        message:
          'Konflik sinkronisasi: Work Order telah diubah oleh pengguna lain di server.',
        code: 'SYNC_CONFLICT',
        reason: conflict.reason,
        serverVersion: existing.version,
        serverUpdatedAt: existing.updatedAt.toISOString(),
        serverStatus: existing.status,
      });
    }

    const hasMetadataChanges =
      dto.title !== undefined ||
      dto.description !== undefined ||
      dto.workType !== undefined ||
      dto.siteArea !== undefined ||
      dto.priority !== undefined ||
      dto.siteId !== undefined ||
      dto.departmentId !== undefined ||
      dto.equipmentId !== undefined ||
      dto.categoryId !== undefined;

    if (dto.status && !hasMetadataChanges) {
      return this.transition(
        id,
        { status: dto.status, reason: dto.reason },
        actor,
        ipAddress,
      );
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        version: { increment: 1 },
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.workType !== undefined ? { workType: dto.workType } : {}),
        ...(dto.siteArea !== undefined ? { siteArea: dto.siteArea?.trim() || null } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId || null } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId || null } : {}),
        ...(dto.equipmentId !== undefined ? { equipmentId: dto.equipmentId || null } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId || null } : {}),
      },
      include: TICKET_DETAIL_INCLUDE,
    });

    if (existing.equipmentId && existing.equipmentId !== updated.equipmentId) {
      await this.syncEquipmentStatus(existing.equipmentId);
    }
    await this.syncEquipmentStatus(updated.equipmentId);

    if (dto.status) {
      return this.transition(
        id,
        { status: dto.status, reason: dto.reason },
        actor,
        ipAddress,
      );
    }

    await this.audit.record({
      action: AuditAction.TICKET_UPDATED,
      entityType: 'Ticket',
      entityId: updated.id,
      actorId: actor.id,
      metadata: { code: updated.code, priority: updated.priority },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, updated);
    return updated;
  }

  async assign(id: string, dto: AssignTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Work order not found');
    this.assertTicketEditable(existing.status, 'assign this work order');

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        assigneeId: dto.assigneeId ?? null,
      },
      include: TICKET_DETAIL_INCLUDE,
    });

    await this.audit.record({
      action: AuditAction.TICKET_ASSIGNED,
      entityType: 'Ticket',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        code: updated.code,
        previousAssigneeId: existing.assigneeId,
        newAssigneeId: updated.assigneeId,
      },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_ASSIGNED, updated);

    if (updated.assigneeId && updated.assigneeId !== actor.id) {
      void this.notifications
        .dispatch({
          userIds: [updated.assigneeId],
          severity:
            updated.priority === TicketPriority.CRITICAL
              ? NotificationSeverity.CRITICAL
              : NotificationSeverity.INFO,
          category: NotificationCategory.TICKET_ASSIGNED,
          title: `Penugasan WO Baru: ${updated.code}`,
          body: `${updated.title} (${updated.priority}) — ditugaskan oleh ${actor.fullName}`,
          entityType: 'Ticket',
          entityId: updated.id,
          actionUrl: `/tickets/${updated.id}`,
        })
        .catch(() => undefined);
    }

    return updated;
  }

  async approve(id: string, actor: AuthenticatedUser, ipAddress?: string) {
    return this.transition(
      id,
      { status: TicketStatus.APPROVED, reason: 'Approved by supervisor' },
      actor,
      ipAddress,
    );
  }

  async reject(id: string, dto: RejectTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    return this.transition(
      id,
      { status: TicketStatus.REWORK_REQUIRED, reason: dto.reason },
      actor,
      ipAddress,
    );
  }

  // --- Materials ---
  async addMaterial(
    ticketId: string,
    dto: AddTicketMaterialDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Work order not found');
    this.assertTicketEditable(ticket.status, 'add materials');

    const mat = await this.prisma.ticketMaterial.create({
      data: {
        ticketId,
        materialId: dto.materialId || null,
        partNumber: dto.partNumber.trim().toUpperCase(),
        name: dto.name.trim(),
        unit: dto.unit?.trim() || 'pcs',
        qtyRequested: dto.qtyRequested,
        qtyUsed: dto.qtyUsed ?? 0,
        mrNumber: dto.mrNumber?.trim() || null,
        status: dto.status ?? MaterialRequestStatus.REQUESTED,
        etaDate: dto.etaDate ? new Date(dto.etaDate) : null,
        notes: dto.notes?.trim() || null,
      },
    });

    await this.audit.record({
      action: AuditAction.TICKET_MATERIAL_UPDATED,
      entityType: 'Ticket',
      entityId: ticket.id,
      actorId: actor.id,
      metadata: {
        code: ticket.code,
        operation: 'ADD',
        partNumber: mat.partNumber,
        qtyRequested: mat.qtyRequested,
        status: mat.status,
      },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return mat;
  }

  async updateMaterial(
    ticketId: string,
    materialRowId: string,
    dto: UpdateTicketMaterialDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const row = await this.prisma.ticketMaterial.findFirst({
      where: { id: materialRowId, ticketId },
      include: { ticket: { select: { status: true } } },
    });
    if (!row) throw new NotFoundException('Material line item not found');
    this.assertTicketEditable(row.ticket.status, 'update materials');

    const updated = await this.prisma.ticketMaterial.update({
      where: { id: materialRowId },
      data: {
        ...(dto.qtyRequested !== undefined ? { qtyRequested: dto.qtyRequested } : {}),
        ...(dto.qtyUsed !== undefined ? { qtyUsed: dto.qtyUsed } : {}),
        ...(dto.mrNumber !== undefined ? { mrNumber: dto.mrNumber?.trim() || null } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.etaDate !== undefined
          ? { etaDate: dto.etaDate ? new Date(dto.etaDate) : null }
          : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
    });

    await this.audit.record({
      action: AuditAction.TICKET_MATERIAL_UPDATED,
      entityType: 'Ticket',
      entityId: ticketId,
      actorId: actor.id,
      metadata: {
        operation: 'UPDATE',
        partNumber: updated.partNumber,
        qtyUsed: updated.qtyUsed,
        status: updated.status,
      },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return updated;
  }

  async deleteMaterial(
    ticketId: string,
    materialRowId: string,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const row = await this.prisma.ticketMaterial.findFirst({
      where: { id: materialRowId, ticketId },
      include: { ticket: { select: { status: true } } },
    });
    if (!row) throw new NotFoundException('Material line item not found');
    this.assertTicketEditable(row.ticket.status, 'delete materials');

    await this.prisma.ticketMaterial.delete({ where: { id: materialRowId } });
    await this.audit.record({
      action: AuditAction.TICKET_MATERIAL_UPDATED,
      entityType: 'Ticket',
      entityId: ticketId,
      actorId: actor.id,
      metadata: { operation: 'DELETE', partNumber: row.partNumber },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return { ok: true };
  }

  // --- Manpower ---
  async addManpower(
    ticketId: string,
    dto: AddTicketManpowerDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Work order not found');
    this.assertTicketEditable(ticket.status, 'add manpower');

    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId },
    });
    if (!employee) throw new NotFoundException('Employee not found');

    const startedAt = dto.startedAt ? new Date(dto.startedAt) : null;
    const endedAt = dto.endedAt ? new Date(dto.endedAt) : null;
    if (startedAt && endedAt && endedAt <= startedAt) {
      throw new BadRequestException('Manpower endedAt must be later than startedAt');
    }
    let computedHours = dto.manHours ?? 1;
    if (!dto.manHours && startedAt && endedAt) {
      computedHours = Number(
        ((endedAt.getTime() - startedAt.getTime()) / 3600_000).toFixed(2),
      );
    }

    const entry = await this.prisma.ticketManpower.create({
      data: {
        ticketId,
        employeeId: dto.employeeId,
        roleInJob: dto.roleInJob?.trim().toUpperCase() || 'TECHNICIAN',
        startedAt,
        endedAt,
        manHours: computedHours,
        notes: dto.notes?.trim() || null,
      },
      include: {
        employee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            position: { select: { title: true } },
            department: { select: { name: true } },
          },
        },
      },
    });

    await this.audit.record({
      action: AuditAction.TICKET_MANPOWER_UPDATED,
      entityType: 'Ticket',
      entityId: ticket.id,
      actorId: actor.id,
      metadata: {
        code: ticket.code,
        operation: 'ADD',
        employeeCode: employee.employeeCode,
        manHours: entry.manHours,
      },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return entry;
  }

  async deleteManpower(
    ticketId: string,
    manpowerId: string,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const row = await this.prisma.ticketManpower.findFirst({
      where: { id: manpowerId, ticketId },
      include: { ticket: { select: { status: true } } },
    });
    if (!row) throw new NotFoundException('Manpower record not found');
    this.assertTicketEditable(row.ticket.status, 'delete manpower');

    await this.prisma.ticketManpower.delete({ where: { id: manpowerId } });
    await this.audit.record({
      action: AuditAction.TICKET_MANPOWER_UPDATED,
      entityType: 'Ticket',
      entityId: ticketId,
      actorId: actor.id,
      metadata: { operation: 'DELETE', manpowerId },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return { ok: true };
  }

  // --- Work Done ---
  async addWorkDone(
    ticketId: string,
    dto: AddTicketWorkDoneDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Work order not found');
    this.assertTicketEditable(ticket.status, 'add work done entries');

    const count = await this.prisma.ticketWorkDone.count({ where: { ticketId } });

    const entry = await this.prisma.ticketWorkDone.create({
      data: {
        ticketId,
        stepNumber: dto.stepNumber ?? count + 1,
        description: dto.description.trim(),
        rootCause: dto.rootCause?.trim() || null,
        actionTaken: dto.actionTaken?.trim() || null,
        testResult: dto.testResult?.trim() || null,
        completedById: actor.id,
      },
      include: {
        completedBy: { select: USER_SUMMARY_SELECT },
      },
    });

    await this.audit.record({
      action: AuditAction.TICKET_WORKDONE_UPDATED,
      entityType: 'Ticket',
      entityId: ticket.id,
      actorId: actor.id,
      metadata: {
        code: ticket.code,
        operation: 'ADD',
        stepNumber: entry.stepNumber,
      },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return entry;
  }

  async deleteWorkDone(
    ticketId: string,
    workDoneId: string,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const row = await this.prisma.ticketWorkDone.findFirst({
      where: { id: workDoneId, ticketId },
      include: { ticket: { select: { status: true } } },
    });
    if (!row) throw new NotFoundException('Work done entry not found');
    this.assertTicketEditable(row.ticket.status, 'delete work done entries');

    await this.prisma.ticketWorkDone.delete({ where: { id: workDoneId } });
    await this.audit.record({
      action: AuditAction.TICKET_WORKDONE_UPDATED,
      entityType: 'Ticket',
      entityId: ticketId,
      actorId: actor.id,
      metadata: { operation: 'DELETE', workDoneId },
      ipAddress,
    });

    const refreshed = await this.findOne(ticketId);
    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, refreshed);
    return { ok: true };
  }

  // --- Comments ---
  async addComment(
    id: string,
    dto: CreateCommentDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id } });
    if (!ticket) throw new NotFoundException('Work order not found');

    const comment = await this.prisma.ticketComment.create({
      data: {
        ticketId: id,
        authorId: actor.id,
        body: dto.body.trim(),
      },
      include: {
        author: { select: USER_SUMMARY_SELECT },
      },
    });

    await this.audit.record({
      action: AuditAction.TICKET_COMMENTED,
      entityType: 'Ticket',
      entityId: ticket.id,
      actorId: actor.id,
      metadata: { code: ticket.code, commentId: comment.id },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_COMMENTED, comment);
    return comment;
  }
}
