import {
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
import { CreateUserDto, UpdateUserRoleDto } from './dto/users.dto';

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

    if (targetRole === RoleCode.SUPER_ADMIN && actor.role !== RoleCode.SUPER_ADMIN) {
      throw new ForbiddenException('Only Super Admin can create a SUPER_ADMIN account');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    const roleRecord = await this.prisma.role.findUnique({ where: { code: targetRole } });
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        role: targetRole,
        roleId: roleRecord?.id ?? null,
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

    if (
      (existing.role === RoleCode.SUPER_ADMIN || dto.role === RoleCode.SUPER_ADMIN) &&
      actor.role !== RoleCode.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Only Super Admin can modify or assign the SUPER_ADMIN role',
      );
    }

    const roleRecord = await this.prisma.role.findUnique({ where: { code: dto.role } });
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        role: dto.role,
        roleId: roleRecord?.id ?? null,
        ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
      },
      select: USER_SELECT,
    });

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
}
