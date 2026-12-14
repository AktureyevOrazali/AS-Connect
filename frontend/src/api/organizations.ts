import { api } from './axios';
import type { Organization } from '../types';
import { referenceData } from './referenceData';

export interface CreateOrganizationDto {
  name: string;
  bin?: string;
  city?: string;
}

export interface BinLookupResult {
  name: string;
  bin: string;
  city?: string;
  source: 'external' | 'mock' | 'database';
}

export const organizationsApi = {
  getAll: () => referenceData('organizations', () => api.get<Organization[]>('/organizations').then((res) => res.data)),
  getById: (id: string) => api.get<Organization>(`/organizations/${id}`).then((res) => res.data),
  lookupBin: (bin: string) =>
    api.get<BinLookupResult | null>('/organizations/lookup-bin', { params: { bin } }).then((res) => res.data),
  create: (data: CreateOrganizationDto) => api.post<Organization>('/organizations', data).then((res) => res.data),
  update: (id: string, data: Partial<CreateOrganizationDto>) =>
    api.patch<Organization>(`/organizations/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/organizations/${id}`).then((res) => res.data),
};
