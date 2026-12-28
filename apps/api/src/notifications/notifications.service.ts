import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationCategory,
  NotificationSeverity,
  PushChannel,
  RoleCode,
  TicketStatus,
} from '@prisma/client';
import {
  evaluateExpiryAlertTier,
  NotificationCategory as SharedNotificationCategory,
  NotificationInboxDto,
  NotificationSeverity as SharedNotificationSeverity,
  SOCKET_EVENTS,
  UserNotificationDto,
} from '@minecolabs/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { RegisterPushSubscriptionDto } from './dto/notifications.dto';

export interface DispatchNotificationInput {
  userIds: string[];
  severity: NotificationSeverity;
  category: NotificationCategory;
  title: string;
  body: string;
  entityType?: string;
  entityId?: string;
  actionUrl?: string;
  dedupeKey?: string;
}

interface WebPushLike {
  setVapidDetails: (subject: string, publicKey: string, privateKey: string) => void;
  sendNotification: (
    sub: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
  ) => Promise<unknown>;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly vapidPublicKey: string | null;
  private readonly vapidPrivateKey: string | null;
  private readonly vapidSubject: string;
  private readonly fcmServerKey: string | null;
  private readonly fcmEndpoint: string;
  private webPushMod: WebPushLike | null | undefined;
  private scanTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly config: ConfigService,
  ) {
    this.vapidPublicKey = this.config.get<string>('VAPID_PUBLIC_KEY')?.trim() || null;
    this.vapidPrivateKey = this.config.get<string>('VAPID_PRIVATE_KEY')?.trim() || null;
    this.vapidSubject =
      this.config.get<string>('VAPID_SUBJECT')?.trim() || 'mailto:ops@minecolabs.local';
    this.fcmServerKey = this.config.get<string>('FCM_SERVER_KEY')?.trim() || null;
    this.fcmEndpoint =
      this.config.get<string>('FCM_ENDPOINT')?.trim() ||
      'https://fcm.googleapis.com/fcm/send';
  }

  onModuleInit() {
    // Periodic SLA & certificate/vehicle expiry alert scan (every 6 hours, deduplicated per day)
    this.scanTimer = setInterval(() => {
      void this.scanOperationalAlerts().catch((err) => {
        this.logger.warn(
          `Scheduled operational alert scan failed: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }, 6 * 3_600_000);
  }

  onModuleDestroy() {
    if (this.scanTimer) {
      clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
  }

  private loadWebPush(): WebPushLike | null {
    if (!this.vapidPublicKey || !this.vapidPrivateKey) return null;
    if (this.webPushMod !== undefined) return this.webPushMod;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('web-push') as WebPushLike;
      mod.setVapidDetails(this.vapidSubject, this.vapidPublicKey, this.vapidPrivateKey);
      this.webPushMod = mod;
    } catch {
      this.logger.warn(
        'Optional module "web-push" is not installed; Web Push VAPID delivery disabled.',
      );
      this.webPushMod = null;
    }
    return this.webPushMod;
  }

  getVapidPublicKey() {
    return {
      vapidPublicKey: this.vapidPublicKey,
      webPushConfigured: Boolean(this.vapidPublicKey && this.vapidPrivateKey),
      fcmConfigured: Boolean(this.fcmServerKey),
    };
  }

  private mapDto(row: {
    id: string;
    severity: NotificationSeverity;
    category: NotificationCategory;
    title: string;
    body: string;
    entityType: string | null;
    entityId: string | null;
    actionUrl: string | null;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
  }): UserNotificationDto {
    return {
      id: row.id,
      severity: row.severity as unknown as SharedNotificationSeverity,
      category: row.category as unknown as SharedNotificationCategory,
      title: row.title,
      body: row.body,
      entityType: row.entityType,
      entityId: row.entityId,
      actionUrl: row.actionUrl,
      isRead: row.isRead,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async dispatch(input: DispatchNotificationInput): Promise<{ created: number }> {
    const uniqueUserIds = Array.from(new Set(input.userIds.filter(Boolean)));
    if (uniqueUserIds.length === 0) return { created: 0 };

    const createdRows: Array<{
      id: string;
      userId: string;
      severity: NotificationSeverity;
      category: NotificationCategory;
      title: string;
      body: string;
      entityType: string | null;
      entityId: string | null;
      actionUrl: string | null;
      isRead: boolean;
      readAt: Date | null;
      createdAt: Date;
    }> = [];

    for (const userId of uniqueUserIds) {
      if (input.dedupeKey) {
        const existing = await this.prisma.userNotification.findUnique({
          where: { userId_dedupeKey: { userId, dedupeKey: input.dedupeKey } },
          select: { id: true },
        });
        if (existing) continue;
      }

      try {
        const created = await this.prisma.userNotification.create({
          data: {
            userId,
            severity: input.severity,
            category: input.category,
            title: input.title,
            body: input.body,
            entityType: input.entityType ?? null,
            entityId: input.entityId ?? null,
            actionUrl: input.actionUrl ?? null,
            dedupeKey: input.dedupeKey ?? null,
          },
        });
        createdRows.push(created);
        this.realtime.emitToUser(
          userId,
          SOCKET_EVENTS.NOTIFICATION_CREATED,
          this.mapDto(created),
        );
      } catch {
        // Ignore dedupe race collisions silently
      }
    }

    if (createdRows.length > 0) {
      const targetIds = createdRows.map((r) => r.userId);
      void this.deliverExternalPush(targetIds, input).catch((err) => {
        this.logger.warn(
          `External push dispatch warning: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }

    return { created: createdRows.length };
  }

  async notifyRoles(
    roles: RoleCode[],
    payload: Omit<DispatchNotificationInput, 'userIds'>,
    excludeUserId?: string,
  ) {
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: roles },
        ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      },
      select: { id: true },
    });
    return this.dispatch({
      ...payload,
      userIds: users.map((u) => u.id),
    });
  }

  private async deliverExternalPush(
    userIds: string[],
    input: DispatchNotificationInput,
  ): Promise<void> {
    const subs = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: userIds }, isActive: true },
    });
    if (subs.length === 0) return;

    const webPush = this.loadWebPush();
    const payloadStr = JSON.stringify({
      title: input.title,
      body: input.body,
      severity: input.severity,
      category: input.category,
      url: input.actionUrl || '/',
    });

    for (const sub of subs) {
      if (sub.channel === PushChannel.WEB_PUSH && webPush && sub.endpoint && sub.p256dh && sub.auth) {
        try {
          await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payloadStr,
          );
        } catch (err) {
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          if (statusCode === 404 || statusCode === 410) {
            await this.prisma.pushSubscription
              .update({ where: { id: sub.id }, data: { isActive: false } })
              .catch(() => undefined);
          }
        }
      } else if (sub.channel === PushChannel.FCM_ANDROID && this.fcmServerKey && sub.deviceToken) {
        try {
          await fetch(this.fcmEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `key=${this.fcmServerKey}`,
            },
            body: JSON.stringify({
              to: sub.deviceToken,
              priority: input.severity === NotificationSeverity.CRITICAL ? 'high' : 'normal',
              notification: {
                title: input.title,
                body: input.body,
              },
              data: {
                category: input.category,
                severity: input.severity,
                actionUrl: input.actionUrl || '/',
                entityType: input.entityType || '',
                entityId: input.entityId || '',
              },
            }),
          });
        } catch {
          // Non-blocking FCM delivery failure
        }
      }
    }
  }

  async getInbox(userId: string, limit = 40): Promise<NotificationInboxDto> {
    const safeLimit = Math.min(Math.max(limit, 1), 200);
    const [unreadCount, rows, activeSubscriptionsCount] = await Promise.all([
      this.prisma.userNotification.count({
        where: { userId, isRead: false },
      }),
      this.prisma.userNotification.findMany({
        where: { userId },
        orderBy: [{ isRead: 'asc' }, { createdAt: 'desc' }],
        take: safeLimit,
      }),
      this.prisma.pushSubscription.count({
        where: { userId, isActive: true },
      }),
    ]);

    return {
      unreadCount,
      items: rows.map((r) => this.mapDto(r)),
      vapidPublicKey: this.vapidPublicKey,
      webPushConfigured: Boolean(this.vapidPublicKey && this.vapidPrivateKey),
      fcmConfigured: Boolean(this.fcmServerKey),
      activeSubscriptionsCount,
    };
  }

  async markRead(userId: string, id: string) {
    await this.prisma.userNotification.updateMany({
      where: { id, userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.userNotification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { ok: true };
  }

  async registerSubscription(userId: string, dto: RegisterPushSubscriptionDto) {
    if (dto.channel === PushChannel.WEB_PUSH) {
      if (!dto.endpoint || !dto.p256dh || !dto.auth) {
        throw new BadRequestException(
          'Web Push subscription memerlukan endpoint, p256dh, dan auth key.',
        );
      }
      const existing = await this.prisma.pushSubscription.findFirst({
        where: { userId, channel: PushChannel.WEB_PUSH, endpoint: dto.endpoint },
      });
      if (existing) {
        return this.prisma.pushSubscription.update({
          where: { id: existing.id },
          data: {
            p256dh: dto.p256dh,
            auth: dto.auth,
            userAgent: dto.userAgent?.slice(0, 300) ?? existing.userAgent,
            isActive: true,
            lastUsedAt: new Date(),
          },
        });
      }
      return this.prisma.pushSubscription.create({
        data: {
          userId,
          channel: PushChannel.WEB_PUSH,
          endpoint: dto.endpoint,
          p256dh: dto.p256dh,
          auth: dto.auth,
          userAgent: dto.userAgent?.slice(0, 300) ?? null,
        },
      });
    }

    if (!dto.deviceToken) {
      throw new BadRequestException('FCM Android subscription memerlukan deviceToken.');
    }
    const existing = await this.prisma.pushSubscription.findFirst({
      where: { userId, channel: PushChannel.FCM_ANDROID, deviceToken: dto.deviceToken },
    });
    if (existing) {
      return this.prisma.pushSubscription.update({
        where: { id: existing.id },
        data: { isActive: true, lastUsedAt: new Date() },
      });
    }
    return this.prisma.pushSubscription.create({
      data: {
        userId,
        channel: PushChannel.FCM_ANDROID,
        deviceToken: dto.deviceToken,
        userAgent: dto.userAgent?.slice(0, 300) ?? null,
      },
    });
  }

  async unregisterSubscription(userId: string, id: string) {
    await this.prisma.pushSubscription.updateMany({
      where: { id, userId },
      data: { isActive: false },
    });
    return { ok: true };
  }

  /**
   * Operational Alert Escalation Scanner:
   * - Work Orders approaching/breaching SLA
   * - Training / KIMPER / SIMPER certificates expiring at H-60, H-30, H-7, or EXPIRED
   * - Vehicle STNK / KIR / Insurance / Commissioning expiring at H-60, H-30, H-7, or EXPIRED
   */
  async scanOperationalAlerts(): Promise<{
    slaAlerts: number;
    trainingAlerts: number;
    fleetComplianceAlerts: number;
  }> {
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const supervisoryRoles: RoleCode[] = [
      RoleCode.SUPER_ADMIN,
      RoleCode.ADMIN,
      RoleCode.SUPERVISOR,
      RoleCode.FOREMAN,
    ];

    let slaAlerts = 0;
    let trainingAlerts = 0;
    let fleetComplianceAlerts = 0;

    // 1. Work Orders breaching or within 2 hours of SLA
    const soonThreshold = new Date(now.getTime() + 2 * 3_600_000);
    const slaTickets = await this.prisma.ticket.findMany({
      where: {
        status: {
          in: [
            TicketStatus.QUEUED,
            TicketStatus.WAITING_PERMIT,
            TicketStatus.IN_PROGRESS,
            TicketStatus.WAITING_PART,
            TicketStatus.REWORK_REQUIRED,
            TicketStatus.PENDING_APPROVAL,
          ],
        },
        slaDueAt: { lte: soonThreshold },
      },
      select: {
        id: true,
        code: true,
        title: true,
        priority: true,
        slaDueAt: true,
        assigneeId: true,
      },
      take: 40,
    });

    for (const tk of slaTickets) {
      const breached = tk.slaDueAt && tk.slaDueAt.getTime() < now.getTime();
      const res = await this.notifyRoles(supervisoryRoles, {
        severity: breached ? NotificationSeverity.CRITICAL : NotificationSeverity.WARNING,
        category: NotificationCategory.TICKET_SLA,
        title: breached
          ? `SLA Terlewati: ${tk.code}`
          : `SLA Mendekati Batas (< 2j): ${tk.code}`,
        body: `${tk.title} (${tk.priority}) — target SLA ${tk.slaDueAt?.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
        entityType: 'Ticket',
        entityId: tk.id,
        actionUrl: `/tickets/${tk.id}`,
        dedupeKey: `sla:${tk.id}:${breached ? 'breach' : 'soon'}:${dayKey}`,
      });
      slaAlerts += res.created;

      if (tk.assigneeId) {
        const r2 = await this.dispatch({
          userIds: [tk.assigneeId],
          severity: breached ? NotificationSeverity.CRITICAL : NotificationSeverity.WARNING,
          category: NotificationCategory.TICKET_SLA,
          title: breached ? `SLA WO Anda Terlewati: ${tk.code}` : `SLA WO < 2 Jam: ${tk.code}`,
          body: tk.title,
          entityType: 'Ticket',
          entityId: tk.id,
          actionUrl: `/tickets/${tk.id}`,
          dedupeKey: `sla-assignee:${tk.id}:${breached ? 'breach' : 'soon'}:${dayKey}`,
        });
        slaAlerts += r2.created;
      }
    }

    // 2. Training / KIMPER / SIMPER Certificate Expiry (H-60, H-30, H-7, EXPIRED)
    const sixtyDaysAhead = new Date(now.getTime() + 61 * 86_400_000);
    const expiringTraining = await this.prisma.employeeTrainingRecord.findMany({
      where: {
        expiresAt: { not: null, lte: sixtyDaysAhead },
      },
      include: {
        employee: { select: { id: true, employeeCode: true, fullName: true, userId: true } },
        training: { select: { code: true, name: true } },
      },
      take: 100,
    });

    for (const rec of expiringTraining) {
      const evalRes = evaluateExpiryAlertTier(rec.expiresAt, now);
      if (!evalRes.alertTier) continue;
      const severity =
        evalRes.alertTier === 'EXPIRED' || evalRes.alertTier === 'H7'
          ? NotificationSeverity.CRITICAL
          : NotificationSeverity.WARNING;

      const labelTier =
        evalRes.alertTier === 'EXPIRED'
          ? 'KEDALUWARSA'
          : `${evalRes.alertTier} (${evalRes.daysRemaining} hari lagi)`;

      const r1 = await this.notifyRoles(supervisoryRoles, {
        severity,
        category: NotificationCategory.TRAINING_EXPIRY,
        title: `Sertifikat ${rec.training.code} ${labelTier}`,
        body: `${rec.employee.employeeCode} — ${rec.employee.fullName} (${rec.training.name})`,
        entityType: 'Training',
        entityId: rec.id,
        actionUrl: '/workforce',
        dedupeKey: `cert:${rec.id}:${evalRes.alertTier}:${dayKey}`,
      });
      trainingAlerts += r1.created;

      if (rec.employee.userId) {
        const r2 = await this.dispatch({
          userIds: [rec.employee.userId],
          severity,
          category: NotificationCategory.TRAINING_EXPIRY,
          title: `Pengingat Sertifikat ${rec.training.code}: ${labelTier}`,
          body: `Segera lakukan perpanjangan ${rec.training.name} sebelum masa berlaku berakhir.`,
          entityType: 'Training',
          entityId: rec.id,
          actionUrl: '/workforce',
          dedupeKey: `cert-self:${rec.id}:${evalRes.alertTier}:${dayKey}`,
        });
        trainingAlerts += r2.created;
      }
    }

    // 3. Vehicle Compliance Docs (STNK, KIR, Asuransi, Commissioning) H-60/H-30/H-7/EXPIRED
    const vehicles = await this.prisma.vehicle.findMany({
      where: { isActive: true },
      select: {
        id: true,
        hullNumber: true,
        plateNumber: true,
        stnkExpiresAt: true,
        kirExpiresAt: true,
        insuranceExpiresAt: true,
        commissioningExpiresAt: true,
      },
    });

    for (const v of vehicles) {
      const docChecks: Array<{ key: string; label: string; date: Date | null }> = [
        { key: 'stnk', label: 'STNK', date: v.stnkExpiresAt },
        { key: 'kir', label: 'KIR', date: v.kirExpiresAt },
        { key: 'insurance', label: 'Asuransi', date: v.insuranceExpiresAt },
        { key: 'comm', label: 'Commissioning', date: v.commissioningExpiresAt },
      ];
      for (const doc of docChecks) {
        const evalRes = evaluateExpiryAlertTier(doc.date, now);
        if (!evalRes.alertTier) continue;
        const severity =
          evalRes.alertTier === 'EXPIRED' || evalRes.alertTier === 'H7'
            ? NotificationSeverity.CRITICAL
            : NotificationSeverity.WARNING;
        const labelTier =
          evalRes.alertTier === 'EXPIRED'
            ? 'KEDALUWARSA'
            : `${evalRes.alertTier} (${evalRes.daysRemaining} hari lagi)`;

        const r = await this.notifyRoles(supervisoryRoles, {
          severity,
          category: NotificationCategory.FLEET_COMPLIANCE,
          title: `${doc.label} Unit ${v.hullNumber} ${labelTier}`,
          body: `Dokumen ${doc.label} sarana ${v.hullNumber}${v.plateNumber ? ` (${v.plateNumber})` : ''} perlu perpanjangan.`,
          entityType: 'Vehicle',
          entityId: v.id,
          actionUrl: '/fleet',
          dedupeKey: `fleet-doc:${v.id}:${doc.key}:${evalRes.alertTier}:${dayKey}`,
        });
        fleetComplianceAlerts += r.created;
      }
    }

    return { slaAlerts, trainingAlerts, fleetComplianceAlerts };
  }
}
