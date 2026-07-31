import { api } from './axios';
import type { Branch } from '../types';

export interface CreateBranchDto {
  name: string;
  city?: string;
  parentId?: string;
  organizationId: string;
}

export const branchesApi = {
  getAll: () => api.get<Branch[]>('/branches').then((res) => res.data),
  getById: (id: string) => api.get<Branch>(`/branches/${id}`).then((res) => res.data),
  create: (data: CreateBranchDto) => api.post<Branch>('/branches', data).then((res) => res.data),
  update: (id: string, data: CreateBranchDto) => api.patch<Branch>(`/branches/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/branches/${id}`).then((res) => res.data),
};
