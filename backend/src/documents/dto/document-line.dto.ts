import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export enum DocumentLineType {
  ITEM = 'ITEM',
  PERSON = 'PERSON',
}

export class DocumentLineDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsEnum(DocumentLineType)
  lineType: DocumentLineType;

  @IsOptional()
  @IsUUID()
  personId?: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsNumber()
  quantity?: number;

  @IsOptional()
  @IsNumber()
  unitPrice?: number;

  @IsOptional()
  @IsNumber()
  totalAmount?: number;

  @IsOptional()
  @IsString()
  comment?: string;
}
