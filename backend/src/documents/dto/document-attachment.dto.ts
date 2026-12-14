import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';

export class DocumentAttachmentDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  originalName: string;

  @IsString()
  fileName: string;

  @IsString()
  path: string;

  @IsOptional()
  @IsString()
  mimeType?: string;

  @IsOptional()
  @IsNumber()
  size?: number;
}
