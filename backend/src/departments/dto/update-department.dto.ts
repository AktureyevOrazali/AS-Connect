import { IsOptional, IsString, IsUUID } from 'class-validator';

export class UpdateDepartmentDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}
