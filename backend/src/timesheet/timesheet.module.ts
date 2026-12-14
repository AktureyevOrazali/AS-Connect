import { Module } from '@nestjs/common';
import { TimesheetService } from './timesheet.service';
import { TimesheetImportService } from './timesheet-import.service';
import { TimesheetController } from './timesheet.controller';

@Module({
  controllers: [TimesheetController],
  providers: [TimesheetService, TimesheetImportService],
  exports: [TimesheetService, TimesheetImportService],
})
export class TimesheetModule {}
