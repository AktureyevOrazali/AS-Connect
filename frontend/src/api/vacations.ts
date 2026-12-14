import { api } from './axios';
import type { Department, Person } from '../types';

export interface Vacation {
  id: string;
  legacyId?: string;
  personId: string;
  person: Pick<Person, 'id' | 'name' | 'position' | 'departmentId'>;
  departmentId: string;
  department: Department;
  startDate: string;
  endDate: string;
  status: string;
  orderId?: string | null;
  readOnly?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVacationDto {
  personId: string;
  departmentId: string;
  startDate: string;
  endDate: string;
  status?: string;
}

export interface VacationBalance {
  person: Pick<Person, 'id' | 'name'>;
  organization: { id: string; name: string };
  hireDate: string | null;
  accruedDays: number | null;
  usedDays: number | null;
  remainingDays: number;
  sourceSheet: string;
  sourceRow: number;
}

export const vacationsApi = {
  getBalances: () => api.get<{ asOf: string | null; items: VacationBalance[] }>('/vacations/balances').then(res => res.data),
  getAll: (filters?: { departmentId?: string; status?: string }) =>
    api.get<Vacation[]>('/vacations', { params: filters }).then((res) => res.data),
  getById: (id: string) => api.get<Vacation>(`/vacations/${id}`).then((res) => res.data),
  create: (data: CreateVacationDto) => api.post<Vacation>('/vacations', data).then((res) => res.data),
  update: (id: string, data: Partial<CreateVacationDto>) =>
    api.patch<Vacation>(`/vacations/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/vacations/${id}`).then((res) => res.data),
};
