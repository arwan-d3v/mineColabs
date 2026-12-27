import { Injectable } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { PERMISSIONS, SyncBootstrapDto } from '@minecolabs/shared';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { TicketsService } from '../tickets/tickets.service';
import { WorkforceService } from '../workforce/workforce.service';

@Injectable()
export class SyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ticketsService: TicketsService,
    private readonly workforceService: WorkforceService,
  ) {}

  private hasPermission(actor: AuthenticatedUser, perm: string): boolean {
    if (actor.role === RoleCode.SUPER_ADMIN) return true;
    return (actor.permissions ?? []).includes(perm);
  }

  /**
   * Returns an RBAC-filtered offline read snapshot for field devices entering blank-spot zones:
   * active Master Data, recent Work Orders, and the signed-in operator's personal Roster & Attendance.
   */
  async getBootstrapSnapshot(actor: AuthenticatedUser): Promise<SyncBootstrapDto> {
    const canOrg = this.hasPermission(actor, PERMISSIONS.ORG_READ);
    const canMaster = this.hasPermission(actor, PERMISSIONS.MASTER_READ);
    const canTickets = this.hasPermission(actor, PERMISSIONS.TICKET_READ);
    const canWorkforce = this.hasPermission(actor, PERMISSIONS.WORKFORCE_READ);

    const [sites, departments, equipment, categories, materials, tickets] =
      await Promise.all([
        canOrg
          ? this.prisma.site.findMany({
              where: { isActive: true },
              orderBy: { code: 'asc' },
            })
          : Promise.resolve([]),
        canOrg
          ? this.prisma.department.findMany({
              where: { isActive: true },
              include: { site: { select: { id: true, code: true, name: true } } },
              orderBy: { code: 'asc' },
            })
          : Promise.resolve([]),
        canMaster
          ? this.prisma.equipment.findMany({
              where: { isActive: true },
              include: {
                site: { select: { id: true, code: true, name: true } },
                department: { select: { id: true, code: true, name: true } },
              },
              orderBy: { assetCode: 'asc' },
            })
          : Promise.resolve([]),
        canMaster
          ? this.prisma.ticketCategory.findMany({
              where: { isActive: true },
              orderBy: { code: 'asc' },
            })
          : Promise.resolve([]),
        canMaster
          ? this.prisma.materialCatalog.findMany({
              where: { isActive: true },
              orderBy: { partNumber: 'asc' },
            })
          : Promise.resolve([]),
        canTickets
          ? this.ticketsService.findAll({ limit: 120 })
          : Promise.resolve([]),
      ]);

    let myRoster: SyncBootstrapDto['myRoster'] = null;
    let myAttendance: SyncBootstrapDto['myAttendance'] = [];

    if (canWorkforce) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const fourteenDaysAgo = new Date(Date.now() - 14 * 86400_000)
        .toISOString()
        .slice(0, 10);

      const employeeId = actor.employee?.id;
      const [rosterCal, attLogs] = await Promise.all([
        this.workforceService
          .getRosterCalendar({ from: todayIso, days: 30 })
          .catch(() => null),
        employeeId
          ? this.workforceService
              .findAttendance({
                from: fourteenDaysAgo,
                to: todayIso,
                employeeId,
              })
              .catch(() => [])
          : Promise.resolve([]),
      ]);

      if (rosterCal && employeeId) {
        myRoster = {
          ...rosterCal,
          rows: rosterCal.rows.filter((r) => r.employeeId === employeeId),
        };
      } else {
        myRoster = rosterCal;
      }
      myAttendance = attLogs as unknown as SyncBootstrapDto['myAttendance'];
    }

    return {
      syncedAt: new Date().toISOString(),
      userId: actor.id,
      sites: sites as unknown as SyncBootstrapDto['sites'],
      departments: departments as unknown as SyncBootstrapDto['departments'],
      equipment: equipment as unknown as SyncBootstrapDto['equipment'],
      categories: categories as unknown as SyncBootstrapDto['categories'],
      materials: materials as unknown as SyncBootstrapDto['materials'],
      tickets: tickets as unknown as SyncBootstrapDto['tickets'],
      myRoster,
      myAttendance,
    };
  }
}
