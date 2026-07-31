import { IsDateString, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';

export enum VacationStatus {
  PLANNED = 'Запланирован',
  ACTIVE = 'В отпуске',
  COMPLETED = 'Завершен',
  CANCELLED = 'Отозван',
}

export class CreateVacationDto {
  @IsUUID()
  personId: string;

  @IsUUID()
  branchId: string;

  @IsEnum(VacationStatus)
  @IsOptional()
  status?: VacationStatus;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}

export class UpdateVacationDto {
  @IsUUID()
  @IsOptional()
  personId?: string;

  @IsUUID()
  @IsOptional()
  branchId?: string;

  @IsEnum(VacationStatus)
  @IsOptional()
  status?: VacationStatus;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsDateString()
  @IsOptional()
  endDate?: string;
}
