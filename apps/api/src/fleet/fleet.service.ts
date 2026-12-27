import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  DefectReportStatus,
  MediaEntityType,
  NotificationCategory,
  NotificationSeverity,
  PrestartItemSeverity,
  PrestartOverallStatus,
  RoleCode,
  TicketPriority,
  VehicleStatus,
  WorkType,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import {
  evaluateExpiryAlertTier,
  evaluatePrestartSafetyInterlock,
  FleetOverviewDto,
  PrestartAnswerResultInput,
  PrestartSeverityInput,
  SOCKET_EVENTS,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { MediaService } from '../media/media.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { TicketsService } from '../tickets/tickets.service';
import {
  CreateManualDefectDto,
  CreatePrestartTemplateDto,
  CreateVehicleDto,
  RestoreVehicleDto,
  SubmitPrestartDto,
  UpdateVehicleDto,
} from './dto/fleet.dto';

const USER_BRIEF = {
  id: true,
  email: true,
  fullName: true,
  role: true,
};

const DEFAULT_LV_P2H_ITEMS: Array<{
  section: string;
  orderIndex: number;
  label: string;
  severity: PrestartItemSeverity;
  requiresPhotoOnFail: boolean;
}> = [
  {
    section: 'SAFETY CRITICAL',
    orderIndex: 1,
    label: 'Sistem Rem Utama & Rem Parkir (Service & Hand Brake)',
    severity: PrestartItemSeverity.CRITICAL_NO_GO,
    requiresPhotoOnFail: true,
  },
  {
    section: 'SAFETY CRITICAL',
    orderIndex: 2,
    label: 'Sistem Kemudi / Steering & Tie Rod',
    severity: PrestartItemSeverity.CRITICAL_NO_GO,
    requiresPhotoOnFail: true,
  },
  {
    section: 'SAFETY CRITICAL',
    orderIndex: 3,
    label: 'Ban, Velg & Mur Roda (Tidak Retak / Gundul / Kendor)',
    severity: PrestartItemSeverity.CRITICAL_NO_GO,
    requiresPhotoOnFail: true,
  },
  {
    section: 'SAFETY CRITICAL',
    orderIndex: 4,
    label: 'Sabuk Pengaman (Seatbelt) Driver & Seluruh Penumpang',
    severity: PrestartItemSeverity.CRITICAL_NO_GO,
    requiresPhotoOnFail: false,
  },
  {
    section: 'MINING COMPLIANCE',
    orderIndex: 5,
    label: 'Lampu Rotary (Amber), Buggy Whip & Strip Reflektif Tambang',
    severity: PrestartItemSeverity.CRITICAL_NO_GO,
    requiresPhotoOnFail: true,
  },
  {
    section: 'MINING COMPLIANCE',
    orderIndex: 6,
    label: 'APAR (Fire Extinguisher) — Segel Utuh & Tekanan Hijau',
    severity: PrestartItemSeverity.CRITICAL_NO_GO,
    requiresPhotoOnFail: true,
  },
  {
    section: 'MINING COMPLIANCE',
    orderIndex: 7,
    label: 'Radio Komunikasi Rig Tambang (VHF/UHF) & Klakson / Alarm Mundur',
    severity: PrestartItemSeverity.MAJOR,
    requiresPhotoOnFail: false,
  },
  {
    section: 'ENGINE & FLUIDS',
    orderIndex: 8,
    label: 'Level Oli Mesin, Minyak Rem & Air Radiator (Tanpa Kebocoran)',
    severity: PrestartItemSeverity.MAJOR,
    requiresPhotoOnFail: true,
  },
  {
    section: 'VISIBILITY',
    orderIndex: 9,
    label: 'Lampu Utama, Lampu Rem, Sein & Lampu Mundur Berfungsi',
    severity: PrestartItemSeverity.MAJOR,
    requiresPhotoOnFail: false,
  },
  {
    section: 'VISIBILITY',
    orderIndex: 10,
    label: 'Kaca Depan, Spion & Wiper / Washer Bersih & Utuh',
    severity: PrestartItemSeverity.MAJOR,
    requiresPhotoOnFail: false,
  },
  {
    section: 'EMERGENCY & CABIN',
    orderIndex: 11,
    label: 'Kotak P3K, Ganjal Roda (Wheel Chock) & Segitiga Pengaman',
    severity: PrestartItemSeverity.MINOR,
    requiresPhotoOnFail: false,
  },
  {
    section: 'EMERGENCY & CABIN',
    orderIndex: 12,
    label: 'Kebersihan Kabin, Panel Indikator & AC',
    severity: PrestartItemSeverity.MINOR,
    requiresPhotoOnFail: false,
  },
];

@Injectable()
export class FleetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tickets: TicketsService,
    private readonly notifications: NotificationsService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private generateCode(prefix: string): string {
    const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
    const rand = randomBytes(2).toString('hex').toUpperCase();
    return `${prefix}-${datePart}-${rand}`;
  }

  async ensureDefaultTemplate() {
    const count = await this.prisma.prestartTemplate.count();
    if (count > 0) return;

    await this.prisma.prestartTemplate
      .create({
        data: {
          code: 'P2H-LV-MINING',
          name: 'P2H Standar Sarana Tambang (Light Vehicle / 4WD)',
          vehicleType: 'LIGHT_VEHICLE',
          description:
            'Checklist inspeksi harian P2H dengan Safety Interlock untuk operasional area pit & hauling tambang.',
          items: {
            create: DEFAULT_LV_P2H_ITEMS,
          },
        },
      })
      .catch(() => undefined);
  }

  async getOverview(): Promise<FleetOverviewDto> {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setUTCHours(0, 0, 0, 0);

    const [vehicles, todayPrestartsCount, openDefectsCount] = await Promise.all([
      this.prisma.vehicle.findMany({ where: { isActive: true } }),
      this.prisma.prestartInspection.count({
        where: { inspectedAt: { gte: todayStart } },
      }),
      this.prisma.vehicleDefectReport.count({
        where: { status: { not: DefectReportStatus.RESOLVED } },
      }),
    ]);

    let readyCount = 0;
    let groundedCount = 0;
    let inMaintenanceCount = 0;
    let standbyCount = 0;
    let complianceExpiringCount = 0;
    let complianceExpiredCount = 0;

    for (const v of vehicles) {
      if (v.status === VehicleStatus.READY) readyCount += 1;
      else if (v.status === VehicleStatus.GROUNDED_DO_NOT_OPERATE) groundedCount += 1;
      else if (v.status === VehicleStatus.IN_MAINTENANCE) inMaintenanceCount += 1;
      else if (v.status === VehicleStatus.STANDBY) standbyCount += 1;

      const dates = [
        v.stnkExpiresAt,
        v.kirExpiresAt,
        v.insuranceExpiresAt,
        v.commissioningExpiresAt,
      ];
      let hasExpired = false;
      let hasExpiring = false;
      for (const dt of dates) {
        const res = evaluateExpiryAlertTier(dt, now);
        if (res.alertTier === 'EXPIRED') hasExpired = true;
        else if (res.alertTier) hasExpiring = true;
      }
      if (hasExpired) complianceExpiredCount += 1;
      else if (hasExpiring) complianceExpiringCount += 1;
    }

    return {
      totalVehicles: vehicles.length,
      readyCount,
      groundedCount,
      inMaintenanceCount,
      standbyCount,
      complianceExpiringCount,
      complianceExpiredCount,
      todayPrestartsCount,
      openDefectsCount,
    };
  }

  async listVehicles(includeInactive = false) {
    const vehicles = await this.prisma.vehicle.findMany({
      where: includeInactive ? undefined : { isActive: true },
      include: {
        site: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        _count: { select: { inspections: true, defects: true } },
        defects: {
          where: { status: { not: DefectReportStatus.RESOLVED } },
          select: { id: true },
        },
        inspections: {
          orderBy: { inspectedAt: 'desc' },
          take: 1,
          select: { inspectedAt: true },
        },
      },
      orderBy: [{ status: 'asc' }, { hullNumber: 'asc' }],
    });

    return vehicles.map(({ defects, inspections, ...v }) => ({
      ...v,
      openDefectsCount: defects.length,
      lastInspectionAt: inspections[0]?.inspectedAt?.toISOString() ?? null,
    }));
  }

  async createVehicle(
    dto: CreateVehicleDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const hullNumber = dto.hullNumber.trim().toUpperCase();
    const existing = await this.prisma.vehicle.findUnique({
      where: { hullNumber },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Nomor lambung (Hull Number) ${hullNumber} sudah terdaftar.`);
    }

    const created = await this.prisma.vehicle.create({
      data: {
        hullNumber,
        plateNumber: dto.plateNumber?.trim().toUpperCase() || null,
        vehicleType: dto.vehicleType?.trim().toUpperCase() || 'LIGHT_VEHICLE',
        brand: dto.brand?.trim() || null,
        model: dto.model?.trim() || null,
        year: dto.year ?? null,
        odometerKm: dto.odometerKm ?? 0,
        hourMeter: dto.hourMeter ?? 0,
        stnkExpiresAt: dto.stnkExpiresAt ? new Date(dto.stnkExpiresAt) : null,
        kirExpiresAt: dto.kirExpiresAt ? new Date(dto.kirExpiresAt) : null,
        insuranceExpiresAt: dto.insuranceExpiresAt
          ? new Date(dto.insuranceExpiresAt)
          : null,
        commissioningExpiresAt: dto.commissioningExpiresAt
          ? new Date(dto.commissioningExpiresAt)
          : null,
        siteId: dto.siteId || null,
        departmentId: dto.departmentId || null,
      },
      include: {
        site: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.VEHICLE_CREATED,
      entityType: 'Vehicle',
      entityId: created.id,
      actorId: actor.id,
      metadata: { hullNumber: created.hullNumber, vehicleType: created.vehicleType },
      ipAddress,
    });
    this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, { vehicleId: created.id });
    return created;
  }

  async updateVehicle(
    id: string,
    dto: UpdateVehicleDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.vehicle.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Sarana / unit kendaraan tidak ditemukan');

    const updated = await this.prisma.vehicle.update({
      where: { id },
      data: {
        ...(dto.plateNumber !== undefined
          ? { plateNumber: dto.plateNumber?.trim().toUpperCase() || null }
          : {}),
        ...(dto.vehicleType !== undefined
          ? { vehicleType: dto.vehicleType.trim().toUpperCase() }
          : {}),
        ...(dto.brand !== undefined ? { brand: dto.brand?.trim() || null } : {}),
        ...(dto.model !== undefined ? { model: dto.model?.trim() || null } : {}),
        ...(dto.year !== undefined ? { year: dto.year } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.odometerKm !== undefined ? { odometerKm: dto.odometerKm } : {}),
        ...(dto.hourMeter !== undefined ? { hourMeter: dto.hourMeter } : {}),
        ...(dto.stnkExpiresAt !== undefined
          ? { stnkExpiresAt: dto.stnkExpiresAt ? new Date(dto.stnkExpiresAt) : null }
          : {}),
        ...(dto.kirExpiresAt !== undefined
          ? { kirExpiresAt: dto.kirExpiresAt ? new Date(dto.kirExpiresAt) : null }
          : {}),
        ...(dto.insuranceExpiresAt !== undefined
          ? {
              insuranceExpiresAt: dto.insuranceExpiresAt
                ? new Date(dto.insuranceExpiresAt)
                : null,
            }
          : {}),
        ...(dto.commissioningExpiresAt !== undefined
          ? {
              commissioningExpiresAt: dto.commissioningExpiresAt
                ? new Date(dto.commissioningExpiresAt)
                : null,
            }
          : {}),
        ...(dto.siteId !== undefined ? { siteId: dto.siteId || null } : {}),
        ...(dto.departmentId !== undefined
          ? { departmentId: dto.departmentId || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        site: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    });

    await this.audit.record({
      action: AuditAction.VEHICLE_UPDATED,
      entityType: 'Vehicle',
      entityId: updated.id,
      actorId: actor.id,
      metadata: { hullNumber: updated.hullNumber, status: updated.status },
      ipAddress,
    });
    this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, { vehicleId: updated.id });
    return updated;
  }

  async restoreVehicle(
    id: string,
    dto: RestoreVehicleDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id } });
    if (!vehicle) throw new NotFoundException('Sarana tidak ditemukan');

    const openCriticalDefects = await this.prisma.vehicleDefectReport.count({
      where: {
        vehicleId: id,
        severity: PrestartItemSeverity.CRITICAL_NO_GO,
        status: { not: DefectReportStatus.RESOLVED },
      },
    });

    if (openCriticalDefects > 0 && actor.role !== RoleCode.SUPER_ADMIN) {
      throw new BadRequestException(
        `Tidak dapat melepaskan status GROUNDED karena masih ada ${openCriticalDefects} defect CRITICAL_NO_GO / Work Order yang belum selesai.`,
      );
    }

    const updated = await this.prisma.vehicle.update({
      where: { id },
      data: {
        status: VehicleStatus.READY,
        groundingReason: null,
        groundedAt: null,
      },
    });

    await this.audit.record({
      action: AuditAction.VEHICLE_RESTORED,
      entityType: 'Vehicle',
      entityId: updated.id,
      actorId: actor.id,
      metadata: {
        hullNumber: updated.hullNumber,
        reason: dto.reason?.trim() || 'Manual supervisor clearance',
      },
      ipAddress,
    });
    this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, { vehicleId: updated.id });
    return updated;
  }

  async listTemplates() {
    await this.ensureDefaultTemplate();
    return this.prisma.prestartTemplate.findMany({
      where: { isActive: true },
      include: {
        items: {
          where: { isActive: true },
          orderBy: { orderIndex: 'asc' },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createTemplate(
    dto: CreatePrestartTemplateDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const code = dto.code.trim().toUpperCase();
    const dup = await this.prisma.prestartTemplate.findUnique({
      where: { code },
      select: { id: true },
    });
    if (dup) throw new ConflictException(`Kode template P2H ${code} sudah ada.`);
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('Template P2H minimal harus memiliki 1 item pemeriksaan.');
    }

    const created = await this.prisma.prestartTemplate.create({
      data: {
        code,
        name: dto.name.trim(),
        vehicleType: dto.vehicleType?.trim().toUpperCase() || 'LIGHT_VEHICLE',
        description: dto.description?.trim() || null,
        items: {
          create: dto.items.map((item, idx) => ({
            section: item.section?.trim().toUpperCase() || 'SAFETY',
            orderIndex: item.orderIndex ?? idx + 1,
            label: item.label.trim(),
            severity: item.severity,
            requiresPhotoOnFail: Boolean(item.requiresPhotoOnFail),
          })),
        },
      },
      include: {
        items: { orderBy: { orderIndex: 'asc' } },
      },
    });

    await this.audit.record({
      action: AuditAction.MASTER_ENTITY_CREATED,
      entityType: 'PrestartTemplate',
      entityId: created.id,
      actorId: actor.id,
      metadata: { code: created.code, itemsCount: created.items.length },
      ipAddress,
    });

    return created;
  }

  async deactivateTemplate(id: string) {
    const found = await this.prisma.prestartTemplate.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Template P2H tidak ditemukan');
    await this.prisma.prestartTemplate.update({
      where: { id },
      data: { isActive: false },
    });
    return { ok: true };
  }

  private async resolveDriverSimper(employeeId: string | null): Promise<{
    status: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
    expiresAt: Date | null;
  }> {
    if (!employeeId) return { status: 'NONE', expiresAt: null };
    const rec = await this.prisma.employeeTrainingRecord.findFirst({
      where: {
        employeeId,
        training: {
          code: { in: ['HSE-SIMPER', 'HSE-KIMPER'] },
        },
      },
      orderBy: { completedAt: 'desc' },
    });
    if (!rec) return { status: 'NONE', expiresAt: null };
    if (!rec.expiresAt) return { status: 'VALID', expiresAt: null };
    const ev = evaluateExpiryAlertTier(rec.expiresAt);
    if (ev.status === 'EXPIRED') {
      return { status: 'EXPIRED', expiresAt: rec.expiresAt };
    }
    if (ev.status === 'EXPIRING_7D' || ev.status === 'EXPIRING_30D') {
      return { status: 'EXPIRING_SOON', expiresAt: rec.expiresAt };
    }
    return { status: 'VALID', expiresAt: rec.expiresAt };
  }

  async submitPrestart(
    dto: SubmitPrestartDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
    headerMutationId?: string,
  ) {
    const effectiveMutationId =
      (dto.clientMutationId || headerMutationId)?.trim() || null;

    if (effectiveMutationId) {
      const existing = await this.prisma.prestartInspection.findUnique({
        where: { clientMutationId: effectiveMutationId },
        include: {
          vehicle: true,
          template: { select: { id: true, code: true, name: true } },
          driverEmployee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
          submittedBy: { select: USER_BRIEF },
          answers: true,
          defects: {
            include: {
              ticket: {
                select: { id: true, code: true, title: true, status: true, priority: true },
              },
            },
          },
        },
      });
      if (existing) {
        return existing;
      }
    }

    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: dto.vehicleId },
    });
    if (!vehicle || !vehicle.isActive) {
      throw new NotFoundException('Sarana / unit kendaraan tidak ditemukan atau nonaktif');
    }
    if (!dto.answers || dto.answers.length === 0) {
      throw new BadRequestException('Minimal 1 item checklist P2H harus diisi.');
    }

    const driverEmployeeId = dto.driverEmployeeId || actor.employee?.id || null;
    const simper = await this.resolveDriverSimper(driverEmployeeId);

    const evaluation = evaluatePrestartSafetyInterlock(
      dto.answers.map((a) => ({
        label: a.itemLabel,
        severity: a.severity as unknown as PrestartSeverityInput,
        result: a.result as unknown as PrestartAnswerResultInput,
      })),
    );

    const inspectedAt = dto.inspectedAt ? new Date(dto.inspectedAt) : new Date();
    const code = this.generateCode('P2H');

    const inspection = await this.prisma.$transaction(async (tx) => {
      const created = await tx.prestartInspection.create({
        data: {
          code,
          vehicleId: vehicle.id,
          templateId: dto.templateId || null,
          driverEmployeeId,
          submittedById: actor.id,
          odometerKm: dto.odometerKm ?? vehicle.odometerKm,
          hourMeter: dto.hourMeter ?? vehicle.hourMeter,
          shiftLabel: dto.shiftLabel?.trim() || null,
          simperStatus: simper.status,
          simperExpiresAt: simper.expiresAt,
          overallStatus: evaluation.overallStatus as unknown as PrestartOverallStatus,
          criticalFailCount: evaluation.criticalFailCount,
          majorFailCount: evaluation.majorFailCount,
          minorFailCount: evaluation.minorFailCount,
          notes: dto.notes?.trim() || null,
          gpsLat: dto.gpsLat ?? null,
          gpsLng: dto.gpsLng ?? null,
          clientMutationId: effectiveMutationId,
          inspectedAt,
          answers: {
            create: dto.answers.map((a) => ({
              itemId: a.itemId || null,
              itemLabel: a.itemLabel.trim(),
              section: a.section?.trim().toUpperCase() || 'SAFETY',
              severity: a.severity,
              result: a.result,
              note: a.note?.trim() || null,
            })),
          },
        },
        include: {
          vehicle: true,
          template: { select: { id: true, code: true, name: true } },
          driverEmployee: {
            select: {
              id: true,
              employeeCode: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
          submittedBy: { select: USER_BRIEF },
          answers: true,
        },
      });

      // Update vehicle odometer / hour meter & enforce Safety Interlock if CRITICAL_NO_GO failed
      await tx.vehicle.update({
        where: { id: vehicle.id },
        data: {
          ...(dto.odometerKm !== undefined && dto.odometerKm > vehicle.odometerKm
            ? { odometerKm: dto.odometerKm }
            : {}),
          ...(dto.hourMeter !== undefined && dto.hourMeter > vehicle.hourMeter
            ? { hourMeter: dto.hourMeter }
            : {}),
          ...(evaluation.shouldGroundVehicle
            ? {
                status: VehicleStatus.GROUNDED_DO_NOT_OPERATE,
                groundingReason: evaluation.groundingReason,
                groundedAt: new Date(),
              }
            : {}),
        },
      });

      return created;
    });

    // Auto-create Defect Report + linked Work Order when CRITICAL_NO_GO or MAJOR items fail
    const createdDefects: Array<Record<string, unknown>> = [];
    if (evaluation.shouldAutoCreateWo) {
      const defectSeverity =
        evaluation.criticalFailCount > 0
          ? PrestartItemSeverity.CRITICAL_NO_GO
          : PrestartItemSeverity.MAJOR;
      const failedLabels = [
        ...evaluation.failedCriticalLabels.map((l) => `[CRITICAL] ${l}`),
        ...evaluation.failedMajorLabels.map((l) => `[MAJOR] ${l}`),
      ];
      const defectTitle = evaluation.shouldGroundVehicle
        ? `[SAFETY INTERLOCK NO-GO] ${vehicle.hullNumber} — ${evaluation.failedCriticalLabels[0]}`
        : `[P2H MAJOR DEFECT] ${vehicle.hullNumber} — ${evaluation.failedMajorLabels[0]}`;
      const defectDesc = [
        `Temuan inspeksi P2H ${inspection.code} pada unit ${vehicle.hullNumber}${
          vehicle.plateNumber ? ` (${vehicle.plateNumber})` : ''
        }.`,
        `Item gagal:\n- ${failedLabels.join('\n- ')}`,
        dto.notes?.trim() ? `Catatan driver: ${dto.notes.trim()}` : null,
      ]
        .filter(Boolean)
        .join('\n\n');

      const autoWo = await this.tickets.create(
        {
          title: defectTitle.slice(0, 155),
          description: defectDesc.slice(0, 3900),
          workType:
            defectSeverity === PrestartItemSeverity.CRITICAL_NO_GO
              ? WorkType.SAFETY
              : WorkType.CORRECTIVE,
          priority:
            defectSeverity === PrestartItemSeverity.CRITICAL_NO_GO
              ? TicketPriority.CRITICAL
              : TicketPriority.HIGH,
          siteId: vehicle.siteId ?? undefined,
          departmentId: vehicle.departmentId ?? undefined,
          siteArea: `Fleet ${vehicle.hullNumber}`,
        },
        actor,
        ipAddress,
      );

      const defect = await this.prisma.vehicleDefectReport.create({
        data: {
          code: this.generateCode('DEF'),
          vehicleId: vehicle.id,
          inspectionId: inspection.id,
          ticketId: autoWo.id,
          severity: defectSeverity,
          title: defectTitle.slice(0, 160),
          description: defectDesc,
          status: DefectReportStatus.WO_CREATED,
          reportedById: actor.id,
        },
        include: {
          ticket: {
            select: { id: true, code: true, title: true, status: true, priority: true },
          },
        },
      });
      createdDefects.push(defect);

      await this.audit.record({
        action: AuditAction.DEFECT_REPORTED,
        entityType: 'VehicleDefectReport',
        entityId: defect.id,
        actorId: actor.id,
        metadata: {
          defectCode: defect.code,
          vehicleHull: vehicle.hullNumber,
          ticketCode: autoWo.code,
          severity: defect.severity,
        },
        ipAddress,
      });
    }

    await this.audit.record({
      action: AuditAction.PRESTART_SUBMITTED,
      entityType: 'PrestartInspection',
      entityId: inspection.id,
      actorId: actor.id,
      metadata: {
        code: inspection.code,
        hullNumber: vehicle.hullNumber,
        overallStatus: inspection.overallStatus,
        criticalFailCount: inspection.criticalFailCount,
        simperStatus: inspection.simperStatus,
      },
      ipAddress,
    });

    if (evaluation.shouldGroundVehicle) {
      await this.audit.record({
        action: AuditAction.VEHICLE_GROUNDED,
        entityType: 'Vehicle',
        entityId: vehicle.id,
        actorId: actor.id,
        metadata: {
          hullNumber: vehicle.hullNumber,
          inspectionCode: inspection.code,
          reason: evaluation.groundingReason,
        },
        ipAddress,
      });

      await this.notifications.notifyRoles(
        [
          RoleCode.SUPER_ADMIN,
          RoleCode.ADMIN,
          RoleCode.SUPERVISOR,
          RoleCode.FOREMAN,
        ],
        {
          severity: NotificationSeverity.CRITICAL,
          category: NotificationCategory.FLEET_GROUNDED,
          title: `UNIT GROUNDED (DO NOT OPERATE): ${vehicle.hullNumber}`,
          body: `${evaluation.groundingReason || 'Temuan kritis P2H'}. Work Order otomatis telah dibuat.`,
          entityType: 'Vehicle',
          entityId: vehicle.id,
          actionUrl: '/fleet',
        },
      );
    }

    this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, {
      vehicleId: vehicle.id,
      inspectionId: inspection.id,
    });

    const refreshedVehicle = await this.prisma.vehicle.findUnique({
      where: { id: vehicle.id },
    });

    return {
      ...inspection,
      vehicle: refreshedVehicle ?? inspection.vehicle,
      defects: createdDefects,
    };
  }

  async listPrestarts(vehicleId?: string, limit = 50) {
    const safeLimit = Math.min(Math.max(limit, 1), 150);
    return this.prisma.prestartInspection.findMany({
      where: vehicleId ? { vehicleId } : undefined,
      include: {
        vehicle: {
          select: {
            id: true,
            hullNumber: true,
            plateNumber: true,
            vehicleType: true,
            brand: true,
            model: true,
            status: true,
            groundingReason: true,
          },
        },
        template: { select: { id: true, code: true, name: true } },
        driverEmployee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
        submittedBy: { select: USER_BRIEF },
        defects: {
          include: {
            ticket: {
              select: { id: true, code: true, title: true, status: true, priority: true },
            },
          },
        },
      },
      orderBy: { inspectedAt: 'desc' },
      take: safeLimit,
    });
  }

  async getPrestartDetail(
    id: string,
    actor: AuthenticatedUser,
    apiBaseUrl?: string,
  ) {
    const inspection = await this.prisma.prestartInspection.findUnique({
      where: { id },
      include: {
        vehicle: {
          select: {
            id: true,
            hullNumber: true,
            plateNumber: true,
            vehicleType: true,
            brand: true,
            model: true,
            status: true,
            groundingReason: true,
          },
        },
        template: { select: { id: true, code: true, name: true } },
        driverEmployee: {
          select: {
            id: true,
            employeeCode: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
        submittedBy: { select: USER_BRIEF },
        answers: { orderBy: { id: 'asc' } },
        defects: {
          include: {
            vehicle: {
              select: {
                id: true,
                hullNumber: true,
                plateNumber: true,
                vehicleType: true,
                status: true,
              },
            },
            ticket: {
              select: { id: true, code: true, title: true, status: true, priority: true },
            },
            reportedBy: { select: USER_BRIEF },
          },
        },
      },
    });
    if (!inspection) throw new NotFoundException('Catatan inspeksi P2H tidak ditemukan');

    const attachments = await this.media
      .list(
        { entityType: MediaEntityType.PRESTART, entityId: inspection.id },
        actor,
        apiBaseUrl,
      )
      .catch(() => []);

    return {
      ...inspection,
      attachments,
    };
  }

  async listDefects(status?: DefectReportStatus) {
    return this.prisma.vehicleDefectReport.findMany({
      where: status ? { status } : undefined,
      include: {
        vehicle: {
          select: {
            id: true,
            hullNumber: true,
            plateNumber: true,
            vehicleType: true,
            status: true,
          },
        },
        ticket: {
          select: { id: true, code: true, title: true, status: true, priority: true },
        },
        reportedBy: { select: USER_BRIEF },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createManualDefect(
    dto: CreateManualDefectDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: dto.vehicleId },
    });
    if (!vehicle) throw new NotFoundException('Sarana tidak ditemukan');

    let ticketId: string | null = null;
    if (dto.autoCreateWorkOrder !== false) {
      const autoWo = await this.tickets.create(
        {
          title: `[DEFECT ${vehicle.hullNumber}] ${dto.title.trim()}`.slice(0, 155),
          description: dto.description.trim(),
          workType:
            dto.severity === PrestartItemSeverity.CRITICAL_NO_GO
              ? WorkType.SAFETY
              : WorkType.CORRECTIVE,
          priority:
            dto.severity === PrestartItemSeverity.CRITICAL_NO_GO
              ? TicketPriority.CRITICAL
              : dto.severity === PrestartItemSeverity.MAJOR
                ? TicketPriority.HIGH
                : TicketPriority.MEDIUM,
          siteId: vehicle.siteId ?? undefined,
          departmentId: vehicle.departmentId ?? undefined,
          siteArea: `Fleet ${vehicle.hullNumber}`,
        },
        actor,
        ipAddress,
      );
      ticketId = autoWo.id;
    }

    if (dto.severity === PrestartItemSeverity.CRITICAL_NO_GO) {
      await this.prisma.vehicle.update({
        where: { id: vehicle.id },
        data: {
          status: VehicleStatus.GROUNDED_DO_NOT_OPERATE,
          groundingReason: `Manual Defect NO-GO: ${dto.title.trim()}`,
          groundedAt: new Date(),
        },
      });
    }

    const defect = await this.prisma.vehicleDefectReport.create({
      data: {
        code: this.generateCode('DEF'),
        vehicleId: vehicle.id,
        ticketId,
        severity: dto.severity,
        title: dto.title.trim(),
        description: dto.description.trim(),
        status: ticketId ? DefectReportStatus.WO_CREATED : DefectReportStatus.OPEN,
        reportedById: actor.id,
      },
      include: {
        vehicle: {
          select: {
            id: true,
            hullNumber: true,
            plateNumber: true,
            vehicleType: true,
            status: true,
          },
        },
        ticket: {
          select: { id: true, code: true, title: true, status: true, priority: true },
        },
        reportedBy: { select: USER_BRIEF },
      },
    });

    await this.audit.record({
      action: AuditAction.DEFECT_REPORTED,
      entityType: 'VehicleDefectReport',
      entityId: defect.id,
      actorId: actor.id,
      metadata: {
        defectCode: defect.code,
        hullNumber: vehicle.hullNumber,
        severity: defect.severity,
        ticketId,
      },
      ipAddress,
    });

    if (dto.severity === PrestartItemSeverity.CRITICAL_NO_GO) {
      await this.notifications.notifyRoles(
        [
          RoleCode.SUPER_ADMIN,
          RoleCode.ADMIN,
          RoleCode.SUPERVISOR,
          RoleCode.FOREMAN,
        ],
        {
          severity: NotificationSeverity.CRITICAL,
          category: NotificationCategory.FLEET_GROUNDED,
          title: `UNIT GROUNDED: ${vehicle.hullNumber}`,
          body: `Defect kritis dilaporkan: ${dto.title.trim()}`,
          entityType: 'Vehicle',
          entityId: vehicle.id,
          actionUrl: '/fleet',
        },
      );
    }

    this.realtime.emitToFleet(SOCKET_EVENTS.FLEET_UPDATED, {
      vehicleId: vehicle.id,
      defectId: defect.id,
    });

    return defect;
  }
}
