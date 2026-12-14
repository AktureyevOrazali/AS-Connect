import { Type } from 'class-transformer';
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
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SignDocumentDto } from '../documents/dto/workflow.dto';
export class ScheduleDto {
  @IsUUID() personId: string;
  @IsDateString({ strict: true }) from: string;
  @IsDateString({ strict: true }) to: string;
  @IsArray()
  @ArrayMinSize(0)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays: number[];
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) workStart: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) workEnd: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) lunchStart: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) lunchEnd: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(16) creditHours: number;
  @IsBoolean() workOnHolidays: boolean;
  @IsString() @MinLength(5) @MaxLength(2000) reason: string;
}
class ReceiptDto {
  @IsString() @MaxLength(255) originalName: string;
  @IsString() @MaxLength(255) fileName: string;
  @IsString() @MaxLength(300) path: string;
}
export class ExpenseDto {
  @IsUUID() requestId: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1000000000) amount: number;
  @IsDateString({ strict: true }) date: string;
  @IsIn(['TRANSPORT', 'STAY', 'FOOD', 'PURCHASE', 'OTHER']) category: string;
  @IsString() @MinLength(5) @MaxLength(2000) note: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => ReceiptDto)
  files: ReceiptDto[];
}
export class ExpenseDecisionDto {
  @IsIn(['accepted', 'rejected']) state: string;
  @IsString() @MinLength(5) @MaxLength(2000) reason: string;
}

export class ExpenseSigningPayloadDto {
  @IsString() @MinLength(5) @MaxLength(2000) reason: string;
}

export class SignExpenseDto extends SignDocumentDto {
  @IsString() @MinLength(5) @MaxLength(2000) reason: string;
}
