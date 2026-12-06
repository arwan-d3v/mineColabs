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
import { TicketPriority, TicketStatus } from '@prisma/client';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import {
  AssignTicketDto,
  CreateCommentDto,
  CreateTicketDto,
  UpdateTicketDto,
} from './dto/tickets.dto';
import { TicketsService } from './tickets.service';

@Controller('tickets')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  @Permissions(PERMISSIONS.TICKET_READ)
  findAll(
    @Query('status') status?: TicketStatus,
    @Query('priority') priority?: TicketPriority,
  ) {
    return this.ticketsService.findAll({ status, priority });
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
