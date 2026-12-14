import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';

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
  departmentId: string;

  @IsEnum(VacationStatus)
  @IsOptional()
  status?: VacationStatus;

  @IsDateString({ strict: true })
  startDate: string;

  @IsDateString({ strict: true })
  endDate: string;
}

export class UpdateVacationDto {
  @IsUUID()
  @IsOptional()
  personId?: string;

  @IsUUID()
  @IsOptional()
  departmentId?: string;

  @IsEnum(VacationStatus)
  @IsOptional()
  status?: VacationStatus;

  @IsDateString({ strict: true })
  @IsOptional()
  startDate?: string;

  @IsDateString({ strict: true })
  @IsOptional()
  endDate?: string;
}
