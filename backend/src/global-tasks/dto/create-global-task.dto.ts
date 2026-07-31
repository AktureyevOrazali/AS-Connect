import { IsDateString, IsOptional, IsString } from 'class-validator';

export class CreateGlobalTaskDto {
  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsString()
  priority: string;

  @IsString()
  owners: string;

  @IsString()
  text: string;

  @IsOptional()
  @IsString()
  status?: string;
}
