import { Module } from '@nestjs/common';
import { TicketsModule } from '../tickets/tickets.module';
import { WorkforceModule } from '../workforce/workforce.module';
import { IdempotencyInterceptor } from './idempotency.interceptor';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [TicketsModule, WorkforceModule],
  controllers: [SyncController],
  providers: [SyncService, IdempotencyInterceptor],
  exports: [SyncService, IdempotencyInterceptor],
})
export class SyncModule {}
