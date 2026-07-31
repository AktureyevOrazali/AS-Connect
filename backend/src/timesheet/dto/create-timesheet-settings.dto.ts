import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateTimesheetSettingsDto {
  @IsInt()
  year: number;

  @IsInt()
  month: number;

  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsInt()
  workDays?: number;

  @IsOptional()
  @IsString()
  weekStart?: string;

  @IsOptional()
  @IsObject()
  schedule?: Record<string, unknown>;

  @IsOptional()
  transfers?: unknown[];

  @IsOptional()
  holidays?: unknown[];
}
