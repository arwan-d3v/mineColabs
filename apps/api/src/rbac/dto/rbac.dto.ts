import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ALL_DASHBOARD_WIDGET_IDS,
  ALLOWED_DASHBOARD_LANDING_ROUTES,
  DashboardLandingRoute,
  DashboardWidgetId,
} from '@minecolabs/shared';

export class UpdateRolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions!: string[];
}

export class DashboardConfigInputDto {
  @IsIn(ALLOWED_DASHBOARD_LANDING_ROUTES as unknown as string[])
  defaultLandingRoute!: DashboardLandingRoute;

  @IsArray()
  @ArrayUnique()
  @IsIn(ALL_DASHBOARD_WIDGET_IDS as unknown as string[], { each: true })
  widgets!: DashboardWidgetId[];
}

export class UpdateUserRbacOverridesDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  grantedPermissions!: string[];

  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  revokedPermissions!: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardConfigInputDto)
  dashboardConfig?: DashboardConfigInputDto | null;
}
