import {
  IsEnum,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';
import { UserRole } from '@prisma/client';

export class UpdatePersonDto {
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsUUID()
  managedOrganizationId?: string | null;
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(?:\d{12})?$/, { message: 'ИИН должен содержать 12 цифр' })
  iin?: string;

  @IsOptional()
  @IsString()
  position?: string;

  @IsOptional()
  @IsString()
  cardNumber?: string;

  @IsOptional()
  @IsString()
  photo?: string;

  @IsOptional()
  @IsBoolean()
  portal?: boolean;

  @IsOptional()
  @IsUUID()
  departmentId?: string | null;
}
