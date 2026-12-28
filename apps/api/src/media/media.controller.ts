import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { BulkDeleteMediaDto, ListMediaQueryDto, UploadMediaDto } from './dto/media.dto';
import { MediaService, UploadedFilePayload } from './media.service';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

function resolveApiBaseUrl(req: Request): string {
  const host = req.get('host') || '';
  const isLocalRequest =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('[::1]');
  const configured = process.env.PUBLIC_API_URL?.trim();
  const isPlaceholder = Boolean(configured && /\.example\.com(?:\/|$)/i.test(configured));

  if (configured && !(isLocalRequest && isPlaceholder)) {
    return configured.replace(/\/$/, '');
  }
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
    ?.split(',')[0]
    ?.trim();
  const proto = forwardedProto || req.protocol || 'http';
  return host ? `${proto}://${host}` : '';
}

@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  list(
    @Query() query: ListMediaQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.mediaService.list(query, actor, resolveApiBaseUrl(req));
  }

  @Post('upload')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_UPLOAD_BYTES,
        files: 1,
      },
    }),
  )
  upload(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body() dto: UploadMediaDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    const rawMutationHeader = req.headers['x-client-mutation-id'];
    const headerMutationId = Array.isArray(rawMutationHeader)
      ? rawMutationHeader[0]
      : rawMutationHeader;
    return this.mediaService.upload(
      file,
      dto,
      actor,
      ip,
      resolveApiBaseUrl(req),
      headerMutationId,
    );
  }

  @Get(':id/signed-url')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  getSignedUrl(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.mediaService.getFreshSignedAttachment(id, actor, resolveApiBaseUrl(req));
  }

  @Post('bulk-delete')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  bulkRemove(
    @Body() dto: BulkDeleteMediaDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mediaService.removeMany(dto.ids, actor, ip);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  remove(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.mediaService.remove(id, actor, ip);
  }

  /**
   * Public time-limited HMAC signed download endpoint for local storage driver.
   * No JWT header required so <img> thumbnails and PDF previews load smoothly across subdomains & PWA/APK.
   */
  @Get('download/:id')
  async downloadSigned(
    @Param('id') id: string,
    @Query('variant') variantRaw: string | undefined,
    @Query('exp') expRaw: string | undefined,
    @Query('sig') sig: string | undefined,
    @Res() res: Response,
  ) {
    const variant = variantRaw === 'thumb' ? 'thumb' : 'original';
    const exp = Number.parseInt(expRaw || '', 10);
    if (!Number.isFinite(exp) || !sig) {
      throw new BadRequestException('Parameter signed URL (exp & sig) wajib ada');
    }

    const payload = await this.mediaService.resolveSignedLocalDownload({
      id,
      variant,
      exp,
      sig,
    });

    const safeDispositionName = payload.filename.replace(/["\\\r\n]/g, '_');
    res.setHeader('Content-Type', payload.mimeType);
    res.setHeader('Content-Length', String(payload.buffer.length));
    res.setHeader('Content-Disposition', `inline; filename="${safeDispositionName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', `private, max-age=${payload.maxAgeSeconds}`);
    res.send(payload.buffer);
  }
}
