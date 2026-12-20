import { forwardRef, Inject, Injectable } from '@nestjs/common';
import { AuditAction, Prisma } from '@prisma/client';
import { SOCKET_EVENTS } from '@minecolabs/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface RecordAuditParams {
  action: AuditAction;
  entityType: string;
  entityId: string;
  actorId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => RealtimeGateway))
    private readonly realtime: RealtimeGateway,
  ) {}

  async record(params: RecordAuditParams) {
    const entry = await this.prisma.auditLog.create({
      data: {
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        actorId: params.actorId ?? null,
        metadata: params.metadata ?? Prisma.JsonNull,
        ipAddress: params.ipAddress ?? null,
      },
      include: {
        actor: {
          select: { id: true, email: true, fullName: true, role: true },
        },
      },
    });

    const { ipAddress: _ipAddress, ...safePayload } = entry;
    this.realtime.emitToAudit(SOCKET_EVENTS.AUDIT_LOGGED, safePayload);
    return entry;
  }

  async findRecent(limit = 50, entityId?: string) {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    return this.prisma.auditLog.findMany({
      where: entityId ? { entityId } : undefined,
      take: safeLimit,
      orderBy: { createdAt: 'desc' },
      include: {
        actor: {
          select: { id: true, email: true, fullName: true, role: true },
        },
      },
    });
  }
}
