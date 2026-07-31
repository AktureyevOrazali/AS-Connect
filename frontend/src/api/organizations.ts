import { api } from './axios';
import type { Organization } from '../types';

export interface CreateOrganizationDto {
  name: string;
  bin?: string;
  city?: string;
}

export const organizationsApi = {
  getAll: () => api.get<Organization[]>('/organizations').then((res) => res.data),
  getById: (id: string) => api.get<Organization>(`/organizations/${id}`).then((res) => res.data),
  create: (data: CreateOrganizationDto) => api.post<Organization>('/organizations', data).then((res) => res.data),
  update: (id: string, data: CreateOrganizationDto) =>
    api.patch<Organization>(`/organizations/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/organizations/${id}`).then((res) => res.data),
};
