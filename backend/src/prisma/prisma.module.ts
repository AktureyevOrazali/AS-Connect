import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { ReportCacheService } from '../common/report-cache.service';

@Global()
@Module({
  providers: [PrismaService, ReportCacheService],
  exports: [PrismaService, ReportCacheService],
})
export class PrismaModule {}
