import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  password: string;

  @IsString()
  @MaxLength(200)
  name: string;

  @IsUUID()
  departmentId: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  position?: string;
}
