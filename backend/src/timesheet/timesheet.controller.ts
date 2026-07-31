import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TimesheetService } from './timesheet.service';
import { CreateTimesheetSettingsDto } from './dto/create-timesheet-settings.dto';
import { UpdateTimesheetSettingsDto } from './dto/update-timesheet-settings.dto';
import { BulkTimesheetRecordsDto } from './dto/bulk-timesheet-records.dto';
import { UpdateTimesheetRecordDto } from './dto/update-timesheet-record.dto';

@UseGuards(JwtAuthGuard)
@Controller('timesheet')
export class TimesheetController {
  constructor(private readonly timesheetService: TimesheetService) {}

  @Get('settings')
  findAllSettings(
    @Query('year') year?: string,
    @Query('month') month?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.timesheetService.findAllSettings({ year, month, branchId });
  }

  @Post('settings')
  createSettings(@Body() dto: CreateTimesheetSettingsDto) {
    return this.timesheetService.createSettings(dto);
  }

  @Patch('settings/:id')
  updateSettings(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTimesheetSettingsDto,
  ) {
    return this.timesheetService.updateSettings(id, dto);
  }

  @Delete('settings/:id')
  removeSettings(@Param('id', ParseUUIDPipe) id: string) {
    return this.timesheetService.removeSettings(id);
  }

  @Get('records')
  findRecords(
    @Query('personId') personId?: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
  ) {
    return this.timesheetService.findRecords({ personId, start, end });
  }

  @Post('records/bulk')
  createBulkRecords(@Body() dto: BulkTimesheetRecordsDto) {
    return this.timesheetService.createBulkRecords(dto);
  }

  @Patch('records/:id')
  updateRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTimesheetRecordDto,
  ) {
    return this.timesheetService.updateRecord(id, dto);
  }

  @Delete('records/:id')
  removeRecord(@Param('id', ParseUUIDPipe) id: string) {
    return this.timesheetService.removeRecord(id);
  }
}
