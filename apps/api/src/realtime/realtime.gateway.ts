import { forwardRef, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { RoleCode } from '@prisma/client';
import { PERMISSIONS } from '@minecolabs/shared';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';

function validateWsCorsOrigin(
  requestOrigin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void,
) {
  const raw = process.env.CORS_ORIGIN?.trim();
  if (!raw) {
    callback(null, false);
    return;
  }
  const allowed = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (!requestOrigin || allowed.includes(requestOrigin)) {
    callback(null, true);
    return;
  }
  callback(null, false);
}

@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: validateWsCorsOrigin,
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => RbacService))
    private readonly rbac: RbacService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, role: true, isActive: true },
      });

      if (!user || !user.isActive) {
        this.logger.warn(`Rejected inactive/unknown socket user: ${client.id}`);
        client.disconnect(true);
        return;
      }

      const access = await this.rbac.getEffectiveUserAccess(user.id, user.role);
      const permissions = access.permissions;
      const isSuperAdmin = user.role === RoleCode.SUPER_ADMIN;

      client.data.user = {
        sub: user.id,
        email: user.email,
        role: user.role,
        permissions,
      };

      await client.join(`user:${user.id}`);
      await client.join(`role:${user.role}`);

      if (isSuperAdmin || permissions.includes(PERMISSIONS.TICKET_READ)) {
        await client.join('tickets');
        await client.join('operations');
      }
      if (isSuperAdmin || permissions.includes(PERMISSIONS.MONITORING_READ)) {
        await client.join('network-map');
      }
      if (isSuperAdmin || permissions.includes(PERMISSIONS.AUDIT_READ)) {
        await client.join('audit');
      }

      this.logger.log(`Client connected: ${client.id} (${user.email})`);
    } catch {
      this.logger.warn(`Rejected unauthorized socket connection: ${client.id}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client disconnected: ${client.id}`);
  }

  emitToOperations(event: string, payload: unknown) {
    this.server?.to('tickets').emit(event, payload);
  }

  emitToTickets(event: string, payload: unknown) {
    this.server?.to('tickets').emit(event, payload);
  }

  emitToAudit(event: string, payload: unknown) {
    this.server?.to('audit').emit(event, payload);
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  emitToFleet(event: string, payload: unknown) {
    this.server?.to('tickets').emit(event, payload);
  }

  emitToNetworkMap(event: string, payload: unknown) {
    this.server?.to('network-map').emit(event, payload);
  }

  disconnectUser(userId: string) {
    this.server?.in(`user:${userId}`).disconnectSockets(true);
  }
}
