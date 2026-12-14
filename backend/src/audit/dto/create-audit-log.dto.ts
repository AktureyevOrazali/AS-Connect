import { IsOptional, IsString, IsUUID } from 'class-validator';

export class CreateAuditLogDto {
  @IsString()
  role: string;

  @IsString()
  type: string;

  @IsString()
  object: string;

  @IsString()
  action: string;

  @IsOptional()
  @IsUUID()
  departmentId?: string;
}
