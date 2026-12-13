import { Module } from '@nestjs/common';
import { WorkforceModule } from '../workforce/workforce.module';
import { KpiController } from './kpi.controller';
import { KpiService } from './kpi.service';

@Module({
  imports: [WorkforceModule],
  controllers: [KpiController],
  providers: [KpiService],
})
export class KpiModule {}
