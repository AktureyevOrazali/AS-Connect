import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateDepartmentDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsOptional()
  @IsString()
  city?: string | null;

  @IsUUID()
  organizationId: string;

  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}
