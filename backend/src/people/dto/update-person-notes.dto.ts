import { IsString, MaxLength } from 'class-validator';

export class UpdatePersonNotesDto {
  @IsString()
  @MaxLength(10000)
  notes: string;
}
