import { IsDateString, IsString } from 'class-validator';

export class AdvanceDocumentDto {
  @IsString()
  role: string;

  @IsString()
  user: string;

  @IsDateString()
  date: string;

  @IsString()
  action: string;
}
