import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CreateUserDto, UpdateUserRoleDto } from './dto/users.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Permissions(PERMISSIONS.USER_READ)
  findAll() {
    return this.usersService.findAll();
  }

  @Post()
  @Permissions(PERMISSIONS.USER_WRITE)
  create(
    @Body() dto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.usersService.create(dto, actor, ip);
  }

  @Patch(':id/role')
  @Permissions(PERMISSIONS.USER_WRITE)
  updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateUserRoleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.usersService.updateRole(id, dto, actor, ip);
  }

  @Get(':id/sessions')
  @Permissions(PERMISSIONS.USER_READ)
  listSessions(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.usersService.listActiveSessions(id, actor);
  }

  @Post(':id/revoke-sessions')
  @Permissions(PERMISSIONS.USER_WRITE)
  revokeAllSessions(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.usersService.revokeUserSessions(id, actor, ip);
  }

  @Delete(':id/sessions/:sessionId')
  @Permissions(PERMISSIONS.USER_WRITE)
  revokeSingleSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.usersService.revokeUserSessions(id, actor, ip, sessionId);
  }
}
