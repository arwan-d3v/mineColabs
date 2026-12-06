import { Controller, Get } from '@nestjs/common';
import { EmploymentStatus, TicketPriority, TicketStatus } from '@prisma/client';
import { PublicOverviewDto } from '@minecolabs/shared';
import { PrismaService } from '../prisma/prisma.service';

@Controller('public')
export class PublicController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async getOverview(): Promise<PublicOverviewDto> {
    const [
      activeSites,
      activeDepartments,
      activeSections,
      activeEmployees,
      departments,
      openTickets,
      inProgressTickets,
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
      this.prisma.ticket.count({ where: { status: TicketStatus.OPEN } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.IN_PROGRESS } }),
      this.prisma.ticket.count({ where: { status: TicketStatus.PENDING_APPROVAL } }),
      this.prisma.ticket.count({
        where: {
          priority: TicketPriority.CRITICAL,
          status: { not: TicketStatus.CLOSED },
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
        openTickets,
        inProgressTickets,
        pendingApprovalTickets,
        activeCriticalTickets,
      },
    };
  }
}
