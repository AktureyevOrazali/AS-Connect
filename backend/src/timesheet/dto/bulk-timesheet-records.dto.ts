import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CreateTimesheetRecordDto } from './create-timesheet-record.dto';

export class BulkTimesheetRecordsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateTimesheetRecordDto)
  records: CreateTimesheetRecordDto[];
}
