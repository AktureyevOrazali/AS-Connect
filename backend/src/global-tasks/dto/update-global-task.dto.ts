import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import {
  CreateSelfSubtaskDto,
  CreateTaskSubtaskDto,
} from './create-global-task.dto';

class EditTaskSubtaskDto extends CreateTaskSubtaskDto {
  @IsOptional()
  @IsUUID()
  id?: string;
}

class EditSelfSubtaskDto extends CreateSelfSubtaskDto {
  @IsOptional()
  @IsUUID()
  id?: string;
}

class SubtaskOrderDto {
  @IsOptional()
  @IsUUID()
  personId?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  subtaskIds: string[];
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
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => EditSelfSubtaskDto)
  selfSubtasks?: EditSelfSubtaskDto[];

  @IsOptional()
  @IsUUID()
  removeSubtaskId?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SubtaskOrderDto)
  subtaskOrder?: SubtaskOrderDto;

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
