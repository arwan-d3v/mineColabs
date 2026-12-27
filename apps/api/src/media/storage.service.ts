import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { buildS3PresignedGetUrl, S3Config, signS3Request } from './s3-sigv4.util';

export type StorageDriver = 'local' | 's3';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: StorageDriver;
  private readonly localRootDir: string;
  private readonly signingSecret: string;
  private readonly signedUrlTtlSeconds: number;
  private readonly s3Config: S3Config | null;

  constructor(private readonly config: ConfigService) {
    const rawDriver = (this.config.get<string>('STORAGE_DRIVER') || 'local')
      .trim()
      .toLowerCase();
    this.driver = rawDriver === 's3' ? 's3' : 'local';

    const localDirEnv = this.config.get<string>('MEDIA_LOCAL_DIR')?.trim();
    this.localRootDir = path.resolve(
      localDirEnv || path.join(process.cwd(), 'uploads'),
    );

    this.signingSecret =
      this.config.get<string>('MEDIA_SIGNING_SECRET')?.trim() ||
      this.config.get<string>('JWT_ACCESS_SECRET')?.trim() ||
      'minecolabs-dev-media-secret';

    const rawTtl = Number.parseInt(
      this.config.get<string>('MEDIA_SIGNED_URL_TTL_SEC') || '900',
      10,
    );
    this.signedUrlTtlSeconds =
      Number.isFinite(rawTtl) && rawTtl >= 60 ? Math.min(rawTtl, 86400) : 900;

    if (this.driver === 's3') {
      const endpoint = this.config.get<string>('S3_ENDPOINT')?.trim();
      const bucket = this.config.get<string>('S3_BUCKET')?.trim();
      const accessKeyId = this.config.get<string>('S3_ACCESS_KEY_ID')?.trim();
      const secretAccessKey = this.config.get<string>('S3_SECRET_ACCESS_KEY')?.trim();
      const region = this.config.get<string>('S3_REGION')?.trim() || 'auto';
      const forcePathStyle =
        (this.config.get<string>('S3_FORCE_PATH_STYLE') || 'true').toLowerCase() !==
        'false';

      if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
        this.logger.warn(
          'STORAGE_DRIVER=s3 is missing S3_ENDPOINT/S3_BUCKET/S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY; falling back to local storage.',
        );
        this.driver = 'local';
        this.s3Config = null;
      } else {
        this.s3Config = {
          endpoint,
          region,
          bucket,
          accessKeyId,
          secretAccessKey,
          forcePathStyle,
        };
      }
    } else {
      this.s3Config = null;
    }
  }

  getDriver(): StorageDriver {
    return this.driver;
  }

  getSignedUrlTtlSeconds(): number {
    return this.signedUrlTtlSeconds;
  }

  private resolveSafeLocalPath(key: string): string {
    const normalized = key.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized || normalized.includes('..')) {
      throw new InternalServerErrorException('Invalid storage key');
    }
    const target = path.resolve(this.localRootDir, normalized);
    if (
      target !== this.localRootDir &&
      !target.startsWith(`${this.localRootDir}${path.sep}`)
    ) {
      throw new InternalServerErrorException('Storage path traversal blocked');
    }
    return target;
  }

  async putObject(key: string, buffer: Buffer, contentType: string): Promise<void> {
    if (this.driver === 's3' && this.s3Config) {
      const signed = signS3Request({
        config: this.s3Config,
        method: 'PUT',
        key,
        body: buffer,
        contentType,
      });
      const res = await fetch(signed.url, {
        method: 'PUT',
        headers: signed.headers,
        body: new Uint8Array(buffer),
      });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => '');
        this.logger.error(`S3 PUT failed (${res.status}): ${bodyText.slice(0, 200)}`);
        throw new InternalServerErrorException('Failed to store media object in S3 storage');
      }
      return;
    }

    const fullPath = this.resolveSafeLocalPath(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    const tmpPath = `${fullPath}.${randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, buffer, { mode: 0o640 });
    await fs.rename(tmpPath, fullPath);
  }

  async readLocalObject(key: string): Promise<Buffer> {
    const fullPath = this.resolveSafeLocalPath(key);
    try {
      return await fs.readFile(fullPath);
    } catch {
      throw new NotFoundException('Media file not found on storage volume');
    }
  }

  async deleteObject(key: string, driverOverride?: string): Promise<void> {
    const effectiveDriver = driverOverride === 's3' ? 's3' : driverOverride === 'local' ? 'local' : this.driver;

    if (effectiveDriver === 's3' && this.s3Config) {
      const signed = signS3Request({
        config: this.s3Config,
        method: 'DELETE',
        key,
      });
      const res = await fetch(signed.url, {
        method: 'DELETE',
        headers: signed.headers,
      });
      if (!res.ok && res.status !== 404) {
        this.logger.warn(`S3 DELETE returned HTTP ${res.status} for key=${key}`);
      }
      return;
    }

    const fullPath = this.resolveSafeLocalPath(key);
    await fs.unlink(fullPath).catch(() => undefined);
  }

  signLocalDownloadParams(params: {
    attachmentId: string;
    variant: 'original' | 'thumb';
    expiresAtEpochSec: number;
  }): string {
    const payload = `${params.attachmentId}:${params.variant}:${params.expiresAtEpochSec}`;
    return createHmac('sha256', this.signingSecret).update(payload).digest('hex');
  }

  verifyLocalDownloadParams(params: {
    attachmentId: string;
    variant: 'original' | 'thumb';
    expiresAtEpochSec: number;
    signatureHex: string;
  }): boolean {
    if (!Number.isFinite(params.expiresAtEpochSec)) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    if (params.expiresAtEpochSec < nowSec) return false;
    if (!/^[a-f0-9]{64}$/i.test(params.signatureHex)) return false;

    const expected = this.signLocalDownloadParams(params);
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(params.signatureHex, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  buildSignedUrl(params: {
    attachmentId: string;
    storageDriver: string;
    storageKey: string;
    variant: 'original' | 'thumb';
    downloadFilename?: string;
    apiBaseUrl?: string;
  }): { url: string; expiresAt: string } {
    const ttl = this.signedUrlTtlSeconds;
    const expSec = Math.floor(Date.now() / 1000) + ttl;
    const expiresAt = new Date(expSec * 1000).toISOString();

    if (params.storageDriver === 's3' && this.s3Config) {
      const disposition = params.downloadFilename
        ? `inline; filename="${params.downloadFilename.replace(/"/g, '')}"`
        : undefined;
      const url = buildS3PresignedGetUrl({
        config: this.s3Config,
        key: params.storageKey,
        expiresInSeconds: ttl,
        responseContentDisposition: disposition,
      });
      return { url, expiresAt };
    }

    const sig = this.signLocalDownloadParams({
      attachmentId: params.attachmentId,
      variant: params.variant,
      expiresAtEpochSec: expSec,
    });
    const base = params.apiBaseUrl?.replace(/\/$/, '') || '';
    const url = `${base}/api/media/download/${encodeURIComponent(params.attachmentId)}?variant=${params.variant}&exp=${expSec}&sig=${sig}`;
    return { url, expiresAt };
  }
}
