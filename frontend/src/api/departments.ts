import { api } from './axios';
import type { Department } from '../types';

export interface CreateDepartmentDto {
  name: string;
  branchId: string;
}

export const departmentsApi = {
  getAll: () => api.get<Department[]>('/departments').then((res) => res.data),
  getById: (id: string) => api.get<Department>(`/departments/${id}`).then((res) => res.data),
  create: (data: CreateDepartmentDto) => api.post<Department>('/departments', data).then((res) => res.data),
  update: (id: string, data: CreateDepartmentDto) => api.patch<Department>(`/departments/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/departments/${id}`).then((res) => res.data),
};
