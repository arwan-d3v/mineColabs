import {
  BadRequestException,
  Injectable,
  Logger,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import {
  detectMediaMagicBytes,
  sanitizeMediaFilename,
} from '@minecolabs/shared';

export interface ProcessedMediaOutput {
  originalFilename: string;
  storedExtension: string;
  mimeType: string;
  originalMimeType: string;
  buffer: Buffer;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  sha256: string;
  thumb: {
    buffer: Buffer;
    mimeType: string;
    extension: string;
    sizeBytes: number;
  } | null;
}

interface SharpLikeInstance {
  rotate: () => SharpLikeInstance;
  resize: (opts: {
    width?: number;
    height?: number;
    fit?: string;
    withoutEnlargement?: boolean;
  }) => SharpLikeInstance;
  webp: (opts: { quality: number }) => SharpLikeInstance;
  toBuffer: (opts: { resolveWithObject: true }) => Promise<{
    data: Buffer;
    info: { width?: number; height?: number; size?: number };
  }>;
}

type SharpFactory = (input: Buffer) => SharpLikeInstance;
type HeicConvertFn = (opts: {
  buffer: Buffer;
  format: 'JPEG' | 'PNG';
  quality: number;
}) => Promise<Buffer | Uint8Array>;

@Injectable()
export class MediaProcessorService {
  private readonly logger = new Logger(MediaProcessorService.name);
  private readonly maxBytes: number;
  private sharpLoader: SharpFactory | null | undefined;
  private heicLoader: HeicConvertFn | null | undefined;

  constructor(private readonly config: ConfigService) {
    const rawMax = Number.parseInt(
      this.config.get<string>('MEDIA_MAX_BYTES') || String(15 * 1024 * 1024),
      10,
    );
    this.maxBytes =
      Number.isFinite(rawMax) && rawMax >= 1024 * 1024
        ? Math.min(rawMax, 50 * 1024 * 1024)
        : 15 * 1024 * 1024;
  }

  getMaxBytes(): number {
    return this.maxBytes;
  }

  private loadSharp(): SharpFactory | null {
    if (this.sharpLoader !== undefined) return this.sharpLoader;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('sharp');
      this.sharpLoader = (mod?.default ?? mod) as SharpFactory;
    } catch {
      this.logger.warn(
        'Optional module "sharp" is not installed; image resize & thumbnail generation will fall back to raw validated image storage.',
      );
      this.sharpLoader = null;
    }
    return this.sharpLoader;
  }

  private loadHeicConvert(): HeicConvertFn | null {
    if (this.heicLoader !== undefined) return this.heicLoader;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('heic-convert');
      this.heicLoader = (mod?.default ?? mod) as HeicConvertFn;
    } catch {
      this.logger.warn(
        'Optional module "heic-convert" is not installed; server-side HEIC/HEIF conversion is unavailable.',
      );
      this.heicLoader = null;
    }
    return this.heicLoader;
  }

  async process(params: {
    buffer: Buffer;
    originalFilename: string;
  }): Promise<ProcessedMediaOutput> {
    const { buffer } = params;
    if (!buffer || buffer.length === 0) {
      throw new BadRequestException('File kosong tidak dapat diunggah.');
    }
    if (buffer.length > this.maxBytes) {
      const maxMb = Math.round((this.maxBytes / (1024 * 1024)) * 10) / 10;
      throw new PayloadTooLargeException(
        `Ukuran file melebihi batas maksimum ${maxMb} MB.`,
      );
    }

    const detected = detectMediaMagicBytes(buffer);
    if (!detected) {
      throw new BadRequestException(
        'Format file tidak didukung atau signature file (magic bytes) tidak valid. Gunakan JPG, PNG, WebP, HEIC/HEIF, atau PDF.',
      );
    }

    const safeOriginalName = sanitizeMediaFilename(
      params.originalFilename,
      detected.extension,
    );

    // Document (PDF) — store validated original directly
    if (detected.kind === 'DOCUMENT') {
      const sha256 = createHash('sha256').update(buffer).digest('hex');
      return {
        originalFilename: safeOriginalName,
        storedExtension: 'pdf',
        mimeType: 'application/pdf',
        originalMimeType: detected.mimeType,
        buffer,
        sizeBytes: buffer.length,
        width: null,
        height: null,
        sha256,
        thumb: null,
      };
    }

    // Image pipeline: decode HEIC/HEIF -> JPEG if needed, then convert/optimize + thumbnail via sharp
    let workingBuffer = buffer;
    let outputMime: string = detected.mimeType;
    let outputExt: string = detected.extension;

    if (detected.needsConversion) {
      const heicConvert = this.loadHeicConvert();
      if (!heicConvert) {
        throw new UnprocessableEntityException(
          'Konversi server HEIC/HEIF belum aktif pada host ini. Mohon kirim JPG/PNG/WebP atau pastikan paket heic-convert terpasang.',
        );
      }
      try {
        const decoded = await heicConvert({
          buffer,
          format: 'JPEG',
          quality: 0.9,
        });
        workingBuffer = Buffer.isBuffer(decoded) ? decoded : Buffer.from(decoded);
        outputMime = 'image/jpeg';
        outputExt = 'jpg';
      } catch (err) {
        this.logger.error(
          'HEIC conversion failed',
          err instanceof Error ? err.stack : String(err),
        );
        throw new UnprocessableEntityException(
          'Gagal mengonversi gambar HEIC/HEIF. File mungkin rusak.',
        );
      }
    }

    const sharp = this.loadSharp();
    let width: number | null = null;
    let height: number | null = null;
    let thumb: ProcessedMediaOutput['thumb'] = null;

    if (sharp) {
      try {
        const optimized = await sharp(workingBuffer)
          .rotate()
          .resize({
            width: 2048,
            height: 2048,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 82 })
          .toBuffer({ resolveWithObject: true });

        workingBuffer = optimized.data;
        outputMime = 'image/webp';
        outputExt = 'webp';
        width = optimized.info.width ?? null;
        height = optimized.info.height ?? null;

        const thumbOut = await sharp(workingBuffer)
          .resize({
            width: 480,
            height: 480,
            fit: 'inside',
            withoutEnlargement: true,
          })
          .webp({ quality: 72 })
          .toBuffer({ resolveWithObject: true });

        thumb = {
          buffer: thumbOut.data,
          mimeType: 'image/webp',
          extension: 'webp',
          sizeBytes: thumbOut.data.length,
        };
      } catch (err) {
        this.logger.warn(
          `Sharp image optimization failed, storing validated buffer directly: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    const sha256 = createHash('sha256').update(workingBuffer).digest('hex');

    return {
      originalFilename: safeOriginalName,
      storedExtension: outputExt,
      mimeType: outputMime,
      originalMimeType: detected.mimeType,
      buffer: workingBuffer,
      sizeBytes: workingBuffer.length,
      width,
      height,
      sha256,
      thumb,
    };
  }
}
