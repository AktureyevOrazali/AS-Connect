import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateBranchDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsUUID()
  organizationId: string;

  @IsOptional()
  @IsUUID()
  parentId?: string;
}
