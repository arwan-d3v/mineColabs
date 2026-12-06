import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditAction, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto, UpdateUserRoleDto } from './dto/users.dto';

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.user.findMany({
      select: USER_SELECT,
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
    });
  }

  async create(dto: CreateUserDto, actorId: string, ipAddress?: string) {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        role: dto.role ?? UserRole.TECHNICIAN,
      },
      select: USER_SELECT,
    });

    await this.audit.record({
      action: AuditAction.USER_CREATED,
      entityType: 'User',
      entityId: user.id,
      actorId,
      metadata: { email: user.email, role: user.role },
      ipAddress,
    });

    return user;
  }

  async updateRole(userId: string, dto: UpdateUserRoleDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        role: dto.role,
        ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
      },
      select: USER_SELECT,
    });

    await this.audit.record({
      action: AuditAction.USER_ROLE_CHANGED,
      entityType: 'User',
      entityId: updated.id,
      actorId,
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
