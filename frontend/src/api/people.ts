import { api } from './axios';
import type { Person, UserRole } from '../types';
import { referenceData } from './referenceData';

export interface CreatePersonDto {
  role?: UserRole;
  managedOrganizationId?: string | null;
  name: string;
  iin?: string;
  position?: string;
  cardNumber?: string;
  photo?: string;
  portal?: boolean;
  departmentId: string | null;
}

export const peopleApi = {
  getPage: (params: { page: number; limit: number; search?: string; status?: string; departmentId?: string; organizationId?: string; source?: 'enbek' }, signal?: AbortSignal) => api.get<{ items: Person[]; total: number; page: number; limit: number }>('/people/page', { params, signal }).then(res => res.data),
  getAll: () => referenceData('people', () => api.get<Person[]>('/people', { params: { compact: true } }).then((res) => res.data)),
  getWithPhotos: () => referenceData('people-with-photos', () => api.get<Person[]>('/people').then((res) => res.data)),
  getFired: () => api.get<Person[]>('/people/fired').then((res) => res.data),
  getById: (id: string, organizationId?: string) => api.get<Person>(`/people/${id}`, { params: { organizationId } }).then((res) => res.data),
  updateNotes: (id: string, notes: string) => api.patch<{ notes: string }>(`/people/${id}/notes`, { notes }).then(res => res.data),
  create: (data: CreatePersonDto) => api.post<Person & { accountAccess?: { login: string; temporaryPassword: string } }>('/people', data).then((res) => res.data),
  update: (id: string, data: CreatePersonDto) => api.patch<Person & { accountAccess?: { login: string; temporaryPassword: string } }>(`/people/${id}`, data).then((res) => res.data),
  updateStatus: (id: string, status: 'active' | 'fired') =>
    api.patch(`/people/${id}/status`, { status }).then((res) => res.data),
  delete: (id: string) => api.delete(`/people/${id}`).then((res) => res.data),
  importCsv: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<{ created: number; updated: number; errors: string[] }>('/people/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data);
  },
};
