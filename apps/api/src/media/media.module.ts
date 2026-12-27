import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { RbacModule } from '../rbac/rbac.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { MediaController } from './media.controller';
import { MediaProcessorService } from './media-processor.service';
import { MediaService } from './media.service';
import { StorageService } from './storage.service';

@Module({
  imports: [AuditModule, RbacModule, RealtimeModule],
  controllers: [MediaController],
  providers: [StorageService, MediaProcessorService, MediaService],
  exports: [StorageService, MediaProcessorService, MediaService],
})
export class MediaModule {}
