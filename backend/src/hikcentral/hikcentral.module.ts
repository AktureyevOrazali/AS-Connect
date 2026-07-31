import { Module } from '@nestjs/common';
import { HikcentralService } from './hikcentral.service';
import { HikcentralController } from './hikcentral.controller';

@Module({
  controllers: [HikcentralController],
  providers: [HikcentralService],
  exports: [HikcentralService],
})
export class HikcentralModule {}
