import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PERMISSIONS } from '@minecolabs/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { AuditService } from './audit.service';

@Controller('audit')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Permissions(PERMISSIONS.AUDIT_READ)
  findRecent(
    @Query('limit') limit?: string,
    @Query('entityId') entityId?: string,
  ) {
    const parsedLimit = limit ? Number.parseInt(limit, 10) : 50;
    return this.auditService.findRecent(
      Number.isNaN(parsedLimit) ? 50 : parsedLimit,
      entityId,
    );
  }
}
