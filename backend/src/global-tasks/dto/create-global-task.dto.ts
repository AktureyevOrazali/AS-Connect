import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CreateSelfSubtaskDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  title: string;
}

export class CreateTaskSubtaskDto extends CreateSelfSubtaskDto {
  @IsUUID()
  personId: string;
}

export class CreateGlobalTaskDto {
  @IsOptional()
  @IsString()
  legacyId?: string;

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsString()
  priority: string;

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
  @Type(() => CreateTaskSubtaskDto)
  subtasks?: CreateTaskSubtaskDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateSelfSubtaskDto)
  selfSubtasks?: CreateSelfSubtaskDto[];

  @IsOptional()
  @IsBoolean()
  assignToSelf?: boolean;

  @IsString()
  text: string;

  @IsOptional()
  @IsString()
  status?: string;
}
