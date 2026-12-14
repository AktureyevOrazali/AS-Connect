import type { GlobalTask } from '../types';

export function personalTaskStatus(task: GlobalTask, user?: { id: string; personId?: string | null } | null) {
  if (!user) return undefined;
  if (task.selfAssigned && task.creatorId === user.id) return task.status;
  return user.personId ? task.assignments?.find(a => a.personId === user.personId)?.status : undefined;
}
