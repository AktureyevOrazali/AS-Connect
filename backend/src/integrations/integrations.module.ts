import { Module } from '@nestjs/common';
import { IntegrationsService } from './integrations.service';
import { IntegrationsController } from './integrations.controller';
import { CsvWatcherService } from './csv-watcher.service';
import { TimesheetModule } from '../timesheet/timesheet.module';
import { BumblebeeLoginClient } from './bumblebee-login.client';
import { CsvJobsService } from './csv-jobs.service';

@Module({
  imports: [TimesheetModule],
  controllers: [IntegrationsController],
  providers: [
    IntegrationsService,
    CsvWatcherService,
    BumblebeeLoginClient,
    CsvJobsService,
  ],
  exports: [IntegrationsService, CsvWatcherService],
})
export class IntegrationsModule {}
