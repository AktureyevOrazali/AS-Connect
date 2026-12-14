import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { CatalogController } from './catalog.controller';
import { RedisCacheService } from '../common/redis-cache.service';

@Module({
  controllers: [CatalogController],
  providers: [CatalogService, RedisCacheService],
  exports: [CatalogService],
})
export class CatalogModule {}
