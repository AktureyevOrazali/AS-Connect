import { api } from './axios';
import type { Department } from '../types';
import { referenceData } from './referenceData';

export interface CreateDepartmentDto {
  name: string;
  city?: string | null;
  parentId?: string | null;
  organizationId: string;
}

export const departmentsApi = {
  getAll: () => referenceData('departments', () => api.get<Department[]>('/departments').then((res) => res.data)),
  getById: (id: string) => api.get<Department>(`/departments/${id}`).then((res) => res.data),
  create: (data: CreateDepartmentDto) => api.post<Department>('/departments', data).then((res) => res.data),
  update: (id: string, data: Partial<CreateDepartmentDto>) => api.patch<Department>(`/departments/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/departments/${id}`).then((res) => res.data),
};
