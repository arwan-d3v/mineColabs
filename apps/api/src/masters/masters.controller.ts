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
  CreateEquipmentDto,
  CreateMaterialCatalogDto,
  CreateTicketCategoryDto,
  UpdateEquipmentDto,
  UpdateMaterialCatalogDto,
  UpdateTicketCategoryDto,
} from './dto/masters.dto';
import { MastersService } from './masters.service';

@Controller('masters')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class MastersController {
  constructor(private readonly mastersService: MastersService) {}

  // --- Equipment ---
  @Get('equipment')
  @Permissions(PERMISSIONS.MASTER_READ)
  findEquipment(@Query('includeInactive') includeInactive?: string) {
    return this.mastersService.findEquipment(includeInactive === 'true');
  }

  @Post('equipment')
  @Permissions(PERMISSIONS.MASTER_WRITE)
  createEquipment(
    @Body() dto: CreateEquipmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mastersService.createEquipment(dto, actor.id, ip);
  }

  @Patch('equipment/:id')
  @Permissions(PERMISSIONS.MASTER_WRITE)
  updateEquipment(
    @Param('id') id: string,
    @Body() dto: UpdateEquipmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mastersService.updateEquipment(id, dto, actor.id, ip);
  }

  // --- Categories ---
  @Get('categories')
  @Permissions(PERMISSIONS.MASTER_READ)
  findCategories(@Query('includeInactive') includeInactive?: string) {
    return this.mastersService.findCategories(includeInactive === 'true');
  }

  @Post('categories')
  @Permissions(PERMISSIONS.MASTER_WRITE)
  createCategory(
    @Body() dto: CreateTicketCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mastersService.createCategory(dto, actor.id, ip);
  }

  @Patch('categories/:id')
  @Permissions(PERMISSIONS.MASTER_WRITE)
  updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateTicketCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mastersService.updateCategory(id, dto, actor.id, ip);
  }

  // --- Materials ---
  @Get('materials')
  @Permissions(PERMISSIONS.MASTER_READ)
  findMaterials(@Query('includeInactive') includeInactive?: string) {
    return this.mastersService.findMaterials(includeInactive === 'true');
  }

  @Post('materials')
  @Permissions(PERMISSIONS.MASTER_WRITE)
  createMaterial(
    @Body() dto: CreateMaterialCatalogDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mastersService.createMaterial(dto, actor.id, ip);
  }

  @Patch('materials/:id')
  @Permissions(PERMISSIONS.MASTER_WRITE)
  updateMaterial(
    @Param('id') id: string,
    @Body() dto: UpdateMaterialCatalogDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mastersService.updateMaterial(id, dto, actor.id, ip);
  }
}
