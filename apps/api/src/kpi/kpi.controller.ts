import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PERMISSIONS } from '@minecolabs/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { KpiService } from './kpi.service';

@Controller('kpi')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KpiController {
  constructor(private readonly kpiService: KpiService) {}

  @Get('dashboard')
  @Permissions(PERMISSIONS.KPI_READ)
  getDashboard(
    @Query('days') days?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    const parsedDays = days ? Number.parseInt(days, 10) : 30;
    return this.kpiService.getDashboard({
      days: Number.isNaN(parsedDays) ? 30 : parsedDays,
      departmentId,
    });
  }
}
