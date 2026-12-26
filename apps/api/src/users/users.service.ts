import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, RoleCode } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateUserDto, UpdateUserRoleDto } from './dto/users.dto';

const ROLE_RANK: Record<RoleCode, number> = {
  SUPER_ADMIN: 100,
  ADMIN: 80,
  SUPERVISOR: 60,
  FOREMAN: 50,
  LEADER_TECHNICIAN: 40,
  TECHNICIAN: 30,
  GUEST: 10,
};

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
  employee: {
    select: {
      id: true,
      employeeCode: true,
      position: { select: { title: true } },
      department: { select: { name: true } },
    },
  },
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async findAll() {
    const users = await this.prisma.user.findMany({
      select: USER_SELECT,
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      isActive: u.isActive,
      createdAt: u.createdAt,
      employee: u.employee
        ? {
            id: u.employee.id,
            employeeCode: u.employee.employeeCode,
            positionTitle: u.employee.position?.title ?? null,
            departmentName: u.employee.department?.name ?? null,
          }
        : null,
    }));
  }

  async create(dto: CreateUserDto, actor: AuthenticatedUser, ipAddress?: string) {
    const email = dto.email.toLowerCase().trim();
    const targetRole = dto.role ?? RoleCode.TECHNICIAN;

    if (actor.role !== RoleCode.SUPER_ADMIN) {
      if (ROLE_RANK[targetRole] >= ROLE_RANK[actor.role]) {
        throw new ForbiddenException(
          `You cannot create an account with role ${targetRole}`,
        );
      }
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    const roleRecord = await this.prisma.role.findUnique({ where: { code: targetRole } });
    if (!roleRecord) {
      throw new BadRequestException(`Role ${targetRole} is not registered`);
    }
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        role: targetRole,
        roleId: roleRecord.id,
      },
      select: USER_SELECT,
    });

    await this.audit.record({
      action: AuditAction.USER_CREATED,
      entityType: 'User',
      entityId: user.id,
      actorId: actor.id,
      metadata: { email: user.email, role: user.role },
      ipAddress,
    });

    return user;
  }

  async updateRole(
    userId: string,
    dto: UpdateUserRoleDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    if (userId === actor.id) {
      if (dto.role !== existing.role || dto.isActive === false) {
        throw new ForbiddenException('You cannot change your own role or deactivate yourself');
      }
    }

    if (actor.role !== RoleCode.SUPER_ADMIN) {
      if (
        ROLE_RANK[existing.role] >= ROLE_RANK[actor.role] ||
        ROLE_RANK[dto.role] >= ROLE_RANK[actor.role]
      ) {
        throw new ForbiddenException(
          'You do not have sufficient role hierarchy to modify or assign this role',
        );
      }
    }

    const roleRecord = await this.prisma.role.findUnique({ where: { code: dto.role } });
    if (!roleRecord) {
      throw new BadRequestException(`Role ${dto.role} is not registered`);
    }

    const roleChanged = existing.role !== dto.role;
    const statusChanged =
      typeof dto.isActive === 'boolean' && dto.isActive !== existing.isActive;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (roleChanged || (statusChanged && dto.isActive === false)) {
        await tx.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return tx.user.update({
        where: { id: userId },
        data: {
          role: dto.role,
          roleId: roleRecord.id,
          ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
        },
        select: USER_SELECT,
      });
    });

    if (roleChanged || (statusChanged && dto.isActive === false)) {
      this.realtime.disconnectUser(userId);
    }

    await this.audit.record({
      action: AuditAction.USER_ROLE_CHANGED,
      entityType: 'User',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        previousRole: existing.role,
        newRole: updated.role,
        isActive: updated.isActive,
      },
      ipAddress,
    });

    return updated;
  }

  async listActiveSessions(userId: string, actor: AuthenticatedUser) {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');

    if (
      actor.role !== RoleCode.SUPER_ADMIN &&
      userId !== actor.id &&
      ROLE_RANK[target.role] >= ROLE_RANK[actor.role]
    ) {
      throw new ForbiddenException('Insufficient role hierarchy to inspect sessions for this user');
    }

    const sessions = await this.prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    }));
  }

  async revokeUserSessions(
    userId: string,
    actor: AuthenticatedUser,
    ipAddress?: string,
    sessionId?: string,
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');

    if (
      actor.role !== RoleCode.SUPER_ADMIN &&
      userId !== actor.id &&
      ROLE_RANK[target.role] >= ROLE_RANK[actor.role]
    ) {
      throw new ForbiddenException('Insufficient role hierarchy to revoke sessions for this user');
    }

    const revoked = await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(sessionId ? { id: sessionId } : {}),
      },
      data: { revokedAt: new Date() },
    });

    if (!sessionId) {
      this.realtime.disconnectUser(userId);
    }

    await this.audit.record({
      action: AuditAction.USER_ROLE_CHANGED,
      entityType: 'UserSession',
      entityId: userId,
      actorId: actor.id,
      metadata: {
        operation: sessionId ? 'REVOKE_SINGLE_SESSION' : 'REVOKE_ALL_SESSIONS',
        targetEmail: target.email,
        sessionId: sessionId ?? null,
        revokedCount: revoked.count,
      },
      ipAddress,
    });

    return { ok: true, revokedCount: revoked.count };
  }
}
