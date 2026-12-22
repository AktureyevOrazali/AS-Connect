import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { taskStatuses, type TaskStatus } from './task-status.dto';

export const boardScopes = ['mine', 'created', 'company', 'team'] as const;
export type BoardScope = (typeof boardScopes)[number];

export class TaskColumnDto {
  @IsString()
  @Length(1, 60)
  id: string;

  @IsString()
  @Length(1, 60)
  title: string;

  @IsIn(taskStatuses)
  status: TaskStatus;

  @IsOptional()
  @Matches(/^#[0-9a-f]{6}$/i, { message: 'Укажите цвет в формате #RRGGBB' })
  color?: string;
}

class BoardPlacementDto {
  @IsUUID()
  taskId: string;

  @IsString()
  @Length(1, 60)
  columnId: string;
}

export class SaveTaskBoardDto {
  @IsInt()
  @Min(0)
  revision: number;

  @IsArray()
  @ArrayMinSize(3)
  @ValidateNested({ each: true })
  @Type(() => TaskColumnDto)
  columns: TaskColumnDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BoardPlacementDto)
  placements?: BoardPlacementDto[];
}
