import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TimesheetRecord, TimesheetSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTimesheetSettingsDto } from './dto/create-timesheet-settings.dto';
import { UpdateTimesheetSettingsDto } from './dto/update-timesheet-settings.dto';
import { CreateTimesheetRecordDto } from './dto/create-timesheet-record.dto';
import { UpdateTimesheetRecordDto } from './dto/update-timesheet-record.dto';

@Injectable()
export class TimesheetService {
  constructor(private readonly prisma: PrismaService) {}

  findAllSettings(filters: {
    year?: string;
    month?: string;
    branchId?: string;
  }): Promise<TimesheetSettings[]> {
    const where: Prisma.TimesheetSettingsWhereInput = {};
    if (filters.year) {
      where.year = Number(filters.year);
    }
    if (filters.month) {
      where.month = Number(filters.month);
    }
    if (filters.branchId) {
      where.branchId = filters.branchId;
    }
    return this.prisma.timesheetSettings.findMany({
      where,
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });
  }

  async findOneSettings(id: string): Promise<TimesheetSettings> {
    const settings = await this.prisma.timesheetSettings.findUnique({
      where: { id },
    });
    if (!settings) {
      throw new NotFoundException(`Timesheet settings with id ${id} not found`);
    }
    return settings;
  }

  createSettings(
    dto: CreateTimesheetSettingsDto,
  ): Promise<TimesheetSettings> {
    return this.prisma.timesheetSettings.create({
      data: {
        ...dto,
        schedule: (dto.schedule ?? {}) as Prisma.InputJsonValue,
        transfers: (dto.transfers ?? []) as Prisma.InputJsonValue,
        holidays: (dto.holidays ?? []) as Prisma.InputJsonValue,
      } as Prisma.TimesheetSettingsCreateInput,
    });
  }

  async updateSettings(
    id: string,
    dto: UpdateTimesheetSettingsDto,
  ): Promise<TimesheetSettings> {
    await this.findOneSettings(id);
    const data: Prisma.TimesheetSettingsUpdateInput = { ...dto } as any;
    if (dto.schedule) {
      data.schedule = dto.schedule as Prisma.InputJsonValue;
    }
    if (dto.transfers) {
      data.transfers = dto.transfers as Prisma.InputJsonValue;
    }
    if (dto.holidays) {
      data.holidays = dto.holidays as Prisma.InputJsonValue;
    }
    return this.prisma.timesheetSettings.update({
      where: { id },
      data,
    });
  }

  async removeSettings(id: string): Promise<TimesheetSettings> {
    await this.findOneSettings(id);
    return this.prisma.timesheetSettings.delete({ where: { id } });
  }

  findRecords(filters: {
    personId?: string;
    start?: string;
    end?: string;
  }): Promise<TimesheetRecord[]> {
    const where: Prisma.TimesheetRecordWhereInput = {};
    if (filters.personId) {
      where.personId = filters.personId;
    }
    if (filters.start || filters.end) {
      where.date = {};
      if (filters.start) {
        (where.date as Prisma.DateTimeFilter).gte = new Date(filters.start);
      }
      if (filters.end) {
        (where.date as Prisma.DateTimeFilter).lte = new Date(filters.end);
      }
    }
    return this.prisma.timesheetRecord.findMany({
      where,
      orderBy: { date: 'asc' },
    });
  }

  async createBulkRecords(dto: {
    records: CreateTimesheetRecordDto[];
  }): Promise<{ count: number }> {
    const data = dto.records.map((record) => ({
      ...record,
      date: new Date(record.date),
    })) as Prisma.TimesheetRecordCreateManyInput[];
    const result = await this.prisma.timesheetRecord.createMany({ data });
    return { count: result.count };
  }

  async findOneRecord(id: string): Promise<TimesheetRecord> {
    const record = await this.prisma.timesheetRecord.findUnique({
      where: { id },
    });
    if (!record) {
      throw new NotFoundException(`Timesheet record with id ${id} not found`);
    }
    return record;
  }

  async updateRecord(
    id: string,
    dto: UpdateTimesheetRecordDto,
  ): Promise<TimesheetRecord> {
    await this.findOneRecord(id);
    const data: Prisma.TimesheetRecordUpdateInput = { ...dto };
    if (dto.date) {
      data.date = new Date(dto.date);
    }
    return this.prisma.timesheetRecord.update({ where: { id }, data });
  }

  async removeRecord(id: string): Promise<TimesheetRecord> {
    await this.findOneRecord(id);
    return this.prisma.timesheetRecord.delete({ where: { id } });
  }
}
