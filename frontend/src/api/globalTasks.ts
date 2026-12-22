import { api } from './axios';
import type { GlobalTask } from '../types';

export type TaskStatus = 'Назначено' | 'В работе' | 'Выполнено';
export type TaskColumn = { id: string; title: string; status: TaskStatus; color?: string };
export type TaskBoard = { revision: number; columns: TaskColumn[]; placements: Record<string, string> };
type SaveTaskBoard = Pick<TaskBoard, 'revision' | 'columns'> & { placements?: { taskId: string; columnId: string }[] };

export interface CreateGlobalTaskDto {
  title: string;
  priority: string;
  assigneeIds?: string[];
  subtasks?: { title: string; personId: string }[];
  selfSubtasks?: { title: string }[];
  assignToSelf?: boolean;
  text: string;
  dueDate?: string;
  status?: string;
  legacyId?: string;
}

export interface UpdateGlobalTaskDto extends Partial<Omit<CreateGlobalTaskDto, 'subtasks' | 'selfSubtasks' | 'dueDate'>> {
  dueDate?: string | null;
  expectedUpdatedAt?: string;
  subtasks?: { id?: string; title: string; personId: string }[];
  selfSubtasks?: { id?: string; title: string }[];
  removeSubtaskId?: string;
  subtaskOrder?: { personId?: string; subtaskIds: string[] };
}

export const globalTasksApi = {
  getBoard: (scope: string) => api.get<TaskBoard>(`/global-tasks/board/${scope}`).then(res => res.data),
  saveBoard: (scope: string, data: SaveTaskBoard) => api.put<TaskBoard>(`/global-tasks/board/${scope}`, data).then(res => res.data),
  getMine: () => api.get<GlobalTask[]>('/global-tasks', { params: { scope: 'mine' } }).then(res => res.data),
  getAll: () => api.get<GlobalTask[]>('/global-tasks').then((res) => res.data),
  getTeam: () => api.get<GlobalTask[]>('/global-tasks', { params: { scope: 'team' } }).then(res => res.data),
  getById: (id: string, team = false) => api.get<GlobalTask>(`/global-tasks/${id}`, team ? { params: { scope: 'team' } } : undefined).then((res) => res.data),
  setStatus: (id: string, status: TaskStatus, columnId?: string) => api.patch<GlobalTask>(`/global-tasks/${id}/status`, { status, columnId }).then(res => res.data),
  setSubtaskStatus: (id: string, subtaskId: string, status: TaskStatus) =>
    api.patch(`/global-tasks/${id}/subtasks/${subtaskId}/status`, { status }),
  setCreatedStatus: (id: string, status: TaskStatus, columnId?: string) => api.patch<GlobalTask>(`/global-tasks/${id}/created-status`, { status, columnId }).then(res => res.data),
  setCompanyStatus: (id: string, status: TaskStatus, columnId?: string) => api.patch<GlobalTask>(`/global-tasks/${id}/company-status`, { status, columnId }).then(res => res.data),
  setTeamStatus: (id: string, status: TaskStatus, columnId?: string) => api.patch<GlobalTask>(`/global-tasks/${id}/team-status`, { status, columnId }).then(res => res.data),
  create: (data: CreateGlobalTaskDto, files: File[] = []) => {
    if (!files.length) return api.post<GlobalTask>('/global-tasks', data).then(res => res.data);
    const form = new FormData();
    form.append('task', JSON.stringify(data));
    for (const file of files) form.append('files', file);
    return api.post<GlobalTask>('/global-tasks/with-attachments', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
    }).then(res => res.data);
  },
  downloadAttachment: (taskId: string, fileId: string, team: boolean) =>
    api.get<Blob>(`/global-tasks/${taskId}/attachments/${fileId}`, {
      responseType: 'blob',
      params: team ? { scope: 'team' } : undefined,
    }).then(res => res.data),
  update: (id: string, data: UpdateGlobalTaskDto) =>
    api.patch<GlobalTask>(`/global-tasks/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/global-tasks/${id}`).then((res) => res.data),
};
