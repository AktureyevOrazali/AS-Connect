import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TimesheetService } from './timesheet.service';
import { TimesheetImportService } from './timesheet-import.service';
import { CreateTimesheetSettingsDto } from './dto/create-timesheet-settings.dto';
import { UpdateTimesheetSettingsDto } from './dto/update-timesheet-settings.dto';
import { BulkTimesheetRecordsDto } from './dto/bulk-timesheet-records.dto';
import { UpdateTimesheetRecordDto } from './dto/update-timesheet-record.dto';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/request-user.interface';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'HR')
@Controller('timesheet')
export class TimesheetController {
  constructor(
    private readonly timesheetService: TimesheetService,
    private readonly timesheetImportService: TimesheetImportService,
  ) {}

  @Get('settings')
  findAllSettings(
    @Query('year') year?: string,
    @Query('month') month?: string,
    @Query('departmentId') departmentId?: string,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.findAllSettings(
      { year, month, departmentId },
      user,
    );
  }

  @Get('holidays')
  getHolidays(@Query('year', ParseIntPipe) year: number) {
    return this.timesheetService.getHolidays(year);
  }

  @Post('settings')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  createSettings(@Body() dto: CreateTimesheetSettingsDto) {
    return this.timesheetService.createSettings(dto);
  }

  @Patch('settings/:id')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  updateSettings(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTimesheetSettingsDto,
  ) {
    return this.timesheetService.updateSettings(id, dto);
  }

  @Delete('settings/:id')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  removeSettings(@Param('id', ParseUUIDPipe) id: string) {
    return this.timesheetService.removeSettings(id);
  }

  @Get('records')
  findRecords(
    @Query('personId') personId?: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @CurrentUser() user?: RequestUser,
    @Query('compact') compact?: string,
  ) {
    return this.timesheetService.findRecords(
      { personId, start, end, compact: compact === 'true' },
      user,
    );
  }

  @Get('data-status')
  @Roles(
    'ADMIN',
    'DIRECTOR',
    'DEPUTY',
    'BRANCH_DIRECTOR',
    'MANAGER',
    'HR',
    'ACCOUNTING',
  )
  dataStatus(@CurrentUser() user: RequestUser) {
    return this.timesheetService.getDataStatus(user);
  }

  @Get('access-events')
  @Roles('DIRECTOR', 'DEPUTY', 'BRANCH_DIRECTOR', 'MANAGER', 'HR')
  accessEvents(@CurrentUser() user: RequestUser) {
    return this.timesheetService.getStoredAccessEvents(user);
  }

  @Get('summary')
  getSummary(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
    @Query('organizationId') organizationId?: string,
    @Query('departmentId') departmentId?: string,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.getSummary(
      {
        year,
        month,
        organizationId,
        departmentId,
      },
      user,
    );
  }

  @Get('breaks-report')
  getBreaksReport(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
    @Query('organizationId') organizationId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('personId') personId?: string,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.getBreaksReport(
      {
        year,
        month,
        organizationId,
        departmentId,
        personId,
      },
      user,
    );
  }

  @Get('attendance-report')
  @Roles(
    'ADMIN',
    'DIRECTOR',
    'DEPUTY',
    'BRANCH_DIRECTOR',
    'MANAGER',
    'HR',
    'ACCOUNTING',
  )
  getAttendanceReport(
    @Query('year', ParseIntPipe) year: number,
    @Query('month', ParseIntPipe) month: number,
    @Query('organizationId') organizationId?: string,
    @Query('departmentId') departmentId?: string,
    @Query('personId') personId?: string,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.getAttendanceReport(
      {
        year,
        month,
        organizationId,
        departmentId,
        personId,
      },
      user,
    );
  }

  @Post('records/bulk')
  createBulkRecords(
    @Body() dto: BulkTimesheetRecordsDto,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.createBulkRecords(dto, user);
  }

  @Patch('records/:id')
  updateRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTimesheetRecordDto,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.updateRecord(id, dto, user);
  }

  @Delete('records/:id')
  removeRecord(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user?: RequestUser,
  ) {
    return this.timesheetService.removeRecord(id, user);
  }

  @Post('import-csv')
  @Roles('ADMIN', 'DIRECTOR', 'DEPUTY', 'HR')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }),
  )
  async importCsv(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('Файл не загружен');
    }
    const csv = file.buffer.toString('utf-8');
    return this.timesheetImportService.importFromCsv(csv);
  }
}
