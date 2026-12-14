import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsDateString, IsOptional, IsString, IsUUID, ValidateNested } from 'class-validator';
import { CreateTaskSubtaskDto } from './create-global-task.dto';

class EditTaskSubtaskDto extends CreateTaskSubtaskDto {
  @IsOptional()
  @IsUUID()
  id?: string;
}

export class UpdateGlobalTaskDto {
  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @IsDateString()
  expectedUpdatedAt?: string;

  @IsOptional()
  @IsBoolean()
  assignToSelf?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  assigneeIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => EditTaskSubtaskDto)
  subtasks?: EditTaskSubtaskDto[];

  @IsOptional()
  @IsString()
  priority?: string;

  @IsOptional()
  @IsString()
  owners?: string;

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @IsString()
  status?: string;
}
