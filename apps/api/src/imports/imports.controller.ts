import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { BatchImportTarget } from '@minecolabs/shared';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ExecuteBatchImportDto } from './dto/imports.dto';
import { ImportsService } from './imports.service';

@Controller('imports')
@UseGuards(JwtAuthGuard)
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Get('template/:target')
  downloadTemplate(@Param('target') rawTarget: string, @Res() res: Response) {
    const target = rawTarget.toUpperCase() as BatchImportTarget;
    if (!(Object.values(BatchImportTarget) as string[]).includes(target)) {
      throw new BadRequestException(`Invalid batch import target: ${rawTarget}`);
    }
    const tpl = this.importsService.buildTemplateCsv(target);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${tpl.filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(tpl.content);
  }

  @Post('execute')
  execute(
    @Body() dto: ExecuteBatchImportDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = (req.headers['cf-connecting-ip'] as string) || req.ip;
    return this.importsService.execute(dto, actor, ip);
  }
}
