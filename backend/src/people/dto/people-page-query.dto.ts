import { IsIn, IsOptional } from 'class-validator';
import { PageQueryDto } from '../../common/page-query.dto';

export class PeoplePageQueryDto extends PageQueryDto {
  @IsOptional()
  @IsIn(['enbek'])
  source?: 'enbek';
}
