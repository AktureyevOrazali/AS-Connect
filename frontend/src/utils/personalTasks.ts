import type { TaskStatus } from '../api/globalTasks';
import type { GlobalTask, TaskSubtask } from '../types';

export function personalTaskStatus(task: GlobalTask, user?: { id: string; personId?: string | null } | null) {
  if (!user) return undefined;
  if (task.selfAssigned && task.creatorId === user.id) return task.status;
  return user.personId ? task.assignments?.find(a => a.personId === user.personId)?.status : undefined;
}

export function withSubtaskStatus(task: GlobalTask, id: string, status: TaskStatus): GlobalTask {
  const updateSubtasks = (subtasks?: TaskSubtask[]) => subtasks?.some(item => item.id === id && item.status !== status)
    ? subtasks.map(item => item.id === id ? { ...item, status } : item)
    : undefined;
  const aggregate = (subtasks: TaskSubtask[]) => {
    if (subtasks.every(item => item.status === 'Выполнено')) return 'Выполнено';
    return subtasks.some(item => item.status !== 'Назначено') ? 'В работе' : 'Назначено';
  };

  if (task.selfAssigned) {
    const selfSubtasks = updateSubtasks(task.selfSubtasks);
    return selfSubtasks ? { ...task, selfSubtasks, status: aggregate(selfSubtasks) } : task;
  }
  const assignments = task.assignments?.map(assignment => {
    const subtasks = updateSubtasks(assignment.subtasks);
    return subtasks ? { ...assignment, subtasks, status: aggregate(subtasks) } : assignment;
  });
  return assignments?.some((assignment, index) => assignment !== task.assignments?.[index]) ? { ...task, assignments } : task;
}
