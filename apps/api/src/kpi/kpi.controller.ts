import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { KpiService } from './kpi.service';
import { buildKpiExecutiveWorkbookXlsx } from './xlsx-builder.util';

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

  @Get('export/xlsx')
  @Permissions(PERMISSIONS.KPI_READ)
  async exportExecutiveXlsx(
    @Res() res: Response,
    @Query('days') days?: string,
    @Query('departmentId') departmentId?: string,
  ) {
    const parsedDays = days ? Number.parseInt(days, 10) : 30;
    const safeDays = Number.isNaN(parsedDays) ? 30 : parsedDays;
    const data = await this.kpiService.getDashboard({
      days: safeDays,
      departmentId,
    });
    const buffer = buildKpiExecutiveWorkbookXlsx(data);
    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `MineColabs-Executive-KPI-${safeDays}d-${stamp}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  }
}
