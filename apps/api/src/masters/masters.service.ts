import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, EquipmentStatus, TicketStatus, WorkType } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateEquipmentDto,
  CreateMaterialCatalogDto,
  CreateTicketCategoryDto,
  UpdateEquipmentDto,
  UpdateMaterialCatalogDto,
  UpdateTicketCategoryDto,
} from './dto/masters.dto';

@Injectable()
export class MastersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '-');
  }

  // --- Equipment ---
  findEquipment(includeInactive = false) {
    return this.prisma.equipment.findMany({
      where: includeInactive ? undefined : { isActive: true },
      include: {
        site: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { tickets: true } },
      },
      orderBy: [{ isActive: 'desc' }, { assetCode: 'asc' }],
    });
  }

  async createEquipment(dto: CreateEquipmentDto, actorId: string, ipAddress?: string) {
    const assetCode = this.normalizeCode(dto.assetCode);
    const exists = await this.prisma.equipment.findUnique({ where: { assetCode } });
    if (exists) throw new ConflictException(`Equipment asset code ${assetCode} already exists`);

    const cleanSerial = dto.serialNumber?.trim() || null;
    if (cleanSerial) {
      const dupSerial = await this.prisma.equipment.findUnique({
        where: { serialNumber: cleanSerial },
        select: { id: true, assetCode: true },
      });
      if (dupSerial) {
        throw new ConflictException(
          `Serial number ${cleanSerial} sudah terdaftar pada aset ${dupSerial.assetCode}`,
        );
      }
    }

    const item = await this.prisma.equipment.create({
      data: {
        assetCode,
        name: dto.name.trim(),
        category: dto.category.trim().toUpperCase(),
        model: dto.model?.trim() || null,
        serialNumber: cleanSerial,
        status: dto.status ?? EquipmentStatus.RUNNING,
        siteId: dto.siteId || null,
        departmentId: dto.departmentId || null,
      },
      include: {
        site: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { tickets: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_CREATED,
      entityType: 'Equipment',
      entityId: item.id,
      actorId,
      metadata: { assetCode: item.assetCode, name: item.name, status: item.status },
      ipAddress,
    });
    return item;
  }

  async updateEquipment(
    id: string,
    dto: UpdateEquipmentDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.equipment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Equipment not found');

    if (dto.isActive === false && existing.isActive) {
      const activeTickets = await this.prisma.ticket.count({
        where: {
          equipmentId: id,
          status: { notIn: [TicketStatus.CLOSED, TicketStatus.CANCELLED] },
        },
      });
      if (activeTickets > 0) {
        throw new BadRequestException(
          `Equipment ${existing.assetCode} masih memiliki ${activeTickets} Work Order aktif dan tidak dapat dinonaktifkan.`,
        );
      }
    }

    const nextSerial =
      dto.serialNumber !== undefined ? dto.serialNumber?.trim() || null : undefined;
    if (nextSerial && nextSerial !== existing.serialNumber) {
      const dupSerial = await this.prisma.equipment.findUnique({
        where: { serialNumber: nextSerial },
        select: { id: true, assetCode: true },
      });
      if (dupSerial && dupSerial.id !== id) {
        throw new ConflictException(
          `Serial number ${nextSerial} sudah terdaftar pada aset ${dupSerial.assetCode}`,
        );
      }
    }

    const item = await this.prisma.equipment.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim().toUpperCase() } : {}),
        ...(dto.model !== undefined ? { model: dto.model?.trim() || null } : {}),
        ...(nextSerial !== undefined ? { serialNumber: nextSerial } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId || null } : {}),
        ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        site: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { tickets: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_UPDATED,
      entityType: 'Equipment',
      entityId: item.id,
      actorId,
      metadata: { assetCode: item.assetCode, status: item.status, isActive: item.isActive },
      ipAddress,
    });
    return item;
  }

  // --- Ticket Categories / Failure Modes ---
  findCategories(includeInactive = false) {
    return this.prisma.ticketCategory.findMany({
      where: includeInactive ? undefined : { isActive: true },
      include: { _count: { select: { tickets: true } } },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    });
  }

  async createCategory(dto: CreateTicketCategoryDto, actorId: string, ipAddress?: string) {
    const code = this.normalizeCode(dto.code);
    const exists = await this.prisma.ticketCategory.findUnique({ where: { code } });
    if (exists) throw new ConflictException(`Category code ${code} already exists`);

    const item = await this.prisma.ticketCategory.create({
      data: {
        code,
        name: dto.name.trim(),
        workType: dto.workType ?? WorkType.CORRECTIVE,
        defaultSlaHours: dto.defaultSlaHours ?? 24,
      },
      include: { _count: { select: { tickets: true } } },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_CREATED,
      entityType: 'TicketCategory',
      entityId: item.id,
      actorId,
      metadata: { code: item.code, name: item.name, workType: item.workType },
      ipAddress,
    });
    return item;
  }

  async updateCategory(
    id: string,
    dto: UpdateTicketCategoryDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.ticketCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Ticket category not found');

    if (dto.isActive === false && existing.isActive) {
      const activeTickets = await this.prisma.ticket.count({
        where: {
          categoryId: id,
          status: { notIn: [TicketStatus.CLOSED, TicketStatus.CANCELLED] },
        },
      });
      if (activeTickets > 0) {
        throw new BadRequestException(
          `Kategori ${existing.code} masih digunakan oleh ${activeTickets} Work Order aktif.`,
        );
      }
    }

    const item = await this.prisma.ticketCategory.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.workType !== undefined ? { workType: dto.workType } : {}),
        ...(dto.defaultSlaHours !== undefined
          ? { defaultSlaHours: dto.defaultSlaHours }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: { _count: { select: { tickets: true } } },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_UPDATED,
      entityType: 'TicketCategory',
      entityId: item.id,
      actorId,
      metadata: { code: item.code, isActive: item.isActive },
      ipAddress,
    });
    return item;
  }

  // --- Material / Sparepart Catalog ---
  findMaterials(includeInactive = false) {
    return this.prisma.materialCatalog.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ isActive: 'desc' }, { partNumber: 'asc' }],
    });
  }

  async createMaterial(dto: CreateMaterialCatalogDto, actorId: string, ipAddress?: string) {
    const partNumber = this.normalizeCode(dto.partNumber);
    const exists = await this.prisma.materialCatalog.findUnique({ where: { partNumber } });
    if (exists) throw new ConflictException(`Part number ${partNumber} already exists`);

    const item = await this.prisma.materialCatalog.create({
      data: {
        partNumber,
        name: dto.name.trim(),
        specification: dto.specification?.trim() || null,
        unit: dto.unit?.trim() || 'pcs',
        category: dto.category?.trim() || null,
      },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_CREATED,
      entityType: 'MaterialCatalog',
      entityId: item.id,
      actorId,
      metadata: { partNumber: item.partNumber, name: item.name, unit: item.unit },
      ipAddress,
    });
    return item;
  }

  async updateMaterial(
    id: string,
    dto: UpdateMaterialCatalogDto,
    actorId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.materialCatalog.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Material catalog item not found');

    if (dto.isActive === false && existing.isActive) {
      const activeRefs = await this.prisma.ticketMaterial.count({
        where: {
          materialId: id,
          ticket: { status: { notIn: [TicketStatus.CLOSED, TicketStatus.CANCELLED] } },
        },
      });
      if (activeRefs > 0) {
        throw new BadRequestException(
          `Material ${existing.partNumber} masih terpasang/diminta pada ${activeRefs} Work Order aktif.`,
        );
      }
    }

    const item = await this.prisma.materialCatalog.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.specification !== undefined
          ? { specification: dto.specification?.trim() || null }
          : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category?.trim() || null } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_UPDATED,
      entityType: 'MaterialCatalog',
      entityId: item.id,
      actorId,
      metadata: { partNumber: item.partNumber, isActive: item.isActive },
      ipAddress,
    });
    return item;
  }
}
