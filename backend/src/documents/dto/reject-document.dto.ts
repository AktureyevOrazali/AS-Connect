import { IsIn, IsOptional, IsString } from 'class-validator';

export class RejectDocumentDto {
  @IsOptional()
  @IsIn(['return', 'reject'])
  decision?: 'return' | 'reject';
  @IsString()
  reason: string;
}
