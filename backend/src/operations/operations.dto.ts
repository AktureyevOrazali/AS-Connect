import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  Matches,
} from 'class-validator';
import { DocumentType } from '@prisma/client';
export class ReviewDayDto {
  @IsUUID() personId: string;
  @IsDateString({ strict: true }) date: string;
  @IsString() @Matches(/^[a-f0-9]{64}$/) hash: string;
  @IsString() @MinLength(5) @MaxLength(2000) reason: string;
  @IsOptional() @IsNumber() @Min(0) @Max(16) hours?: number;
}
export class CloseMonthDto {
  @IsInt() @Min(1900) @Max(2100) year: number;
  @IsInt() @Min(1) @Max(12) month: number;
  @IsOptional() @IsUUID() departmentId?: string;
}
export class ReopenMonthDto {
  @IsString() @MinLength(5) @MaxLength(2000) reason: string;
}
export class AdvanceEntryDto {
  @IsIn(['ISSUE', 'EXPENSE', 'RETURN']) kind: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1000000000) amount: number;
  @IsDateString({ strict: true }) date: string;
  @IsString() @MinLength(3) @MaxLength(2000) note: string;
  @IsUUID() requestId: string;
  @IsOptional() @IsUUID() attachmentId?: string;
}
export class ApprovalRuleDto {
  @IsOptional() @IsUUID() id?: string;
  @IsString() @MinLength(3) @MaxLength(200) name: string;
  @IsIn(['LETTER', 'ADVANCE', 'LEAVE', 'TRIP', 'HR_CHANGE'])
  documentType: DocumentType;
  @IsOptional() @IsUUID() departmentId?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000000000) minAmount: number;
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  approverIds: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(90, { each: true })
  stepDays?: number[];
  @IsBoolean() active: boolean;
}
