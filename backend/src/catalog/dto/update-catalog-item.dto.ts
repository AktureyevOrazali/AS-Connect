import { IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateCatalogItemDto {
  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  group?: string;

  @IsOptional()
  @IsNumber()
  limit?: number;
}
