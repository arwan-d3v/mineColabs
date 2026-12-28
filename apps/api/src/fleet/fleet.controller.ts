import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DefectReportStatus } from '@prisma/client';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  CreateManualDefectDto,
  CreatePrestartTemplateDto,
  CreateVehicleDto,
  RestoreVehicleDto,
  SubmitPrestartDto,
  UpdateVehicleDto,
} from './dto/fleet.dto';
import { FleetService } from './fleet.service';

function resolveApiBaseUrl(req: Request): string {
  const host = req.get('host') || '';
  const isLocalRequest =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]');
  const configured = process.env.PUBLIC_API_URL?.trim();
  const isPlaceholder = Boolean(configured && /\.example\.com(?:\/|$)/i.test(configured));

  if (configured && !(isLocalRequest && isPlaceholder)) {
    return configured.replace(/\/$/, '');
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
    ?.split(',')[0]
    ?.trim();
  const proto = forwardedProto || req.protocol || 'http';
  return host ? `${proto}://${host}` : '';
}

@Controller('fleet')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class FleetController {
  constructor(private readonly fleetService: FleetService) {}

  @Get('overview')
  @Permissions(PERMISSIONS.FLEET_READ)
  getOverview() {
    return this.fleetService.getOverview();
  }

  @Get('vehicles')
  @Permissions(PERMISSIONS.FLEET_READ)
  listVehicles(@Query('includeInactive') includeInactive?: string) {
    return this.fleetService.listVehicles(includeInactive === 'true');
  }

  @Post('vehicles')
  @Permissions(PERMISSIONS.FLEET_MANAGE)
  createVehicle(
    @Body() dto: CreateVehicleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.fleetService.createVehicle(dto, actor, ip);
  }

  @Patch('vehicles/:id')
  @Permissions(PERMISSIONS.FLEET_MANAGE)
  updateVehicle(
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.fleetService.updateVehicle(id, dto, actor, ip);
  }

  @Post('vehicles/:id/restore')
  @Permissions(PERMISSIONS.TICKET_APPROVE)
  restoreVehicle(
    @Param('id') id: string,
    @Body() dto: RestoreVehicleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.fleetService.restoreVehicle(id, dto, actor, ip);
  }

  @Get('templates')
  @Permissions(PERMISSIONS.FLEET_READ)
  listTemplates() {
    return this.fleetService.listTemplates();
  }

  @Post('templates')
  @Permissions(PERMISSIONS.FLEET_MANAGE)
  createTemplate(
    @Body() dto: CreatePrestartTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.fleetService.createTemplate(dto, actor, ip);
  }

  @Delete('templates/:id')
  @Permissions(PERMISSIONS.FLEET_MANAGE)
  deactivateTemplate(@Param('id') id: string) {
    return this.fleetService.deactivateTemplate(id);
  }

  @Get('prestarts')
  @Permissions(PERMISSIONS.FLEET_READ)
  listPrestarts(
    @Query('vehicleId') vehicleId?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 50;
    return this.fleetService.listPrestarts(
      vehicleId,
      Number.isNaN(limit) ? 50 : limit,
    );
  }

  @Get('prestarts/:id')
  @Permissions(PERMISSIONS.FLEET_READ)
  getPrestartDetail(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.fleetService.getPrestartDetail(id, actor, resolveApiBaseUrl(req));
  }

  @Post('prestarts')
  @Permissions(PERMISSIONS.FLEET_PRESTART)
  submitPrestart(
    @Body() dto: SubmitPrestartDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    const rawHeader = req.headers['x-client-mutation-id'];
    const headerMutationId = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    return this.fleetService.submitPrestart(dto, actor, ip, headerMutationId);
  }

  @Get('defects')
  @Permissions(PERMISSIONS.FLEET_READ)
  listDefects(@Query('status') status?: DefectReportStatus) {
    return this.fleetService.listDefects(status);
  }

  @Post('defects')
  @Permissions(PERMISSIONS.FLEET_DEFECT)
  createManualDefect(
    @Body() dto: CreateManualDefectDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.fleetService.createManualDefect(dto, actor, ip);
  }
}
