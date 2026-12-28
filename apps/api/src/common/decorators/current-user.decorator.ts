import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import type { RoleDashboardConfig } from '@minecolabs/shared';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  role: RoleCode;
  permissions: string[];
  dashboardConfig?: RoleDashboardConfig;
  permissionOverrides?: {
    granted: string[];
    revoked: string[];
  };
  employee?: {
    id: string;
    employeeCode: string;
    positionTitle?: string | null;
    departmentName?: string | null;
  } | null;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
