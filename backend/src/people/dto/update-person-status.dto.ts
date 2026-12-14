import { IsIn } from 'class-validator';

export class UpdatePersonStatusDto {
  @IsIn(['active', 'fired'])
  status: 'active' | 'fired';
}
