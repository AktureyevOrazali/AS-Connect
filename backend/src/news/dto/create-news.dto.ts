import { IsDateString, IsOptional, IsString } from 'class-validator';

export class CreateNewsDto {
  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsString()
  title: string;

  @IsDateString()
  date: string;

  @IsString()
  type: string;

  @IsString()
  text: string;
}
