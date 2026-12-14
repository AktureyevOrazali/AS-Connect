import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { HikcentralService } from './hikcentral.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
@Controller('hikcentral')
export class HikcentralController {
  constructor(private readonly hikcentralService: HikcentralService) {}

  @Get('config')
  config() {
    return this.hikcentralService.getConfig();
  }

  @Get('live-events')
  liveEvents() {
    return this.hikcentralService.liveEvents();
  }

  @Get('events')
  events(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.hikcentralService.fetchEvents(startDate, endDate);
  }

  @Get('events/db')
  eventsFromDb(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.hikcentralService.fetchEventsFromDb(startDate, endDate);
  }

  @Get('persons')
  persons() {
    return this.hikcentralService.fetchPersons();
  }

  @Get('persons/db')
  personsFromDb() {
    return this.hikcentralService.fetchPersonsFromDb();
  }

  @Get('timesheet')
  timesheet(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.hikcentralService.aggregateTimesheet(startDate, endDate);
  }

  @Post('sync-attendance')
  syncAttendance(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('mode') mode?: 'merge' | 'overwrite',
  ) {
    return this.hikcentralService.syncAttendance(
      startDate,
      endDate,
      mode || 'overwrite',
    );
  }

  @Post('sync-attendance-report')
  syncAttendanceReport(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('mode') mode?: 'merge' | 'overwrite',
  ) {
    return this.hikcentralService.syncAttendanceReport(
      startDate,
      endDate,
      mode || 'overwrite',
    );
  }

  @Post('sync-attendance-db')
  syncAttendanceFromDb(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('mode') mode?: 'merge' | 'overwrite',
  ) {
    return this.hikcentralService.syncAttendanceFromDb(
      startDate,
      endDate,
      mode || 'overwrite',
    );
  }
}
