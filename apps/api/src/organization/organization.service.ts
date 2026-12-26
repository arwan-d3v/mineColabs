import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, EmploymentStatus, RoleCode } from '@prisma/client';
import { OrgTreeNodeDto } from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateDepartmentDto,
  CreatePositionDto,
  CreateSectionDto,
  CreateSiteDto,
  UpdateDepartmentDto,
  UpdatePositionDto,
  UpdateSectionDto,
  UpdateSiteDto,
} from './dto/organization.dto';

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '-');
  }

  // --- Sites ---
  findSites() {
    return this.prisma.site.findMany({
      include: { _count: { select: { departments: true, employees: true } } },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
  }

  async createSite(dto: CreateSiteDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.site.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Site code ${code} already exists`);

    const site = await this.prisma.site.create({
      data: {
        code,
        name: dto.name.trim(),
        region: dto.region?.trim() || null,
        address: dto.address?.trim() || null,
      },
      include: { _count: { select: { departments: true, employees: true } } },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_CREATED,
      entityType: 'Site',
      entityId: site.id,
      actorId,
      metadata: { code: site.code, name: site.name },
      ipAddress,
    });
    return site;
  }

  async updateSite(id: string, dto: UpdateSiteDto, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.site.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Site not found');

    const site = await this.prisma.site.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.region !== undefined ? { region: dto.region?.trim() || null } : {}),
        ...(dto.address !== undefined ? { address: dto.address?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: { _count: { select: { departments: true, employees: true } } },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_UPDATED,
      entityType: 'Site',
      entityId: site.id,
      actorId,
      metadata: { code: site.code, isActive: site.isActive },
      ipAddress,
    });
    return site;
  }

  // --- Departments ---
  findDepartments() {
    return this.prisma.department.findMany({
      include: {
        site: { select: { id: true, code: true, name: true } },
        headEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        _count: { select: { sections: true, employees: true } },
      },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
  }

  async createDepartment(dto: CreateDepartmentDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.department.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Department code ${code} already exists`);

    const dept = await this.prisma.department.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        siteId: dto.siteId || null,
        headEmployeeId: dto.headEmployeeId || null,
      },
      include: {
        site: { select: { id: true, code: true, name: true } },
        headEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        _count: { select: { sections: true, employees: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_CREATED,
      entityType: 'Department',
      entityId: dept.id,
      actorId,
      metadata: { code: dept.code, name: dept.name },
      ipAddress,
    });
    return dept;
  }

  async updateDepartment(
    id: string,
    dto: UpdateDepartmentDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.department.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Department not found');

    const dept = await this.prisma.department.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId || null } : {}),
        ...(dto.headEmployeeId !== undefined
          ? { headEmployeeId: dto.headEmployeeId || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        site: { select: { id: true, code: true, name: true } },
        headEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        _count: { select: { sections: true, employees: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_UPDATED,
      entityType: 'Department',
      entityId: dept.id,
      actorId,
      metadata: { code: dept.code, isActive: dept.isActive },
      ipAddress,
    });
    return dept;
  }

  // --- Sections ---
  findSections(departmentId?: string) {
    return this.prisma.section.findMany({
      where: departmentId ? { departmentId } : undefined,
      include: {
        department: { select: { id: true, code: true, name: true } },
        leadEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        _count: { select: { employees: true } },
      },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
  }

  async createSection(dto: CreateSectionDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.section.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Section code ${code} already exists`);

    const section = await this.prisma.section.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        departmentId: dto.departmentId,
        leadEmployeeId: dto.leadEmployeeId || null,
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        leadEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        _count: { select: { employees: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_CREATED,
      entityType: 'Section',
      entityId: section.id,
      actorId,
      metadata: { code: section.code, name: section.name },
      ipAddress,
    });
    return section;
  }

  async updateSection(
    id: string,
    dto: UpdateSectionDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.section.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Section not found');

    const section = await this.prisma.section.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
        ...(dto.leadEmployeeId !== undefined
          ? { leadEmployeeId: dto.leadEmployeeId || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        leadEmployee: { select: { id: true, employeeCode: true, fullName: true } },
        _count: { select: { employees: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_UPDATED,
      entityType: 'Section',
      entityId: section.id,
      actorId,
      metadata: { code: section.code, isActive: section.isActive },
      ipAddress,
    });
    return section;
  }

  // --- Positions ---
  findPositions() {
    return this.prisma.position.findMany({
      include: {
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { employees: true } },
      },
      orderBy: [{ isActive: 'desc' }, { gradeLevel: 'desc' }, { title: 'asc' }],
    });
  }

  async createPosition(
    dto: CreatePositionDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    if (
      dto.defaultRoleCode === RoleCode.SUPER_ADMIN &&
      actor.role !== RoleCode.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Hanya Super Admin yang dapat menetapkan defaultRoleCode SUPER_ADMIN pada jabatan.',
      );
    }

    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.position.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Position code ${code} already exists`);

    const position = await this.prisma.position.create({
      data: {
        code,
        title: dto.title.trim(),
        gradeLevel: dto.gradeLevel ?? 1,
        defaultRoleCode: dto.defaultRoleCode,
        departmentId: dto.departmentId || null,
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { employees: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_CREATED,
      entityType: 'Position',
      entityId: position.id,
      actorId: actor.id,
      metadata: {
        code: position.code,
        title: position.title,
        defaultRoleCode: position.defaultRoleCode,
      },
      ipAddress,
    });
    return position;
  }

  async updatePosition(
    id: string,
    dto: UpdatePositionDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.position.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Position not found');

    if (
      dto.defaultRoleCode === RoleCode.SUPER_ADMIN &&
      actor.role !== RoleCode.SUPER_ADMIN
    ) {
      throw new ForbiddenException(
        'Hanya Super Admin yang dapat menetapkan defaultRoleCode SUPER_ADMIN pada jabatan.',
      );
    }

    const position = await this.prisma.position.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.gradeLevel !== undefined ? { gradeLevel: dto.gradeLevel } : {}),
        ...(dto.defaultRoleCode !== undefined
          ? { defaultRoleCode: dto.defaultRoleCode }
          : {}),
        ...(dto.departmentId !== undefined
          ? { departmentId: dto.departmentId || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { employees: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.ORG_ENTITY_UPDATED,
      entityType: 'Position',
      entityId: position.id,
      actorId: actor.id,
      metadata: {
        code: position.code,
        defaultRoleCode: position.defaultRoleCode,
        isActive: position.isActive,
      },
      ipAddress,
    });
    return position;
  }

  // --- Reporting Org Tree ---
  async getReportingTree(includeInactive = false): Promise<OrgTreeNodeDto[]> {
    const employees = await this.prisma.employee.findMany({
      where: includeInactive
        ? undefined
        : {
            employmentStatus: {
              in: [EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE],
            },
          },
      include: {
        site: { select: { name: true } },
        department: { select: { name: true } },
        section: { select: { name: true } },
        position: { select: { title: true, gradeLevel: true } },
        user: { select: { role: true } },
      },
      orderBy: [{ employeeCode: 'asc' }],
    });

    const nodeMap = new Map<string, OrgTreeNodeDto>();
    const supervisorMap = new Map<string, string | null>();

    for (const emp of employees) {
      nodeMap.set(emp.id, {
        id: emp.id,
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        employmentStatus: emp.employmentStatus as unknown as OrgTreeNodeDto['employmentStatus'],
        workPatternLabel: emp.workPatternLabel,
        isOnCallEligible: emp.isOnCallEligible,
        positionTitle: emp.position?.title ?? null,
        gradeLevel: emp.position?.gradeLevel ?? 0,
        departmentName: emp.department?.name ?? null,
        sectionName: emp.section?.name ?? null,
        siteName: emp.site?.name ?? null,
        roleCode: (emp.user?.role as unknown as OrgTreeNodeDto['roleCode']) ?? null,
        children: [],
      });
      supervisorMap.set(emp.id, emp.supervisorId);
    }

    const roots: OrgTreeNodeDto[] = [];
    for (const [id, node] of nodeMap.entries()) {
      const supId = supervisorMap.get(id);
      if (supId && supId !== id && nodeMap.has(supId)) {
        nodeMap.get(supId)!.children.push(node);
      } else {
        roots.push(node);
      }
    }

    const sortTree = (nodes: OrgTreeNodeDto[]) => {
      nodes.sort(
        (a, b) =>
          b.gradeLevel - a.gradeLevel || a.employeeCode.localeCompare(b.employeeCode),
      );
      nodes.forEach((n) => sortTree(n.children));
    };
    sortTree(roots);

    return roots;
  }
}
