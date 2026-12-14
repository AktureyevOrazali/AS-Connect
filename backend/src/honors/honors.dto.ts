import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class HonorQueryDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;
}

export class HonorCandidateQueryDto extends HonorQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class HonorAssessmentDto {
  @IsInt()
  @Min(1)
  @Max(100)
  score: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  reason: string;
}

export class CreateHonorDto extends HonorAssessmentDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month: string;

  @IsUUID()
  personId: string;
}
