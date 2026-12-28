import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  MediaCategory,
  MediaEntityType,
  Prisma,
  RoleCode,
  TicketStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import {
  MediaAttachmentDto,
  MediaCategory as SharedMediaCategory,
  MediaEntityType as SharedMediaEntityType,
  PERMISSIONS,
  RoleCode as SharedRoleCode,
  SOCKET_EVENTS,
} from '@minecolabs/shared';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { ListMediaQueryDto, UploadMediaDto } from './dto/media.dto';
import { MediaProcessorService } from './media-processor.service';
import { StorageService } from './storage.service';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const UPLOADER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
};

type AttachmentWithUploader = Prisma.MediaAttachmentGetPayload<{
  include: { uploadedBy: { select: typeof UPLOADER_SELECT } };
}>;

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly processor: MediaProcessorService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private hasPermission(actor: AuthenticatedUser, perm: string): boolean {
    if (actor.role === RoleCode.SUPER_ADMIN) return true;
    return (actor.permissions ?? []).includes(perm);
  }

  private assertEntityPermission(
    actor: AuthenticatedUser,
    entityType: MediaEntityType,
    mode: 'read' | 'write',
  ) {
    if (entityType === MediaEntityType.TICKET) {
      const perm = mode === 'read' ? PERMISSIONS.TICKET_READ : PERMISSIONS.TICKET_UPDATE;
      if (!this.hasPermission(actor, perm)) {
        throw new ForbiddenException(`Missing permission (${perm}) for ticket media`);
      }
      return;
    }
    if (entityType === MediaEntityType.ATTENDANCE) {
      const perm = PERMISSIONS.WORKFORCE_READ;
      if (!this.hasPermission(actor, perm)) {
        throw new ForbiddenException(`Missing permission (${perm}) for attendance media`);
      }
      return;
    }
    if (entityType === MediaEntityType.EQUIPMENT) {
      const perm = mode === 'read' ? PERMISSIONS.MASTER_READ : PERMISSIONS.MASTER_WRITE;
      if (!this.hasPermission(actor, perm)) {
        throw new ForbiddenException(`Missing permission (${perm}) for equipment media`);
      }
      return;
    }
    const fallbackPerm = mode === 'read' ? PERMISSIONS.TICKET_READ : PERMISSIONS.TICKET_UPDATE;
    if (!this.hasPermission(actor, fallbackPerm)) {
      throw new ForbiddenException(`Missing permission (${fallbackPerm}) for media`);
    }
  }

  toDto(record: AttachmentWithUploader, apiBaseUrl?: string): MediaAttachmentDto {
    const mainSigned = this.storage.buildSignedUrl({
      attachmentId: record.id,
      storageDriver: record.storageDriver,
      storageKey: record.storageKey,
      variant: 'original',
      downloadFilename: record.originalFilename,
      apiBaseUrl,
    });

    const thumbSigned = record.thumbStorageKey
      ? this.storage.buildSignedUrl({
          attachmentId: record.id,
          storageDriver: record.storageDriver,
          storageKey: record.thumbStorageKey,
          variant: 'thumb',
          apiBaseUrl,
        })
      : null;

    return {
      id: record.id,
      entityType: record.entityType as unknown as SharedMediaEntityType,
      entityId: record.entityId,
      ticketId: record.ticketId,
      category: record.category as unknown as SharedMediaCategory,
      originalFilename: record.originalFilename,
      mimeType: record.mimeType,
      originalMimeType: record.originalMimeType,
      sizeBytes: record.sizeBytes,
      width: record.width,
      height: record.height,
      storageDriver: record.storageDriver === 's3' ? 's3' : 'local',
      caption: record.caption,
      capturedAt: record.capturedAt ? record.capturedAt.toISOString() : null,
      gpsLat: record.gpsLat,
      gpsLng: record.gpsLng,
      gpsAccuracyM: record.gpsAccuracyM,
      clientMutationId: record.clientMutationId,
      url: mainSigned.url,
      thumbUrl: thumbSigned ? thumbSigned.url : null,
      urlExpiresAt: mainSigned.expiresAt,
      uploadedBy: record.uploadedBy
        ? {
            id: record.uploadedBy.id,
            email: record.uploadedBy.email,
            fullName: record.uploadedBy.fullName,
            role: record.uploadedBy.role as unknown as SharedRoleCode,
          }
        : null,
      createdAt: record.createdAt.toISOString(),
    };
  }

  async list(
    query: ListMediaQueryDto,
    actor: AuthenticatedUser,
    apiBaseUrl?: string,
  ): Promise<MediaAttachmentDto[]> {
    this.assertEntityPermission(actor, query.entityType, 'read');

    const rows = await this.prisma.mediaAttachment.findMany({
      where: {
        entityType: query.entityType,
        entityId: query.entityId,
        ...(query.category ? { category: query.category } : {}),
      },
      include: { uploadedBy: { select: UPLOADER_SELECT } },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((row) => this.toDto(row, apiBaseUrl));
  }

  async upload(
    file: UploadedFilePayload | undefined,
    dto: UploadMediaDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
    apiBaseUrl?: string,
    headerMutationId?: string,
  ): Promise<MediaAttachmentDto> {
    this.assertEntityPermission(actor, dto.entityType, 'write');

    if (!file || !file.buffer) {
      throw new BadRequestException('File lampiran wajib disertakan.');
    }

    const effectiveMutationId =
      (dto.clientMutationId || headerMutationId)?.trim() || null;

    // Idempotency replay for offline outbox uploads
    if (effectiveMutationId) {
      const existing = await this.prisma.mediaAttachment.findUnique({
        where: { clientMutationId: effectiveMutationId },
        include: { uploadedBy: { select: UPLOADER_SELECT } },
      });
      if (existing) {
        if (existing.uploadedById !== actor.id) {
          throw new ConflictException('Mutation ID already belongs to another user');
        }
        return this.toDto(existing, apiBaseUrl);
      }
    }

    let ticketId: string | null = null;
    if (dto.entityType === MediaEntityType.TICKET) {
      const ticket = await this.prisma.ticket.findUnique({
        where: { id: dto.entityId },
        select: { id: true, code: true, status: true },
      });
      if (!ticket) {
        throw new NotFoundException('Work order tidak ditemukan');
      }
      if (
        ticket.status === TicketStatus.CLOSED ||
        ticket.status === TicketStatus.CANCELLED
      ) {
        throw new BadRequestException(
          `Tidak dapat menambah lampiran pada Work Order berstatus ${ticket.status}`,
        );
      }
      ticketId = ticket.id;
    } else if (dto.entityType === MediaEntityType.EQUIPMENT) {
      const eq = await this.prisma.equipment.findUnique({
        where: { id: dto.entityId },
        select: { id: true },
      });
      if (!eq) throw new NotFoundException('Equipment tidak ditemukan');
    } else if (dto.entityType === MediaEntityType.PRESTART) {
      const prestart = await this.prisma.prestartInspection.findUnique({
        where: { id: dto.entityId },
        select: { id: true },
      });
      if (!prestart) throw new NotFoundException('Catatan inspeksi P2H tidak ditemukan');
    }

    const processed = await this.processor.process({
      buffer: file.buffer,
      originalFilename: file.originalname || 'attachment',
    });

    const category =
      dto.category ??
      (processed.mimeType === 'application/pdf'
        ? MediaCategory.DOCUMENT
        : MediaCategory.PROGRESS);

    const now = new Date();
    const ym = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const uid = randomBytes(12).toString('hex');
    const entitySlug = dto.entityType.toLowerCase();
    const storedFilename = `${uid}.${processed.storedExtension}`;
    const storageKey = `${entitySlug}/${ym}/${dto.entityId}/${storedFilename}`;
    const thumbStorageKey = processed.thumb
      ? `${entitySlug}/${ym}/${dto.entityId}/${uid}_thumb.${processed.thumb.extension}`
      : null;

    const driver = this.storage.getDriver();

    await this.storage.putObject(storageKey, processed.buffer, processed.mimeType);
    if (processed.thumb && thumbStorageKey) {
      try {
        await this.storage.putObject(
          thumbStorageKey,
          processed.thumb.buffer,
          processed.thumb.mimeType,
        );
      } catch (err) {
        await this.storage.deleteObject(storageKey, driver);
        throw err;
      }
    }

    let created: AttachmentWithUploader;
    try {
      created = await this.prisma.mediaAttachment.create({
        data: {
          entityType: dto.entityType,
          entityId: dto.entityId,
          ticketId,
          category,
          originalFilename: processed.originalFilename,
          storedFilename,
          mimeType: processed.mimeType,
          originalMimeType: processed.originalMimeType,
          sizeBytes: processed.sizeBytes,
          width: processed.width,
          height: processed.height,
          storageDriver: driver,
          storageKey,
          thumbStorageKey,
          thumbMimeType: processed.thumb?.mimeType ?? null,
          thumbSizeBytes: processed.thumb?.sizeBytes ?? null,
          sha256: processed.sha256,
          caption: dto.caption?.trim() || null,
          capturedAt: dto.capturedAt ? new Date(dto.capturedAt) : now,
          gpsLat: dto.gpsLat ?? null,
          gpsLng: dto.gpsLng ?? null,
          gpsAccuracyM: dto.gpsAccuracyM ?? null,
          clientMutationId: effectiveMutationId,
          uploadedById: actor.id,
        },
        include: { uploadedBy: { select: UPLOADER_SELECT } },
      });
    } catch (err) {
      await this.storage.deleteObject(storageKey, driver);
      if (thumbStorageKey) {
        await this.storage.deleteObject(thumbStorageKey, driver);
      }
      // Handle race on duplicate clientMutationId
      if (
        effectiveMutationId &&
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const raced = await this.prisma.mediaAttachment.findUnique({
          where: { clientMutationId: effectiveMutationId },
          include: { uploadedBy: { select: UPLOADER_SELECT } },
        });
        if (raced && raced.uploadedById === actor.id) {
          return this.toDto(raced, apiBaseUrl);
        }
      }
      throw err;
    }

    await this.audit.record({
      action: AuditAction.MEDIA_UPLOADED,
      entityType: dto.entityType,
      entityId: dto.entityId,
      actorId: actor.id,
      metadata: {
        attachmentId: created.id,
        category: created.category,
        mimeType: created.mimeType,
        originalMimeType: created.originalMimeType,
        sizeBytes: created.sizeBytes,
        storageDriver: created.storageDriver,
        hasGps: created.gpsLat !== null && created.gpsLng !== null,
      },
      ipAddress,
    });

    if (ticketId) {
      this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, {
        id: ticketId,
        ticketId,
      });
    }

    return this.toDto(created, apiBaseUrl);
  }

  async getFreshSignedAttachment(
    id: string,
    actor: AuthenticatedUser,
    apiBaseUrl?: string,
  ): Promise<MediaAttachmentDto> {
    const record = await this.prisma.mediaAttachment.findUnique({
      where: { id },
      include: { uploadedBy: { select: UPLOADER_SELECT } },
    });
    if (!record) throw new NotFoundException('Lampiran tidak ditemukan');
    this.assertEntityPermission(actor, record.entityType, 'read');
    return this.toDto(record, apiBaseUrl);
  }

  private assertCanDeleteMedia(actor: AuthenticatedUser) {
    if (actor.role === RoleCode.SUPER_ADMIN) return;
    const hasExplicitPerm = (actor.permissions ?? []).includes(PERMISSIONS.MEDIA_DELETE);
    if (!hasExplicitPerm) {
      throw new ForbiddenException(
        'Penghapusan lampiran foto/dokumen memerlukan izin media:delete (default Foreman ke atas atau override khusus dari Super Admin).',
      );
    }
  }

  async remove(
    id: string,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<{ deleted: true; id: string }> {
    this.assertCanDeleteMedia(actor);

    const record = await this.prisma.mediaAttachment.findUnique({
      where: { id },
      include: { ticket: { select: { id: true, status: true } } },
    });
    if (!record) throw new NotFoundException('Lampiran tidak ditemukan');

    this.assertEntityPermission(actor, record.entityType, 'write');

    if (
      record.ticket &&
      (record.ticket.status === TicketStatus.CLOSED ||
        record.ticket.status === TicketStatus.CANCELLED)
    ) {
      throw new BadRequestException(
        `Tidak dapat menghapus lampiran pada Work Order berstatus ${record.ticket.status}`,
      );
    }

    await this.prisma.mediaAttachment.delete({ where: { id } });

    await this.storage.deleteObject(record.storageKey, record.storageDriver);
    if (record.thumbStorageKey) {
      await this.storage.deleteObject(record.thumbStorageKey, record.storageDriver);
    }

    await this.audit.record({
      action: AuditAction.MEDIA_DELETED,
      entityType: record.entityType,
      entityId: record.entityId,
      actorId: actor.id,
      metadata: {
        attachmentId: record.id,
        originalFilename: record.originalFilename,
        category: record.category,
      },
      ipAddress,
    });

    if (record.ticketId) {
      this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, {
        id: record.ticketId,
        ticketId: record.ticketId,
      });
    }

    return { deleted: true, id };
  }

  async removeMany(
    ids: string[],
    actor: AuthenticatedUser,
    ipAddress?: string,
  ): Promise<{ deletedIds: string[]; failed: Array<{ id: string; reason: string }> }> {
    this.assertCanDeleteMedia(actor);

    const uniqueIds = Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
    if (uniqueIds.length === 0) {
      throw new BadRequestException('Daftar ID lampiran yang akan dihapus tidak boleh kosong.');
    }

    const records = await this.prisma.mediaAttachment.findMany({
      where: { id: { in: uniqueIds } },
      include: { ticket: { select: { id: true, status: true } } },
    });
    const recordById = new Map(records.map((r) => [r.id, r]));

    const deletedIds: string[] = [];
    const failed: Array<{ id: string; reason: string }> = [];
    const affectedTicketIds = new Set<string>();

    for (const id of uniqueIds) {
      const record = recordById.get(id);
      if (!record) {
        failed.push({ id, reason: 'Lampiran tidak ditemukan' });
        continue;
      }

      try {
        this.assertEntityPermission(actor, record.entityType, 'write');
        if (
          record.ticket &&
          (record.ticket.status === TicketStatus.CLOSED ||
            record.ticket.status === TicketStatus.CANCELLED)
        ) {
          throw new BadRequestException(
            `Work Order berstatus ${record.ticket.status} terkunci`,
          );
        }

        await this.prisma.mediaAttachment.delete({ where: { id: record.id } });
        await this.storage.deleteObject(record.storageKey, record.storageDriver);
        if (record.thumbStorageKey) {
          await this.storage.deleteObject(record.thumbStorageKey, record.storageDriver);
        }

        await this.audit.record({
          action: AuditAction.MEDIA_DELETED,
          entityType: record.entityType,
          entityId: record.entityId,
          actorId: actor.id,
          metadata: {
            attachmentId: record.id,
            originalFilename: record.originalFilename,
            category: record.category,
            bulkDelete: true,
          },
          ipAddress,
        });

        deletedIds.push(record.id);
        if (record.ticketId) affectedTicketIds.add(record.ticketId);
      } catch (err) {
        failed.push({
          id,
          reason: err instanceof Error ? err.message : 'Gagal menghapus lampiran',
        });
      }
    }

    for (const ticketId of affectedTicketIds) {
      this.realtime.emitToOperations(SOCKET_EVENTS.TICKET_UPDATED, {
        id: ticketId,
        ticketId,
      });
    }

    return { deletedIds, failed };
  }

  async resolveSignedLocalDownload(params: {
    id: string;
    variant: 'original' | 'thumb';
    exp: number;
    sig: string;
  }): Promise<{
    buffer: Buffer;
    mimeType: string;
    filename: string;
    maxAgeSeconds: number;
  }> {
    const valid = this.storage.verifyLocalDownloadParams({
      attachmentId: params.id,
      variant: params.variant,
      expiresAtEpochSec: params.exp,
      signatureHex: params.sig,
    });
    if (!valid) {
      throw new ForbiddenException('Signed media URL tidak valid atau sudah kedaluwarsa');
    }

    const record = await this.prisma.mediaAttachment.findUnique({
      where: { id: params.id },
    });
    if (!record) {
      throw new NotFoundException('Lampiran tidak ditemukan');
    }
    if (record.storageDriver !== 'local') {
      throw new BadRequestException('Lampiran ini disimpan di S3 storage');
    }

    const useThumb = params.variant === 'thumb' && Boolean(record.thumbStorageKey);
    const key = useThumb ? record.thumbStorageKey! : record.storageKey;
    const mimeType = useThumb
      ? record.thumbMimeType || 'image/webp'
      : record.mimeType;

    const buffer = await this.storage.readLocalObject(key);
    const remainingSec = Math.max(0, params.exp - Math.floor(Date.now() / 1000));

    return {
      buffer,
      mimeType,
      filename: record.originalFilename,
      maxAgeSeconds: Math.min(remainingSec, 300),
    };
  }
}
