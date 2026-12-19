import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  EmploymentStatus,
  EmploymentType,
  RoleCode,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  UpdateEmployeeStatusDto,
} from './dto/employees.dto';

const EMPLOYEE_INCLUDE = {
  site: { select: { id: true, code: true, name: true } },
  department: { select: { id: true, code: true, name: true } },
  section: { select: { id: true, code: true, name: true } },
  position: {
    select: {
      id: true,
      code: true,
      title: true,
      gradeLevel: true,
      defaultRoleCode: true,
    },
  },
  supervisor: {
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      position: { select: { id: true, code: true, title: true, gradeLevel: true } },
    },
  },
  user: { select: { id: true, email: true, role: true, isActive: true } },
};

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '-');
  }

  private async assertNoSupervisorCycle(employeeId: string, candidateSupervisorId: string) {
    if (employeeId === candidateSupervisorId) {
      throw new BadRequestException('An employee cannot be their own supervisor');
    }

    let currentId: string | null = candidateSupervisorId;
    const visited = new Set<string>([employeeId]);

    while (currentId) {
      if (visited.has(currentId)) {
        throw new BadRequestException(
          'Circular reporting hierarchy detected — chosen supervisor reports to this employee',
        );
      }
      visited.add(currentId);
      const sup: { supervisorId: string | null } | null =
        await this.prisma.employee.findUnique({
          where: { id: currentId },
          select: { supervisorId: true },
        });
      currentId = sup?.supervisorId ?? null;
    }
  }

  findAll(filters?: {
    search?: string;
    siteId?: string;
    departmentId?: string;
    sectionId?: string;
    status?: EmploymentStatus;
    employmentType?: EmploymentType;
  }) {
    const search = filters?.search?.trim();
    return this.prisma.employee.findMany({
      where: {
        ...(filters?.siteId ? { siteId: filters.siteId } : {}),
        ...(filters?.departmentId ? { departmentId: filters.departmentId } : {}),
        ...(filters?.sectionId ? { sectionId: filters.sectionId } : {}),
        ...(filters?.status ? { employmentStatus: filters.status } : {}),
        ...(filters?.employmentType ? { employmentType: filters.employmentType } : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { employeeCode: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
                { nickname: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: EMPLOYEE_INCLUDE,
      orderBy: [{ employmentStatus: 'asc' }, { employeeCode: 'asc' }],
    });
  }

  async findOne(id: string) {
    const emp = await this.prisma.employee.findUnique({
      where: { id },
      include: {
        ...EMPLOYEE_INCLUDE,
        subordinates: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            position: {
              select: { id: true, code: true, title: true, gradeLevel: true },
            },
          },
          orderBy: { employeeCode: 'asc' },
        },
      },
    });
    if (!emp) {
      throw new NotFoundException('Employee not found');
    }
    return emp;
  }

  async create(dto: CreateEmployeeDto, actor: AuthenticatedUser, ipAddress?: string) {
    const employeeCode = this.normalizeCode(dto.employeeCode);
    const email = dto.email ? dto.email.toLowerCase().trim() : null;

    const existingCode = await this.prisma.employee.findUnique({
      where: { employeeCode },
    });
    if (existingCode) {
      throw new ConflictException(`Employee code ${employeeCode} already exists`);
    }

    if (email) {
      const existingEmail = await this.prisma.employee.findUnique({ where: { email } });
      if (existingEmail) {
        throw new ConflictException(`Employee with email ${email} already exists`);
      }
    }

    if (dto.createLoginAccount) {
      if (!email) {
        throw new BadRequestException(
          'Email is required when provisioning a linked login account',
        );
      }
      if (!dto.loginPassword) {
        throw new BadRequestException(
          'Password (min 8 chars) is required when provisioning a linked login account',
        );
      }
      const targetRole = dto.roleCode ?? RoleCode.TECHNICIAN;
      if (
        targetRole === RoleCode.SUPER_ADMIN &&
        actor.role !== RoleCode.SUPER_ADMIN
      ) {
        throw new ForbiddenException(
          'Only Super Admin can assign the SUPER_ADMIN role',
        );
      }
      const existingUser = await this.prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        throw new ConflictException(`A login account with email ${email} already exists`);
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      let userId: string | null = null;

      if (dto.createLoginAccount && email && dto.loginPassword) {
        const targetRole = dto.roleCode ?? RoleCode.TECHNICIAN;
        const roleRecord = await tx.role.findUnique({ where: { code: targetRole } });
        const passwordHash = await bcrypt.hash(dto.loginPassword, 12);

        const user = await tx.user.create({
          data: {
            email,
            fullName: dto.fullName.trim(),
            passwordHash,
            role: targetRole,
            roleId: roleRecord?.id ?? null,
          },
        });
        userId = user.id;
      }

      return tx.employee.create({
        data: {
          employeeCode,
          fullName: dto.fullName.trim(),
          nickname: dto.nickname?.trim() || null,
          email,
          phone: dto.phone?.trim() || null,
          emergencyContactName: dto.emergencyContactName?.trim() || null,
          emergencyContactPhone: dto.emergencyContactPhone?.trim() || null,
          employmentType: dto.employmentType ?? EmploymentType.PERMANENT,
          employmentStatus: dto.employmentStatus ?? EmploymentStatus.ACTIVE,
          hireDate: dto.hireDate ? new Date(dto.hireDate) : null,
          workPatternLabel: dto.workPatternLabel?.trim() || '5:2',
          defaultShiftLabel: dto.defaultShiftLabel?.trim() || 'SHIFT_PAGI',
          isOnCallEligible: dto.isOnCallEligible ?? false,
          siteId: dto.siteId || null,
          departmentId: dto.departmentId || null,
          sectionId: dto.sectionId || null,
          positionId: dto.positionId || null,
          supervisorId: dto.supervisorId || null,
          userId,
        },
        include: EMPLOYEE_INCLUDE,
      });
    });

    await this.audit.record({
      action: AuditAction.EMPLOYEE_CREATED,
      entityType: 'Employee',
      entityId: created.id,
      actorId: actor.id,
      metadata: {
        employeeCode: created.employeeCode,
        fullName: created.fullName,
        departmentId: created.departmentId,
        positionId: created.positionId,
        createdLoginAccount: Boolean(created.userId),
      },
      ipAddress,
    });

    return created;
  }

  async update(
    id: string,
    dto: UpdateEmployeeDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.employee.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Employee not found');

    if (dto.supervisorId) {
      await this.assertNoSupervisorCycle(id, dto.supervisorId);
    }

    const email =
      dto.email === undefined
        ? undefined
        : dto.email
          ? dto.email.toLowerCase().trim()
          : null;

    if (email && email !== existing.email) {
      const conflict = await this.prisma.employee.findUnique({ where: { email } });
      if (conflict) {
        throw new ConflictException(`Email ${email} is already used by another employee`);
      }
    }

    if (
      dto.employmentStatus !== undefined &&
      dto.employmentStatus !== existing.employmentStatus
    ) {
      throw new BadRequestException(
        'Use PATCH /employees/:id/status to change employment status',
      );
    }

    if (dto.userId !== undefined && dto.userId !== existing.userId) {
      if (dto.userId) {
        const targetUser = await this.prisma.user.findUnique({
          where: { id: dto.userId },
          include: { employee: { select: { id: true } } },
        });
        if (!targetUser) {
          throw new NotFoundException('Target user account not found');
        }
        if (targetUser.role === RoleCode.SUPER_ADMIN && actor.role !== RoleCode.SUPER_ADMIN) {
          throw new ForbiddenException('Only Super Admin can link a SUPER_ADMIN account');
        }
        if (targetUser.employee && targetUser.employee.id !== id) {
          throw new ConflictException('Target user account is already linked to another employee');
        }
      } else if (existing.userId) {
        const prevUser = await this.prisma.user.findUnique({
          where: { id: existing.userId },
          select: { role: true },
        });
        if (prevUser?.role === RoleCode.SUPER_ADMIN && actor.role !== RoleCode.SUPER_ADMIN) {
          throw new ForbiddenException('Only Super Admin can unlink a SUPER_ADMIN account');
        }
      }
    }

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.nickname !== undefined ? { nickname: dto.nickname?.trim() || null } : {}),
        ...(email !== undefined ? { email } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.emergencyContactName !== undefined
          ? { emergencyContactName: dto.emergencyContactName?.trim() || null }
          : {}),
        ...(dto.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: dto.emergencyContactPhone?.trim() || null }
          : {}),
        ...(dto.employmentType !== undefined ? { employmentType: dto.employmentType } : {}),
        ...(dto.hireDate !== undefined
          ? { hireDate: dto.hireDate ? new Date(dto.hireDate) : null }
          : {}),
        ...(dto.terminationDate !== undefined
          ? { terminationDate: dto.terminationDate ? new Date(dto.terminationDate) : null }
          : {}),
        ...(dto.workPatternLabel !== undefined
          ? { workPatternLabel: dto.workPatternLabel?.trim() || null }
          : {}),
        ...(dto.defaultShiftLabel !== undefined
          ? { defaultShiftLabel: dto.defaultShiftLabel?.trim() || null }
          : {}),
        ...(dto.isOnCallEligible !== undefined
          ? { isOnCallEligible: dto.isOnCallEligible }
          : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId || null } : {}),
        ...(dto.departmentId !== undefined
          ? { departmentId: dto.departmentId || null }
          : {}),
        ...(dto.sectionId !== undefined ? { sectionId: dto.sectionId || null } : {}),
        ...(dto.positionId !== undefined ? { positionId: dto.positionId || null } : {}),
        ...(dto.supervisorId !== undefined
          ? { supervisorId: dto.supervisorId || null }
          : {}),
        ...(dto.userId !== undefined ? { userId: dto.userId || null } : {}),
      },
      include: EMPLOYEE_INCLUDE,
    });

    await this.audit.record({
      action: AuditAction.EMPLOYEE_UPDATED,
      entityType: 'Employee',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        employeeCode: updated.employeeCode,
        departmentId: updated.departmentId,
        positionId: updated.positionId,
        supervisorId: updated.supervisorId,
        previousUserId: existing.userId,
        newUserId: updated.userId,
      },
      ipAddress,
    });

    return updated;
  }

  async updateStatus(
    id: string,
    dto: UpdateEmployeeStatusDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.employee.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Employee not found');

    const shouldDeactivateUser =
      Boolean(dto.deactivateLinkedUser) &&
      Boolean(existing.userId) &&
      (dto.employmentStatus === EmploymentStatus.RESIGNED ||
        dto.employmentStatus === EmploymentStatus.SUSPENDED);

    if (shouldDeactivateUser && existing.userId) {
      const linkedUser = await this.prisma.user.findUnique({
        where: { id: existing.userId },
        select: { role: true },
      });
      if (linkedUser?.role === RoleCode.SUPER_ADMIN && actor.role !== RoleCode.SUPER_ADMIN) {
        throw new ForbiddenException('Only Super Admin can deactivate a SUPER_ADMIN account');
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (shouldDeactivateUser && existing.userId) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { isActive: false },
        });
        await tx.refreshToken.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return tx.employee.update({
        where: { id },
        data: {
          employmentStatus: dto.employmentStatus,
          ...(dto.employmentStatus === EmploymentStatus.RESIGNED
            ? { terminationDate: new Date() }
            : {}),
        },
        include: EMPLOYEE_INCLUDE,
      });
    });

    if (shouldDeactivateUser && existing.userId) {
      this.realtime.disconnectUser(existing.userId);
    }

    await this.audit.record({
      action: AuditAction.EMPLOYEE_STATUS_CHANGED,
      entityType: 'Employee',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        employeeCode: updated.employeeCode,
        previousStatus: existing.employmentStatus,
        newStatus: updated.employmentStatus,
        deactivatedUser: Boolean(dto.deactivateLinkedUser && existing.userId),
      },
      ipAddress,
    });

    return updated;
  }
}
