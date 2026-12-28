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
import { TicketPriority, TicketStatus } from '@prisma/client';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  AddTicketManpowerDto,
  AddTicketMaterialDto,
  AddTicketWorkDoneDto,
  AssignTicketDto,
  CreateCommentDto,
  CreateTicketDto,
  RejectTicketDto,
  TransitionTicketDto,
  UpdateTicketDto,
  UpdateTicketMaterialDto,
} from './dto/tickets.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  @Permissions(PERMISSIONS.TICKET_READ)
  findAll(
    @Query('view') view?: string,
    @Query('status') status?: TicketStatus,
    @Query('priority') priority?: TicketPriority,
    @Query('equipmentId') equipmentId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const parsedLimit = limit !== undefined ? Number.parseInt(limit, 10) : undefined;
    const parsedOffset = offset !== undefined ? Number.parseInt(offset, 10) : undefined;
    return this.ticketsService.findAll({
      view,
      status,
      priority,
      equipmentId,
      limit: parsedLimit !== undefined && !Number.isNaN(parsedLimit) ? parsedLimit : undefined,
      offset:
        parsedOffset !== undefined && !Number.isNaN(parsedOffset) ? parsedOffset : undefined,
    });
  }

  @Get('lookups')
  @Permissions(PERMISSIONS.TICKET_READ)
  getLookups() {
    return this.ticketsService.getLookups();
  }

  @Get(':id')
  @Permissions(PERMISSIONS.TICKET_READ)
  findOne(@Param('id') id: string) {
    return this.ticketsService.findOne(id);
  }

  @Post()
  @Permissions(PERMISSIONS.TICKET_CREATE)
  create(
    @Body() dto: CreateTicketDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.create(dto, actor, ip);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.update(id, dto, actor, ip);
  }

  @Post(':id/transition')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  transition(
    @Param('id') id: string,
    @Body() dto: TransitionTicketDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.transition(id, dto, actor, ip);
  }

  @Patch(':id/assign')
  @Permissions(PERMISSIONS.TICKET_ASSIGN)
  assign(
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.assign(id, dto, actor, ip);
  }

  @Post(':id/approve')
  @Permissions(PERMISSIONS.TICKET_APPROVE)
  approve(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.approve(id, actor, ip);
  }

  @Post(':id/reject')
  @Permissions(PERMISSIONS.TICKET_APPROVE)
  reject(
    @Param('id') id: string,
    @Body() dto: RejectTicketDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.reject(id, dto, actor, ip);
  }

  // --- Materials ---
  @Post(':id/materials')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  addMaterial(
    @Param('id') id: string,
    @Body() dto: AddTicketMaterialDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.addMaterial(id, dto, actor, ip);
  }

  @Patch(':id/materials/:materialRowId')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  updateMaterial(
    @Param('id') id: string,
    @Param('materialRowId') materialRowId: string,
    @Body() dto: UpdateTicketMaterialDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.updateMaterial(id, materialRowId, dto, actor, ip);
  }

  @Delete(':id/materials/:materialRowId')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  deleteMaterial(
    @Param('id') id: string,
    @Param('materialRowId') materialRowId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.deleteMaterial(id, materialRowId, actor, ip);
  }

  // --- Manpower ---
  @Post(':id/manpower')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  addManpower(
    @Param('id') id: string,
    @Body() dto: AddTicketManpowerDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.addManpower(id, dto, actor, ip);
  }

  @Delete(':id/manpower/:manpowerId')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  deleteManpower(
    @Param('id') id: string,
    @Param('manpowerId') manpowerId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.deleteManpower(id, manpowerId, actor, ip);
  }

  // --- Work Done ---
  @Post(':id/work-done')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  addWorkDone(
    @Param('id') id: string,
    @Body() dto: AddTicketWorkDoneDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.addWorkDone(id, dto, actor, ip);
  }

  @Delete(':id/work-done/:workDoneId')
  @Permissions(PERMISSIONS.TICKET_UPDATE)
  deleteWorkDone(
    @Param('id') id: string,
    @Param('workDoneId') workDoneId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.deleteWorkDone(id, workDoneId, actor, ip);
  }

  // --- Comments ---
  @Post(':id/comments')
  @Permissions(PERMISSIONS.TICKET_COMMENT)
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.ticketsService.addComment(id, dto, actor, ip);
  }
}
