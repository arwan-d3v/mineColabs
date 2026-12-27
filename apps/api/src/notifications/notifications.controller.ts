import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RegisterPushSubscriptionDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  getInbox(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('limit') limitRaw?: string,
  ) {
    const parsed = limitRaw ? Number.parseInt(limitRaw, 10) : 40;
    return this.notificationsService.getInbox(
      actor.id,
      Number.isNaN(parsed) ? 40 : parsed,
    );
  }

  @Get('vapid-public-key')
  getVapidPublicKey() {
    return this.notificationsService.getVapidPublicKey();
  }

  @Patch(':id/read')
  markRead(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.markRead(actor.id, id);
  }

  @Post('read-all')
  markAllRead(@CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.markAllRead(actor.id);
  }

  @Post('subscriptions')
  registerSubscription(
    @Body() dto: RegisterPushSubscriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.notificationsService.registerSubscription(actor.id, dto);
  }

  @Delete('subscriptions/:id')
  unregisterSubscription(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.notificationsService.unregisterSubscription(actor.id, id);
  }

  @Post('scan-alerts')
  scanAlerts(@CurrentUser() actor: AuthenticatedUser) {
    const allowed: RoleCode[] = [
      RoleCode.SUPER_ADMIN,
      RoleCode.ADMIN,
      RoleCode.SUPERVISOR,
      RoleCode.FOREMAN,
    ];
    if (!allowed.includes(actor.role)) {
      throw new ForbiddenException(
        'Hanya Foreman, Supervisor, Admin, atau Super Admin yang dapat memicu pemindaian alert.',
      );
    }
    return this.notificationsService.scanOperationalAlerts();
  }
}
