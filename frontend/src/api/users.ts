import { api } from './axios';
import type { User } from '../types';

export type AssignableUser = Pick<User, 'id' | 'name' | 'role'>;

export const usersApi = {
  resetPassword: (id: string) => api.post<{ temporaryPassword: string }>(`/users/${id}/reset-password`).then(res => res.data),
  getAll: () => api.get<User[]>('/users').then((res) => res.data),
  getAssignable: () => api.get<AssignableUser[]>('/users/assignable').then((res) => res.data),
  update: (id: string, data: Partial<Pick<User, 'role' | 'isActive' | 'personId'>> & { departmentId?: string }) => api.patch<User>(`/users/${id}`, data).then((res) => res.data),
};
