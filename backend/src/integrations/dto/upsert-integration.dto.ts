import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

export class UpsertIntegrationDto {
  @IsString()
  @IsOptional()
  type?: string;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsBoolean()
  @IsOptional()
  mockMode?: boolean;

  @IsObject()
  @IsOptional()
  config?: Record<string, unknown>;
}

export class TestIntegrationDto {
  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsBoolean()
  @IsOptional()
  mockMode?: boolean;

  @IsObject()
  @IsOptional()
  config?: Record<string, unknown>;
}
