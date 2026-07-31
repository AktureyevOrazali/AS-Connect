import { api } from './axios';
import type { Person } from '../types';

export interface CreatePersonDto {
  name: string;
  iin?: string;
  position?: string;
  cardNumber?: string;
  portal?: boolean;
  branchId: string;
  departmentId?: string;
}

export const peopleApi = {
  getAll: () => api.get<Person[]>('/people').then((res) => res.data),
  getById: (id: string) => api.get<Person>(`/people/${id}`).then((res) => res.data),
  create: (data: CreatePersonDto) => api.post<Person>('/people', data).then((res) => res.data),
  update: (id: string, data: CreatePersonDto) => api.patch<Person>(`/people/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/people/${id}`).then((res) => res.data),
};
