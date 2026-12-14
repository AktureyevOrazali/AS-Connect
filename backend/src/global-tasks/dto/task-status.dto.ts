import { IsIn, IsOptional, IsString, Length } from 'class-validator';
export const taskStatuses = ['Назначено', 'В работе', 'Выполнено'] as const;
export type TaskStatus = (typeof taskStatuses)[number];

export class WorkStatusDto {
  @IsIn(taskStatuses)
  status: TaskStatus;
}

export class TaskStatusDto extends WorkStatusDto {
  @IsOptional()
  @IsString()
  @Length(1, 60)
  columnId?: string;
}
