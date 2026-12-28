import {
  Body,
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { Request } from 'express';
import { PERMISSIONS } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  DashboardConfigInputDto,
  UpdateRolePermissionsDto,
  UpdateUserRbacOverridesDto,
} from './dto/rbac.dto';
import { RbacService } from './rbac.service';

@Controller('rbac')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get('matrix')
  @Permissions(PERMISSIONS.RBAC_READ)
  getMatrix() {
    return this.rbacService.getMatrix();
  }

  @Get('me/permissions')
  myPermissions(@CurrentUser() user: AuthenticatedUser) {
    return {
      role: user.role,
      permissions: user.permissions,
      dashboardConfig: user.dashboardConfig,
      permissionOverrides: user.permissionOverrides,
    };
  }

  @Put('roles/:code/permissions')
  @Roles(RoleCode.SUPER_ADMIN)
  @Permissions(PERMISSIONS.RBAC_WRITE)
  updateRolePermissions(
    @Param('code', new ParseEnumPipe(RoleCode)) code: RoleCode,
    @Body() dto: UpdateRolePermissionsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.rbacService.updateRolePermissions(code, dto.permissions, actor.id, ip);
  }

  @Put('roles/:code/dashboard')
  @Roles(RoleCode.SUPER_ADMIN)
  @Permissions(PERMISSIONS.RBAC_WRITE)
  updateRoleDashboard(
    @Param('code', new ParseEnumPipe(RoleCode)) code: RoleCode,
    @Body() dto: DashboardConfigInputDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.rbacService.updateRoleDashboardConfig(code, dto, actor.id, ip);
  }

  @Put('users/:userId/overrides')
  @Roles(RoleCode.SUPER_ADMIN)
  @Permissions(PERMISSIONS.RBAC_WRITE)
  updateUserOverrides(
    @Param('userId') userId: string,
    @Body() dto: UpdateUserRbacOverridesDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.rbacService.updateUserOverrides(userId, dto, actor.id, ip);
  }
}
