import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, RoleCode } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RbacService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => AuditService))
    private readonly audit: AuditService,
  ) {}

  async getPermissionsForRole(roleCode: RoleCode): Promise<string[]> {
    if (roleCode === RoleCode.SUPER_ADMIN) {
      const allPerms = await this.prisma.permission.findMany({
        select: { code: true },
      });
      return allPerms.map((p) => p.code);
    }

    const role = await this.prisma.role.findUnique({
      where: { code: roleCode },
      include: {
        permissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });

    if (!role) return [];
    return role.permissions.map((rp) => rp.permission.code);
  }

  async getMatrix() {
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({
        orderBy: { level: 'desc' },
        include: {
          permissions: {
            include: { permission: { select: { code: true } } },
          },
          _count: { select: { users: true } },
        },
      }),
      this.prisma.permission.findMany({
        orderBy: [{ module: 'asc' }, { code: 'asc' }],
      }),
    ]);

    return {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        level: r.level,
        isSystem: r.isSystem,
        isPublic: r.isPublic,
        permissions: r.permissions.map((rp) => rp.permission.code),
        userCount: r._count.users,
      })),
      permissions,
    };
  }

  async updateRolePermissions(
    roleCode: RoleCode,
    permissionCodes: string[],
    actorId: string,
    ipAddress?: string,
  ) {
    if (roleCode === RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        'SUPER_ADMIN always retains full permissions and cannot be restricted',
      );
    }

    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role) {
      throw new NotFoundException(`Role ${roleCode} not found`);
    }

    const validPermissions = await this.prisma.permission.findMany({
      where: { code: { in: permissionCodes } },
      select: { id: true, code: true },
    });

    if (validPermissions.length !== permissionCodes.length) {
      const foundSet = new Set(validPermissions.map((p) => p.code));
      const invalid = permissionCodes.filter((c) => !foundSet.has(c));
      throw new BadRequestException(`Unknown permission code(s): ${invalid.join(', ')}`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (validPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: validPermissions.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
        });
      }
    });

    await this.audit.record({
      action: AuditAction.ROLE_PERMISSIONS_UPDATED,
      entityType: 'Role',
      entityId: role.id,
      actorId,
      metadata: {
        roleCode,
        permissions: permissionCodes,
      },
      ipAddress,
    });

    return this.getMatrix();
  }
}
