import { Module } from '@nestjs/common';
import { HikcentralService } from './hikcentral.service';
import { HikcentralController } from './hikcentral.controller';
import { IntegrationsModule } from '../integrations/integrations.module';
import { HikcentralHttpClient } from './hikcentral-http.client';

@Module({
  imports: [IntegrationsModule],
  controllers: [HikcentralController],
  providers: [HikcentralService, HikcentralHttpClient],
  exports: [HikcentralService],
})
export class HikcentralModule {}
