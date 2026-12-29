import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  CreateManualNetworkLinkDto,
  IngestMonitoringPayloadDto,
  UpdateNetworkAssetDto,
} from './dto/monitoring.dto';
import { MonitoringService } from './monitoring.service';

@Controller('monitoring')
export class MonitoringController {
  constructor(private readonly monitoringService: MonitoringService) {}

  /**
   * Outbound push ingest endpoint for on-premise LibreNMS / Local Probe collector.
   * Authenticated strictly via `x-agent-token` header (timing-safe comparison).
   */
  @Post('ingest')
  @SkipThrottle()
  ingest(
    @Headers('x-agent-token') agentToken: string | undefined,
    @Body() dto: IngestMonitoringPayloadDto,
  ) {
    this.monitoringService.verifyAgentToken(agentToken);
    return this.monitoringService.ingest(dto);
  }

  /**
   * Initial topology snapshot for the interactive Network Map & Main Dashboard widget.
   */
  @Get('topology')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.MONITORING_READ)
  getTopology(@Query('siteCode') siteCode?: string) {
    return this.monitoringService.getTopology(siteCode);
  }

  /**
   * Updates manually pinned map coordinates, displayName, deviceType, or siteArea.
   */
  @Patch('assets/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.MONITORING_MANAGE)
  updateAsset(
    @Param('id') id: string,
    @Body() dto: UpdateNetworkAssetDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.monitoringService.updateAsset(id, dto, actor.id, ip);
  }

  /**
   * Manually removes an orphaned or decommissioned node from the site topology.
   */
  @Delete('assets/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.MONITORING_MANAGE)
  deleteAsset(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.monitoringService.deleteAsset(id, actor.id, ip);
  }

  /**
   * Creates or updates a manual topology link (LAN / WLAN / MESH) between two nodes.
   * Preserved across LibreNMS full sync cycles.
   */
  @Post('links')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.MONITORING_MANAGE)
  createManualLink(
    @Body() dto: CreateManualNetworkLinkDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.monitoringService.createManualLink(dto, actor.id, ip);
  }

  /**
   * Deletes an existing topology link (manual or auto-discovered).
   */
  @Delete('links/:id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Permissions(PERMISSIONS.MONITORING_MANAGE)
  deleteLink(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.monitoringService.deleteLink(id, actor.id, ip);
  }
}
