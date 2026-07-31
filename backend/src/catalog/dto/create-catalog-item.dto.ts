import { IsNumber, IsOptional, IsString } from 'class-validator';

export class CreateCatalogItemDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  group?: string;

  @IsOptional()
  @IsNumber()
  limit?: number;
}
