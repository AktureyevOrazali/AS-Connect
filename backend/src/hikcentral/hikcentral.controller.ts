import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { HikcentralService } from './hikcentral.service';

@UseGuards(JwtAuthGuard)
@Controller('hikcentral')
export class HikcentralController {
  constructor(private readonly hikcentralService: HikcentralService) {}

  @Get('events')
  events(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.hikcentralService.fetchEvents(startDate, endDate);
  }

  @Get('persons')
  persons() {
    return this.hikcentralService.fetchPersons();
  }

  @Get('timesheet')
  timesheet(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.hikcentralService.aggregateTimesheet(startDate, endDate);
  }
}
