import { api } from './axios';
import type { Branch, Person } from '../types';

export interface Vacation {
  id: string;
  legacyId?: string;
  personId: string;
  person: Person;
  branchId: string;
  branch: Branch;
  startDate: string;
  endDate: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVacationDto {
  personId: string;
  branchId: string;
  startDate: string;
  endDate: string;
  status?: string;
}

export const vacationsApi = {
  getAll: (filters?: { branchId?: string; status?: string }) =>
    api.get<Vacation[]>('/vacations', { params: filters }).then((res) => res.data),
  getById: (id: string) => api.get<Vacation>(`/vacations/${id}`).then((res) => res.data),
  create: (data: CreateVacationDto) => api.post<Vacation>('/vacations', data).then((res) => res.data),
  update: (id: string, data: Partial<CreateVacationDto>) =>
    api.patch<Vacation>(`/vacations/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/vacations/${id}`).then((res) => res.data),
};
