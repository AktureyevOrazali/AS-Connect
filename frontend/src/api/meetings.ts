import { api } from './axios';
import type { Meeting } from '../types';

export interface CreateMeetingDto {
  number: string;
  date: string;
  place: string;
  subject: string;
  status?: string;
  participants: string[];
  departmentId: string;
  chairId: string;
  secretaryId: string;
}

export const meetingsApi = {
  getAll: () => api.get<Meeting[]>('/meetings').then((res) => res.data),
  create: (data: CreateMeetingDto) => api.post<Meeting>('/meetings', data).then((res) => res.data),
  delete: (id: string) => api.delete(`/meetings/${id}`).then((res) => res.data),
};
