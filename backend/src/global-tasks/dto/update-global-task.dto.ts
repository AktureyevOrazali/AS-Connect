import { IsDateString, IsOptional, IsString } from 'class-validator';

export class UpdateGlobalTaskDto {
  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsString()
  owners?: string;

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  status?: string;
}
