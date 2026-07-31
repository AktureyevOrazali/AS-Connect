import { Module } from '@nestjs/common';
import { GlobalTasksService } from './global-tasks.service';
import { GlobalTasksController } from './global-tasks.controller';

@Module({
  controllers: [GlobalTasksController],
  providers: [GlobalTasksService],
  exports: [GlobalTasksService],
})
export class GlobalTasksModule {}
