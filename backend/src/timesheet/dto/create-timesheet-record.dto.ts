import {
  IsDateString,
  IsNumber,
  Min,
  Max,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';

export class CreateTimesheetRecordDto {
  @IsUUID()
  personId: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;

  @IsOptional()
  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  arrival?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
  departure?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1440)
  breaks?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(16)
  hours?: number;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsString()
  source?: string;
}
