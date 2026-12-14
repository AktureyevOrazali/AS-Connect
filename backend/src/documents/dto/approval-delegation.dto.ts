import {
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
export class ApprovalDelegationDto {
  @IsOptional() @IsUUID() principalId?: string;
  @IsUUID() deputyId: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  startDate: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  endDate: string;
  @IsString() @MinLength(3) @MaxLength(500) reason: string;
}
