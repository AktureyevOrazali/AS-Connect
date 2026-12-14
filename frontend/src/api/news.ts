import { api } from './axios';
import type { News } from '../types';

export interface CreateNewsDto {
  title: string;
  date: string;
  type: string;
  text: string;
  legacyId?: string;
}

export interface UpdateNewsDto extends Partial<CreateNewsDto> {}

export const newsApi = {
  getAll: () => api.get<News[]>('/news').then((res) => res.data),
  getById: (id: string) => api.get<News>(`/news/${id}`).then((res) => res.data),
  create: (data: CreateNewsDto) => api.post<News>('/news', data).then((res) => res.data),
  update: (id: string, data: UpdateNewsDto) => api.patch<News>(`/news/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/news/${id}`).then((res) => res.data),
};
