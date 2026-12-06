import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, RoleCode, TicketPriority, TicketStatus } from '@prisma/client';
import { PERMISSIONS, SOCKET_EVENTS } from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  AssignTicketDto,
  CreateCommentDto,
  CreateTicketDto,
  UpdateTicketDto,
} from './dto/tickets.dto';

const USER_SUMMARY_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
};

const TICKET_INCLUDE = {
  reporter: { select: USER_SUMMARY_SELECT },
  assignee: { select: USER_SUMMARY_SELECT },
  approver: { select: USER_SUMMARY_SELECT },
};

@Injectable()
export class TicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private hasPermission(actor: AuthenticatedUser, perm: string): boolean {
    if (actor.role === RoleCode.SUPER_ADMIN) return true;
    return (actor.permissions ?? []).includes(perm);
  }

  private async generateCode(): Promise<string> {
    const count = await this.prisma.ticket.count();
    const randomSuffix = Math.floor(10 + Math.random() * 89);
    return `MC-${1001 + count}${randomSuffix}`;
  }

  async findAll(filters?: { status?: TicketStatus; priority?: TicketPriority }) {
    return this.prisma.ticket.findMany({
      where: {
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.priority ? { priority: filters.priority } : {}),
      },
      include: TICKET_INCLUDE,
      orderBy: [{ updatedAt: 'desc' }],
    });
  }

  async findOne(id: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: {
        ...TICKET_INCLUDE,
        comments: {
          include: { author: { select: USER_SUMMARY_SELECT } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }
    return ticket;
  }

  async create(dto: CreateTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    const code = await this.generateCode();

    const ticket = await this.prisma.ticket.create({
      data: {
        code,
        title: dto.title.trim(),
        description: dto.description.trim(),
        siteArea: dto.siteArea?.trim() || null,
        priority: dto.priority ?? TicketPriority.MEDIUM,
        reporterId: actor.id,
        assigneeId: dto.assigneeId || null,
      },
      include: TICKET_INCLUDE,
    });

    await this.audit.record({
      action: AuditAction.TICKET_CREATED,
      entityType: 'Ticket',
      entityId: ticket.id,
      actorId: actor.id,
      metadata: {
        code: ticket.code,
        title: ticket.title,
        priority: ticket.priority,
        siteArea: ticket.siteArea,
      },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_CREATED, ticket);
    return ticket;
  }

  async update(id: string, dto: UpdateTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Ticket not found');
    }

    if (
      dto.status === TicketStatus.APPROVED &&
      !this.hasPermission(actor, PERMISSIONS.TICKET_APPROVE)
    ) {
      throw new ForbiddenException('Missing permission to approve tickets');
    }

    if (
      dto.status === TicketStatus.CLOSED &&
      !this.hasPermission(actor, PERMISSIONS.TICKET_CLOSE)
    ) {
      throw new ForbiddenException('Missing permission to close tickets');
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.siteArea !== undefined ? { siteArea: dto.siteArea.trim() || null } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: TICKET_INCLUDE,
    });

    let action: AuditAction = AuditAction.TICKET_UPDATED;
    if (dto.status === TicketStatus.PENDING_APPROVAL) {
      action = AuditAction.TICKET_SUBMITTED_FOR_APPROVAL;
    } else if (dto.status === TicketStatus.CLOSED) {
      action = AuditAction.TICKET_CLOSED;
    }

    await this.audit.record({
      action,
      entityType: 'Ticket',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        code: updated.code,
        previousStatus: existing.status,
        newStatus: updated.status,
        previousPriority: existing.priority,
        newPriority: updated.priority,
      },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, updated);
    return updated;
  }

  async assign(id: string, dto: AssignTicketDto, actor: AuthenticatedUser, ipAddress?: string) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Ticket not found');
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        assigneeId: dto.assigneeId ?? null,
        ...(existing.status === TicketStatus.OPEN && dto.assigneeId
          ? { status: TicketStatus.IN_PROGRESS }
          : {}),
      },
      include: TICKET_INCLUDE,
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
    return updated;
  }

  async approve(id: string, actor: AuthenticatedUser, ipAddress?: string) {
    const existing = await this.prisma.ticket.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Ticket not found');
    }
    if (existing.status === TicketStatus.CLOSED) {
      throw new BadRequestException('Cannot approve a closed ticket');
    }

    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        status: TicketStatus.APPROVED,
        approverId: actor.id,
        approvedAt: new Date(),
      },
      include: TICKET_INCLUDE,
    });

    await this.audit.record({
      action: AuditAction.TICKET_APPROVED,
      entityType: 'Ticket',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        code: updated.code,
        previousStatus: existing.status,
        approvedAt: updated.approvedAt?.toISOString(),
      },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_APPROVED, updated);
    return updated;
  }

  async addComment(
    id: string,
    dto: CreateCommentDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const ticket = await this.prisma.ticket.findUnique({ where: { id } });
    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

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
      metadata: {
        code: ticket.code,
        commentId: comment.id,
      },
      ipAddress,
    });

    this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_COMMENTED, comment);
    return comment;
  }
}
