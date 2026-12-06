import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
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
import { OrganizationService } from './organization.service';

@Controller('org')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrganizationController {
  constructor(private readonly orgService: OrganizationService) {}

  @Get('tree')
  @Permissions(PERMISSIONS.ORG_READ)
  getTree(@Query('includeInactive') includeInactive?: string) {
    return this.orgService.getReportingTree(includeInactive === 'true');
  }

  // --- Sites ---
  @Get('sites')
  @Permissions(PERMISSIONS.ORG_READ)
  findSites() {
    return this.orgService.findSites();
  }

  @Post('sites')
  @Permissions(PERMISSIONS.ORG_WRITE)
  createSite(
    @Body() dto: CreateSiteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.createSite(dto, actor.id, ip);
  }

  @Patch('sites/:id')
  @Permissions(PERMISSIONS.ORG_WRITE)
  updateSite(
    @Param('id') id: string,
    @Body() dto: UpdateSiteDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.updateSite(id, dto, actor.id, ip);
  }

  // --- Departments ---
  @Get('departments')
  @Permissions(PERMISSIONS.ORG_READ)
  findDepartments() {
    return this.orgService.findDepartments();
  }

  @Post('departments')
  @Permissions(PERMISSIONS.ORG_WRITE)
  createDepartment(
    @Body() dto: CreateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.createDepartment(dto, actor.id, ip);
  }

  @Patch('departments/:id')
  @Permissions(PERMISSIONS.ORG_WRITE)
  updateDepartment(
    @Param('id') id: string,
    @Body() dto: UpdateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.updateDepartment(id, dto, actor.id, ip);
  }

  // --- Sections ---
  @Get('sections')
  @Permissions(PERMISSIONS.ORG_READ)
  findSections(@Query('departmentId') departmentId?: string) {
    return this.orgService.findSections(departmentId);
  }

  @Post('sections')
  @Permissions(PERMISSIONS.ORG_WRITE)
  createSection(
    @Body() dto: CreateSectionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.createSection(dto, actor.id, ip);
  }

  @Patch('sections/:id')
  @Permissions(PERMISSIONS.ORG_WRITE)
  updateSection(
    @Param('id') id: string,
    @Body() dto: UpdateSectionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.updateSection(id, dto, actor.id, ip);
  }

  // --- Positions ---
  @Get('positions')
  @Permissions(PERMISSIONS.ORG_READ)
  findPositions() {
    return this.orgService.findPositions();
  }

  @Post('positions')
  @Permissions(PERMISSIONS.ORG_WRITE)
  createPosition(
    @Body() dto: CreatePositionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.createPosition(dto, actor.id, ip);
  }

  @Patch('positions/:id')
  @Permissions(PERMISSIONS.ORG_WRITE)
  updatePosition(
    @Param('id') id: string,
    @Body() dto: UpdatePositionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.orgService.updatePosition(id, dto, actor.id, ip);
  }
}
