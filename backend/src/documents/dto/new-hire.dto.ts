import {
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class EmployeeProfileDto {
  @IsOptional() @IsDateString({ strict: true }) birthDate?: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsString() @MaxLength(200) birthPlace?: string;
  @IsOptional() @IsString() @MaxLength(100) citizenship?: string;
  @IsOptional() @IsString() @MaxLength(100) marital?: string;
}

export class NewHireDto extends EmployeeProfileDto {
  @IsString() @MinLength(2) @MaxLength(200) name: string;
  @IsString()
  @Matches(/^\d{12}$/, { message: 'ИИН должен содержать 12 цифр' })
  iin: string;
}
