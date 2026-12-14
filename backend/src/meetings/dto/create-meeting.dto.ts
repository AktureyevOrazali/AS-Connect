import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateMeetingDto {
  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsString()
  number: string;

  @IsDateString()
  date: string;

  @IsString()
  place: string;

  @IsString()
  subject: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsArray()
  @IsString({ each: true })
  participants: string[];

  @IsOptional()
  agenda?: unknown[];

  @IsUUID()
  departmentId: string;

  @IsUUID()
  chairId: string;

  @IsUUID()
  secretaryId: string;
}
