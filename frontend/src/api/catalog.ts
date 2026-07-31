import { api } from './axios';
import type { CatalogItem } from '../types';

export interface CreateCatalogItemDto {
  code: string;
  name: string;
  group?: string;
  limit?: number;
}

export const catalogApi = {
  getAll: () => api.get<CatalogItem[]>('/catalog').then((res) => res.data),
  getById: (id: string) => api.get<CatalogItem>(`/catalog/${id}`).then((res) => res.data),
  create: (data: CreateCatalogItemDto) => api.post<CatalogItem>('/catalog', data).then((res) => res.data),
  update: (id: string, data: CreateCatalogItemDto) => api.patch<CatalogItem>(`/catalog/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/catalog/${id}`).then((res) => res.data),
};
