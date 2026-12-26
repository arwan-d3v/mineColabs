import { Controller, Get } from '@nestjs/common';
import { EmploymentStatus, TicketPriority, TicketStatus } from '@prisma/client';
import { PublicOverviewDto } from '@minecolabs/shared';
import { PrismaService } from '../prisma/prisma.service';

@Controller('public')
export class PublicController {
  private static readonly CACHE_TTL_MS = 30_000;
  private cachedOverview: { data: PublicOverviewDto; expiresAt: number } | null = null;
  private inflightOverview: Promise<PublicOverviewDto> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async getOverview(): Promise<PublicOverviewDto> {
    const now = Date.now();
    if (this.cachedOverview && this.cachedOverview.expiresAt > now) {
      return this.cachedOverview.data;
    }
    if (this.inflightOverview) {
      return this.inflightOverview;
    }

    this.inflightOverview = this.computeOverview()
      .then((data) => {
        this.cachedOverview = { data, expiresAt: Date.now() + PublicController.CACHE_TTL_MS };
        return data;
      })
      .finally(() => {
        this.inflightOverview = null;
      });

    return this.inflightOverview;
  }

  private async computeOverview(): Promise<PublicOverviewDto> {
    const [
      activeSites,
      activeDepartments,
      activeSections,
      activeEmployees,
      departments,
      queuedTickets,
      inProgressTickets,
      waitingHoldTickets,
      pendingApprovalTickets,
      activeCriticalTickets,
    ] = await Promise.all([
      this.prisma.site.count({ where: { isActive: true } }),
      this.prisma.department.count({ where: { isActive: true } }),
      this.prisma.section.count({ where: { isActive: true } }),
      this.prisma.employee.count({
        where: { employmentStatus: EmploymentStatus.ACTIVE },
      }),
      this.prisma.department.findMany({
        where: { isActive: true },
        select: {
          code: true,
          name: true,
          site: { select: { name: true } },
          _count: { select: { employees: true, sections: true } },
        },
        orderBy: { code: 'asc' },
      }),
      this.prisma.ticket.count({ where: { status: TicketStatus.QUEUED } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.IN_PROGRESS } }),
      this.prisma.ticket.count({
        where: {
          status: { in: [TicketStatus.WAITING_PART, TicketStatus.WAITING_PERMIT] },
        },
      }),
      this.prisma.ticket.count({ where: { status: TicketStatus.PENDING_APPROVAL } }),
      this.prisma.ticket.count({
        where: {
          priority: TicketPriority.CRITICAL,
          status: { notIn: [TicketStatus.CLOSED, TicketStatus.CANCELLED] },
        },
      }),
    ]);

    return {
      appName: process.env.NEXT_PUBLIC_APP_NAME || 'MineColabs',
      generatedAt: new Date().toISOString(),
      organization: {
        activeSites,
        activeDepartments,
        activeSections,
        activeEmployees,
        departments: departments.map((d) => ({
          code: d.code,
          name: d.name,
          siteName: d.site?.name ?? null,
          employeeCount: d._count.employees,
          sectionCount: d._count.sections,
        })),
      },
      operations: {
        queuedTickets,
        openTickets: queuedTickets,
        inProgressTickets,
        waitingHoldTickets,
        pendingApprovalTickets,
        activeCriticalTickets,
      },
    };
  }
}
