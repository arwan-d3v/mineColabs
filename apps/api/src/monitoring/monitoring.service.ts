import { timingSafeEqual } from 'crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuditAction,
  NotificationCategory,
  NotificationSeverity,
  Prisma,
  RoleCode,
  TicketStatus,
} from '@prisma/client';
import {
  evaluateNetworkNodeHealth,
  inferNetworkLinkType,
  isCollectorHeartbeatStale,
  MonitoringSiteDto,
  NetworkAssetDto,
  NetworkClientInfoDto,
  NetworkLinkDto,
  NetworkTopologyResponseDto,
  NetworkUpdateEventDto,
  PERMISSIONS,
  SiteHeartbeatEventDto,
  SOCKET_EVENTS,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  CreateManualNetworkLinkDto,
  IngestMonitoringPayloadDto,
  UpdateNetworkAssetDto,
} from './dto/monitoring.dto';

const OPEN_TICKET_STATUSES: TicketStatus[] = [
  TicketStatus.QUEUED,
  TicketStatus.WAITING_PERMIT,
  TicketStatus.IN_PROGRESS,
  TicketStatus.WAITING_PART,
  TicketStatus.PENDING_APPROVAL,
  TicketStatus.REWORK_REQUIRED,
];

const HEARTBEAT_TIMEOUT_SEC = 120;
const WATCHDOG_INTERVAL_MS = 30_000;

@Injectable()
export class MonitoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MonitoringService.name);
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.watchdogTimer = setInterval(() => {
      void this.checkStaleCollectors().catch((err) => {
        this.logger.warn(
          `Monitoring heartbeat watchdog error: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    }, WATCHDOG_INTERVAL_MS);
  }

  onModuleDestroy() {
    if (this.watchdogTimer) {
      clearInterval(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  verifyAgentToken(providedToken: string | undefined) {
    const expected = this.config.get<string>('MONITORING_AGENT_TOKEN')?.trim();
    if (!expected) {
      throw new UnauthorizedException(
        'MONITORING_AGENT_TOKEN is not configured on the server.',
      );
    }
    const provided = (providedToken ?? '').trim();
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new UnauthorizedException('Invalid monitoring agent token');
    }
  }

  private mapSite(row: {
    id: string;
    code: string;
    name: string;
    lastHeartbeat: Date | null;
    collectorOk: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): MonitoringSiteDto {
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      lastHeartbeat: row.lastHeartbeat ? row.lastHeartbeat.toISOString() : null,
      collectorOk: row.collectorOk,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private mapAsset(
    row: {
      id: string;
      siteId: string;
      librenmsDeviceId: number;
      hostname: string;
      displayName: string;
      ipAddress: string;
      deviceType: string;
      siteArea: string;
      latitude: number | null;
      longitude: number | null;
      status: string;
      pingMs: number | null;
      jitterMs: number | null;
      packetLoss: number | null;
      clientCount: number;
      clientsJson: Prisma.JsonValue | null;
      lastSyncedAt: Date;
    },
    openTicketsCount = 0,
  ): NetworkAssetDto {
    const clients = Array.isArray(row.clientsJson)
      ? (row.clientsJson as unknown as NetworkClientInfoDto[])
      : null;
    return {
      id: row.id,
      siteId: row.siteId,
      librenmsDeviceId: row.librenmsDeviceId,
      hostname: row.hostname,
      displayName: row.displayName,
      ipAddress: row.ipAddress,
      deviceType: row.deviceType,
      siteArea: row.siteArea,
      latitude: row.latitude,
      longitude: row.longitude,
      status: row.status,
      pingMs: row.pingMs,
      jitterMs: row.jitterMs,
      packetLoss: row.packetLoss,
      clientCount: row.clientCount,
      clientsJson: clients,
      lastSyncedAt: row.lastSyncedAt.toISOString(),
      openTicketsCount,
    };
  }

  private mapLink(row: {
    id: string;
    fromAssetId: string;
    toAssetId: string;
    localPort: string | null;
    remotePort: string | null;
    linkType: string;
    signalDbm: number | null;
    isManual: boolean;
    status: string;
    updatedAt: Date;
  }): NetworkLinkDto {
    return {
      id: row.id,
      fromAssetId: row.fromAssetId,
      toAssetId: row.toAssetId,
      localPort: row.localPort,
      remotePort: row.remotePort,
      linkType: row.linkType,
      signalDbm: row.signalDbm,
      isManual: row.isManual,
      status: row.status,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async findMonitoringRecipientUserIds(): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: {
        isActive: true,
        role: { not: RoleCode.GUEST },
      },
      select: {
        id: true,
        role: true,
        roleRef: {
          select: {
            permissions: {
              select: { permission: { select: { code: true } } },
            },
          },
        },
        permissionOverrides: {
          select: {
            effect: true,
            permission: { select: { code: true } },
          },
        },
      },
    });

    const recipientIds: string[] = [];
    for (const u of users) {
      if (u.role === RoleCode.SUPER_ADMIN) {
        recipientIds.push(u.id);
        continue;
      }
      const permSet = new Set(
        (u.roleRef?.permissions ?? []).map((rp) => rp.permission.code),
      );
      for (const ov of u.permissionOverrides) {
        if (ov.effect === 'GRANT') permSet.add(ov.permission.code);
        else if (ov.effect === 'REVOKE') permSet.delete(ov.permission.code);
      }
      if (permSet.has(PERMISSIONS.MONITORING_READ)) {
        recipientIds.push(u.id);
      }
    }
    return recipientIds;
  }

  async ingest(dto: IngestMonitoringPayloadDto) {
    const now = dto.timestamp ? new Date(dto.timestamp) : new Date();
    const safeNow = Number.isNaN(now.getTime()) ? new Date() : now;
    const siteCode = dto.siteId.trim().toLowerCase();
    const fallbackName =
      dto.siteName?.trim() ||
      siteCode
        .split(/[-_]+/)
        .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ''))
        .join(' ');

    const existingSite = await this.prisma.monitoringSite.findUnique({
      where: { code: siteCode },
    });
    const wasDisconnected = existingSite ? !existingSite.collectorOk : false;

    const site = await this.prisma.monitoringSite.upsert({
      where: { code: siteCode },
      update: {
        lastHeartbeat: safeNow,
        collectorOk: true,
        ...(dto.siteName?.trim() ? { name: dto.siteName.trim() } : {}),
      },
      create: {
        code: siteCode,
        name: fallbackName || siteCode,
        lastHeartbeat: safeNow,
        collectorOk: true,
      },
    });

    const existingAssets = await this.prisma.networkAsset.findMany({
      where: { siteId: site.id },
    });
    const existingByDeviceId = new Map(
      existingAssets.map((a) => [a.librenmsDeviceId, a]),
    );

    const newlyDownAssets: Array<{
      id: string;
      displayName: string;
      ipAddress: string;
      siteArea: string;
    }> = [];

    // Upsert nodes cleanly while preserving manually pinned coordinates & custom labels
    for (const node of dto.nodes) {
      const prev = existingByDeviceId.get(node.librenmsDeviceId);
      const effectiveStatus = evaluateNetworkNodeHealth({
        status: node.status,
        pingMs: node.pingMs,
        jitterMs: node.jitterMs,
        packetLoss: node.packetLoss,
      });

      const hostname = node.hostname?.trim() || prev?.hostname || `dev-${node.librenmsDeviceId}`;
      const incomingDisplayName = node.displayName?.trim() || hostname;
      // Refresh displayName automatically if the device hostname changed; otherwise preserve manual labels
      const displayName =
        prev && prev.hostname === hostname
          ? prev.displayName
          : incomingDisplayName;
      const ipAddress = node.ipAddress?.trim() || prev?.ipAddress || '0.0.0.0';
      const deviceType = prev?.deviceType || node.deviceType || 'ROUTER';
      const siteArea = prev?.siteArea || node.siteArea?.trim() || site.name;

      // Preserve admin-pinned coordinates if already set; otherwise accept collector coordinates
      const latitude =
        prev?.latitude !== null && prev?.latitude !== undefined
          ? prev.latitude
          : (node.latitude ?? null);
      const longitude =
        prev?.longitude !== null && prev?.longitude !== undefined
          ? prev.longitude
          : (node.longitude ?? null);

      const clientCount =
        typeof node.clientCount === 'number'
          ? node.clientCount
          : Array.isArray(node.clients)
            ? node.clients.length
            : (prev?.clientCount ?? 0);

      const clientsUpdate =
        Array.isArray(node.clients)
          ? (node.clients.slice(0, 150) as unknown as Prisma.InputJsonValue)
          : undefined;

      const saved = await this.prisma.networkAsset.upsert({
        where: {
          siteId_librenmsDeviceId: {
            siteId: site.id,
            librenmsDeviceId: node.librenmsDeviceId,
          },
        },
        update: {
          hostname,
          displayName,
          ipAddress,
          status: effectiveStatus,
          pingMs: node.pingMs !== undefined ? node.pingMs : prev?.pingMs ?? null,
          jitterMs: node.jitterMs !== undefined ? node.jitterMs : prev?.jitterMs ?? null,
          packetLoss: node.packetLoss !== undefined ? node.packetLoss : prev?.packetLoss ?? null,
          clientCount,
          ...(clientsUpdate !== undefined ? { clientsJson: clientsUpdate } : {}),
          ...(prev?.latitude == null && node.latitude != null ? { latitude: node.latitude } : {}),
          ...(prev?.longitude == null && node.longitude != null ? { longitude: node.longitude } : {}),
        },
        create: {
          siteId: site.id,
          librenmsDeviceId: node.librenmsDeviceId,
          hostname,
          displayName,
          ipAddress,
          deviceType,
          siteArea,
          latitude,
          longitude,
          status: effectiveStatus,
          pingMs: node.pingMs ?? null,
          jitterMs: node.jitterMs ?? null,
          packetLoss: node.packetLoss ?? null,
          clientCount,
          ...(clientsUpdate !== undefined ? { clientsJson: clientsUpdate } : {}),
        },
      });

      // Trigger CRITICAL alert on transition into DOWN (or first ingestion already DOWN)
      if (effectiveStatus === 'DOWN' && prev?.status !== 'DOWN') {
        newlyDownAssets.push({
          id: saved.id,
          displayName: saved.displayName,
          ipAddress: saved.ipAddress,
          siteArea: saved.siteArea,
        });
      }
    }

    // Auto-Prune orphaned nodes removed from LibreNMS / collector on FULL sync
    if (dto.syncType === 'full' && dto.nodes.length > 0) {
      const incomingDeviceIds = new Set(dto.nodes.map((n) => n.librenmsDeviceId));
      const staleAssetIds = existingAssets
        .filter((a) => !incomingDeviceIds.has(a.librenmsDeviceId))
        .map((a) => a.id);
      if (staleAssetIds.length > 0) {
        await this.prisma.networkAsset.deleteMany({
          where: { id: { in: staleAssetIds }, siteId: site.id },
        });
        this.logger.log(
          `Pruned ${staleAssetIds.length} stale node(s) no longer present in full sync for site "${site.code}".`,
        );
      }
    }

    // Re-fetch full site assets so links & broadcast payload are 100% consistent
    const allSiteAssets = await this.prisma.networkAsset.findMany({
      where: { siteId: site.id },
      orderBy: [{ deviceType: 'asc' }, { displayName: 'asc' }],
    });
    const assetById = new Map(allSiteAssets.map((a) => [a.id, a]));
    const assetIdByDeviceId = new Map(
      allSiteAssets.map((a) => [a.librenmsDeviceId, a.id]),
    );
    const assetStatusById = new Map(allSiteAssets.map((a) => [a.id, a.status]));

    let updatedLinks: NetworkLinkDto[] | undefined;

    if (dto.syncType === 'full' && Array.isArray(dto.links)) {
      const siteAssetIds = allSiteAssets.map((a) => a.id);
      const existingLinksBefore =
        siteAssetIds.length > 0
          ? await this.prisma.networkLink.findMany({
              where: { fromAssetId: { in: siteAssetIds } },
            })
          : [];
      const existingByPair = new Map(
        existingLinksBefore.map((l) => [`${l.fromAssetId}::${l.toAssetId}`, l]),
      );

      const activePairKeys = new Set<string>();
      for (const link of dto.links) {
        const fromId = assetIdByDeviceId.get(link.fromDeviceId);
        const toId = assetIdByDeviceId.get(link.toDeviceId);
        if (!fromId || !toId || fromId === toId) continue;

        const pairKey = `${fromId}::${toId}`;
        activePairKeys.add(pairKey);

        const endpointDown =
          assetStatusById.get(fromId) === 'DOWN' || assetStatusById.get(toId) === 'DOWN';
        const endpointWarn =
          assetStatusById.get(fromId) === 'WARNING' || assetStatusById.get(toId) === 'WARNING';
        const linkStatus =
          endpointDown || String(link.status ?? '').toUpperCase() === 'DOWN'
            ? 'DOWN'
            : endpointWarn || String(link.status ?? '').toUpperCase() === 'WARNING'
              ? 'WARNING'
              : 'UP';

        const inferredLinkType = inferNetworkLinkType({
          linkType: link.linkType,
          localPort: link.localPort,
          remotePort: link.remotePort,
          fromDeviceType: assetById.get(fromId)?.deviceType,
          toDeviceType: assetById.get(toId)?.deviceType,
          signalDbm: link.signalDbm,
        });

        const existingLink = existingByPair.get(pairKey);
        if (existingLink?.isManual) {
          // Preserve manual link type/labels while keeping real-time health status synced
          await this.prisma.networkLink.update({
            where: { id: existingLink.id },
            data: {
              status: linkStatus,
              ...(link.signalDbm !== undefined ? { signalDbm: link.signalDbm } : {}),
            },
          });
        } else {
          await this.prisma.networkLink.upsert({
            where: { fromAssetId_toAssetId: { fromAssetId: fromId, toAssetId: toId } },
            update: {
              localPort: link.localPort?.trim() || null,
              remotePort: link.remotePort?.trim() || null,
              linkType: inferredLinkType,
              signalDbm: link.signalDbm ?? null,
              status: linkStatus,
            },
            create: {
              fromAssetId: fromId,
              toAssetId: toId,
              localPort: link.localPort?.trim() || null,
              remotePort: link.remotePort?.trim() || null,
              linkType: inferredLinkType,
              signalDbm: link.signalDbm ?? null,
              isManual: false,
              status: linkStatus,
            },
          });
        }
      }

      // Remove stale auto-discovered links only (NEVER prune admin-created manual links)
      if (siteAssetIds.length > 0) {
        const staleAutoIds = existingLinksBefore
          .filter(
            (l) =>
              !l.isManual && !activePairKeys.has(`${l.fromAssetId}::${l.toAssetId}`),
          )
          .map((l) => l.id);
        if (staleAutoIds.length > 0) {
          await this.prisma.networkLink.deleteMany({
            where: { id: { in: staleAutoIds }, isManual: false },
          });
        }

        // Sync live endpoint status onto manual links not reported by LLDP
        for (const l of existingLinksBefore) {
          if (!l.isManual || activePairKeys.has(`${l.fromAssetId}::${l.toAssetId}`)) continue;
          const s1 = assetStatusById.get(l.fromAssetId);
          const s2 = assetStatusById.get(l.toAssetId);
          const derived =
            s1 === 'DOWN' || s2 === 'DOWN'
              ? 'DOWN'
              : s1 === 'WARNING' || s2 === 'WARNING'
                ? 'WARNING'
                : 'UP';
          if (derived !== l.status) {
            await this.prisma.networkLink.update({
              where: { id: l.id },
              data: { status: derived },
            });
          }
        }
      }
    } else if (allSiteAssets.length > 0) {
      // On fast push, still reflect endpoint DOWN/WARNING status onto existing links
      const existingLinks = await this.prisma.networkLink.findMany({
        where: { fromAssetId: { in: allSiteAssets.map((a) => a.id) } },
      });
      for (const l of existingLinks) {
        const s1 = assetStatusById.get(l.fromAssetId);
        const s2 = assetStatusById.get(l.toAssetId);
        const derived =
          s1 === 'DOWN' || s2 === 'DOWN'
            ? 'DOWN'
            : s1 === 'WARNING' || s2 === 'WARNING'
              ? 'WARNING'
              : 'UP';
        if (derived !== l.status) {
          await this.prisma.networkLink.update({
            where: { id: l.id },
            data: { status: derived },
          });
        }
      }
    }

    const siteAssetIds = allSiteAssets.map((a) => a.id);
    const [linksRows, openTicketGroups] = await Promise.all([
      siteAssetIds.length > 0
        ? this.prisma.networkLink.findMany({
            where: { fromAssetId: { in: siteAssetIds } },
          })
        : Promise.resolve([]),
      siteAssetIds.length > 0
        ? this.prisma.ticket.groupBy({
            by: ['networkAssetId'],
            where: {
              networkAssetId: { in: siteAssetIds },
              status: { in: OPEN_TICKET_STATUSES },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const openTicketsByAsset = new Map<string, number>();
    for (const grp of openTicketGroups) {
      if (grp.networkAssetId) {
        openTicketsByAsset.set(grp.networkAssetId, grp._count._all);
      }
    }

    updatedLinks = linksRows.map((l) => this.mapLink(l));
    const mappedSite = this.mapSite(site);
    const mappedNodes = allSiteAssets.map((a) =>
      this.mapAsset(a, openTicketsByAsset.get(a.id) ?? 0),
    );

    const wsPayload: NetworkUpdateEventDto = {
      site: mappedSite,
      syncType: dto.syncType,
      nodes: mappedNodes,
      links: updatedLinks,
      timestamp: safeNow.toISOString(),
    };
    this.realtime.emitToNetworkMap(SOCKET_EVENTS.NETWORK_UPDATE, wsPayload);

    if (wasDisconnected) {
      const hbPayload: SiteHeartbeatEventDto = {
        siteId: mappedSite.id,
        siteCode: mappedSite.code,
        siteName: mappedSite.name,
        collectorOk: true,
        lastHeartbeat: mappedSite.lastHeartbeat,
      };
      this.realtime.emitToNetworkMap(SOCKET_EVENTS.SITE_HEARTBEAT, hbPayload);
    }

    // Dispatch CRITICAL alerts + Sound Notifier for newly DOWN nodes (15-min dedupe cooldown)
    if (newlyDownAssets.length > 0) {
      const recipients = await this.findMonitoringRecipientUserIds();
      const bucket15m = Math.floor(Date.now() / (15 * 60_000));
      for (const down of newlyDownAssets) {
        await this.notifications.dispatch({
          userIds: recipients,
          severity: NotificationSeverity.CRITICAL,
          category: NotificationCategory.NETWORK_MONITORING,
          title: `Network Node DOWN: ${down.displayName}`,
          body: `Perangkat ${down.displayName} (${down.ipAddress}) di area ${down.siteArea} (${site.name}) tidak merespons / DOWN. Segera periksa link atau buat Work Order gangguan.`,
          entityType: 'NetworkAsset',
          entityId: down.id,
          actionUrl: `/monitoring?site=${encodeURIComponent(site.code)}&assetId=${encodeURIComponent(down.id)}`,
          dedupeKey: `net-node-down:${down.id}:${bucket15m}`,
        });
      }
    }

    return {
      ok: true,
      siteCode: site.code,
      syncType: dto.syncType,
      nodesProcessed: dto.nodes.length,
      linksCount: updatedLinks.length,
      alertsTriggered: newlyDownAssets.length,
      serverTime: new Date().toISOString(),
    };
  }

  async getTopology(siteCode?: string): Promise<NetworkTopologyResponseDto> {
    const sitesRows = await this.prisma.monitoringSite.findMany({
      orderBy: [{ createdAt: 'asc' }],
    });

    const selectedSite =
      (siteCode
        ? sitesRows.find((s) => s.code === siteCode.trim().toLowerCase())
        : null) ??
      sitesRows[0] ??
      null;

    if (!selectedSite) {
      return {
        sites: [],
        site: null,
        nodes: [],
        links: [],
        summary: {
          totalNodes: 0,
          upCount: 0,
          warningCount: 0,
          downCount: 0,
          totalClients: 0,
          unplacedCount: 0,
        },
      };
    }

    // Ensure collectorOk reflects real-time staleness on read as well
    const staleNow = isCollectorHeartbeatStale(
      selectedSite.lastHeartbeat,
      Date.now(),
      HEARTBEAT_TIMEOUT_SEC,
    );
    const effectiveSite =
      selectedSite.collectorOk && staleNow
        ? { ...selectedSite, collectorOk: false }
        : selectedSite;

    const assetsRows = await this.prisma.networkAsset.findMany({
      where: { siteId: selectedSite.id },
      orderBy: [{ status: 'asc' }, { displayName: 'asc' }],
    });

    const assetIds = assetsRows.map((a) => a.id);
    const [linksRows, openTicketGroups] = await Promise.all([
      assetIds.length > 0
        ? this.prisma.networkLink.findMany({
            where: { fromAssetId: { in: assetIds } },
          })
        : Promise.resolve([]),
      assetIds.length > 0
        ? this.prisma.ticket.groupBy({
            by: ['networkAssetId'],
            where: {
              networkAssetId: { in: assetIds },
              status: { in: OPEN_TICKET_STATUSES },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const openTicketsByAsset = new Map<string, number>();
    for (const grp of openTicketGroups) {
      if (grp.networkAssetId) {
        openTicketsByAsset.set(grp.networkAssetId, grp._count._all);
      }
    }

    const nodes = assetsRows.map((a) =>
      this.mapAsset(a, openTicketsByAsset.get(a.id) ?? 0),
    );
    const links = linksRows.map((l) => this.mapLink(l));

    let upCount = 0;
    let warningCount = 0;
    let downCount = 0;
    let totalClients = 0;
    let unplacedCount = 0;

    for (const n of nodes) {
      if (n.status === 'DOWN') downCount += 1;
      else if (n.status === 'WARNING') warningCount += 1;
      else upCount += 1;
      totalClients += n.clientCount;
      if (n.latitude == null || n.longitude == null) unplacedCount += 1;
    }

    return {
      sites: sitesRows.map((s) =>
        this.mapSite(
          s.id === effectiveSite.id
            ? effectiveSite
            : s.collectorOk &&
                isCollectorHeartbeatStale(s.lastHeartbeat, Date.now(), HEARTBEAT_TIMEOUT_SEC)
              ? { ...s, collectorOk: false }
              : s,
        ),
      ),
      site: this.mapSite(effectiveSite),
      nodes,
      links,
      summary: {
        totalNodes: nodes.length,
        upCount,
        warningCount,
        downCount,
        totalClients,
        unplacedCount,
      },
    };
  }

  async updateAsset(
    id: string,
    dto: UpdateNetworkAssetDto,
    actorId: string,
    ipAddress?: string,
  ): Promise<NetworkAssetDto> {
    const existing = await this.prisma.networkAsset.findUnique({
      where: { id },
      include: { site: true },
    });
    if (!existing) {
      throw new NotFoundException('Network asset not found');
    }

    const updated = await this.prisma.networkAsset.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined ? { displayName: dto.displayName.trim() } : {}),
        ...(dto.deviceType !== undefined ? { deviceType: dto.deviceType } : {}),
        ...(dto.siteArea !== undefined ? { siteArea: dto.siteArea.trim() } : {}),
        ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
        ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
      },
    });

    await this.audit.record({
      action: AuditAction.NETWORK_ASSET_UPDATED,
      entityType: 'NetworkAsset',
      entityId: updated.id,
      actorId,
      ipAddress,
      metadata: {
        displayName: updated.displayName,
        deviceType: updated.deviceType,
        siteArea: updated.siteArea,
        latitude: updated.latitude,
        longitude: updated.longitude,
      },
    });

    // Broadcast updated topology to all live viewers on the map
    await this.broadcastTopologySnapshot(existing.site.code);

    return this.mapAsset(updated);
  }

  private async broadcastTopologySnapshot(siteCode: string) {
    const topo = await this.getTopology(siteCode);
    if (!topo.site) return;
    const wsPayload: NetworkUpdateEventDto = {
      site: topo.site,
      syncType: 'full',
      nodes: topo.nodes,
      links: topo.links,
      timestamp: new Date().toISOString(),
    };
    this.realtime.emitToNetworkMap(SOCKET_EVENTS.NETWORK_UPDATE, wsPayload);
  }

  async createManualLink(
    dto: CreateManualNetworkLinkDto,
    actorId: string,
    ipAddress?: string,
  ): Promise<NetworkLinkDto> {
    if (dto.fromAssetId === dto.toAssetId) {
      throw new BadRequestException('Source and destination nodes must be different');
    }

    const [fromAsset, toAsset] = await Promise.all([
      this.prisma.networkAsset.findUnique({
        where: { id: dto.fromAssetId },
        include: { site: true },
      }),
      this.prisma.networkAsset.findUnique({
        where: { id: dto.toAssetId },
      }),
    ]);

    if (!fromAsset || !toAsset) {
      throw new NotFoundException('Source or destination network asset not found');
    }
    if (fromAsset.siteId !== toAsset.siteId) {
      throw new BadRequestException('Both nodes must belong to the same monitoring site');
    }

    const linkType = inferNetworkLinkType({
      linkType: dto.linkType,
      localPort: dto.localPort,
      remotePort: dto.remotePort,
      fromDeviceType: fromAsset.deviceType,
      toDeviceType: toAsset.deviceType,
      signalDbm: dto.signalDbm,
    });

    const linkStatus =
      fromAsset.status === 'DOWN' || toAsset.status === 'DOWN'
        ? 'DOWN'
        : fromAsset.status === 'WARNING' || toAsset.status === 'WARNING'
          ? 'WARNING'
          : 'UP';

    const saved = await this.prisma.networkLink.upsert({
      where: {
        fromAssetId_toAssetId: {
          fromAssetId: fromAsset.id,
          toAssetId: toAsset.id,
        },
      },
      update: {
        linkType,
        localPort: dto.localPort?.trim() || null,
        remotePort: dto.remotePort?.trim() || null,
        signalDbm: dto.signalDbm ?? null,
        isManual: true,
        status: linkStatus,
      },
      create: {
        fromAssetId: fromAsset.id,
        toAssetId: toAsset.id,
        linkType,
        localPort: dto.localPort?.trim() || null,
        remotePort: dto.remotePort?.trim() || null,
        signalDbm: dto.signalDbm ?? null,
        isManual: true,
        status: linkStatus,
      },
    });

    await this.audit.record({
      action: AuditAction.NETWORK_ASSET_UPDATED,
      entityType: 'NetworkLink',
      entityId: saved.id,
      actorId,
      ipAddress,
      metadata: {
        operation: 'LINK_CREATED',
        fromAssetId: fromAsset.id,
        toAssetId: toAsset.id,
        linkType: saved.linkType,
        localPort: saved.localPort,
        remotePort: saved.remotePort,
        signalDbm: saved.signalDbm,
      },
    });

    await this.broadcastTopologySnapshot(fromAsset.site.code);
    return this.mapLink(saved);
  }

  async deleteLink(id: string, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.networkLink.findUnique({
      where: { id },
      include: { fromAsset: { include: { site: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Network link not found');
    }

    await this.prisma.networkLink.delete({ where: { id } });

    await this.audit.record({
      action: AuditAction.NETWORK_ASSET_UPDATED,
      entityType: 'NetworkLink',
      entityId: id,
      actorId,
      ipAddress,
      metadata: {
        operation: 'LINK_DELETED',
        fromAssetId: existing.fromAssetId,
        toAssetId: existing.toAssetId,
        linkType: existing.linkType,
      },
    });

    await this.broadcastTopologySnapshot(existing.fromAsset.site.code);
    return { deleted: true, id };
  }

  async deleteAsset(id: string, actorId: string, ipAddress?: string) {
    const existing = await this.prisma.networkAsset.findUnique({
      where: { id },
      include: { site: true },
    });
    if (!existing) {
      throw new NotFoundException('Network asset not found');
    }

    await this.prisma.networkAsset.delete({ where: { id } });

    await this.audit.record({
      action: AuditAction.NETWORK_ASSET_UPDATED,
      entityType: 'NetworkAsset',
      entityId: id,
      actorId,
      ipAddress,
      metadata: {
        operation: 'ASSET_DELETED',
        displayName: existing.displayName,
        ipAddress: existing.ipAddress,
        librenmsDeviceId: existing.librenmsDeviceId,
      },
    });

    await this.broadcastTopologySnapshot(existing.site.code);
    return { deleted: true, id };
  }

  private async checkStaleCollectors() {
    const onlineSites = await this.prisma.monitoringSite.findMany({
      where: { collectorOk: true },
    });
    const nowMs = Date.now();
    const bucket30m = Math.floor(nowMs / (30 * 60_000));

    for (const site of onlineSites) {
      if (!isCollectorHeartbeatStale(site.lastHeartbeat, nowMs, HEARTBEAT_TIMEOUT_SEC)) {
        continue;
      }

      await this.prisma.monitoringSite.update({
        where: { id: site.id },
        data: { collectorOk: false },
      });

      const payload: SiteHeartbeatEventDto = {
        siteId: site.id,
        siteCode: site.code,
        siteName: site.name,
        collectorOk: false,
        lastHeartbeat: site.lastHeartbeat ? site.lastHeartbeat.toISOString() : null,
      };
      this.realtime.emitToNetworkMap(SOCKET_EVENTS.SITE_HEARTBEAT, payload);

      const recipients = await this.findMonitoringRecipientUserIds();
      await this.notifications.dispatch({
        userIds: recipients,
        severity: NotificationSeverity.CRITICAL,
        category: NotificationCategory.NETWORK_MONITORING,
        title: `Site Collector Disconnected: ${site.name}`,
        body: `Tidak ada data telemetri jaringan dari collector site "${site.name}" (${site.code}) selama > 120 detik. Periksa koneksi internet site atau mini-server LibreNMS Bridge.`,
        entityType: 'MonitoringSite',
        entityId: site.id,
        actionUrl: `/monitoring?site=${encodeURIComponent(site.code)}`,
        dedupeKey: `net-collector-down:${site.id}:${bucket30m}`,
      });

      this.logger.warn(
        `Site collector "${site.code}" marked DISCONNECTED (lastHeartbeat=${site.lastHeartbeat?.toISOString() ?? 'never'}).`,
      );
    }
  }
}
