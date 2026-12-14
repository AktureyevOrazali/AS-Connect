import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  Max,
  Matches,
} from 'class-validator';

export class UpdateTimesheetRecordDto {
  @IsOptional()
  @IsUUID()
  personId?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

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
}
