import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { TimesheetModule } from '../timesheet/timesheet.module';
import { OperationsService } from './operations.service';
import { OperationsController } from './operations.controller';
import { PlanningService } from './planning.service';
import { PlanningController } from './planning.controller';
import { GlobalTasksModule } from '../global-tasks/global-tasks.module';
import { WorkOverviewService } from './work-overview.service';
@Module({
  imports: [DocumentsModule, TimesheetModule, GlobalTasksModule],
  controllers: [OperationsController, PlanningController],
  providers: [OperationsService, PlanningService, WorkOverviewService],
})
export class OperationsModule {}
