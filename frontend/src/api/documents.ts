import { api } from './axios';
import type { Branch, Person } from '../types';

export type DocumentType = 'LETTER' | 'ADVANCE' | 'LEAVE' | 'TRIP' | 'HR_CHANGE';

export interface Document {
  id: string;
  type: DocumentType;
  number?: string;
  date?: string;
  status: string;
  stage: number;
  rejected: boolean;
  subject?: string;
  amount?: number;
  used?: number;
  startDate?: string;
  endDate?: string;
  destination?: string;
  comment?: string;
  data?: Record<string, unknown>;
  signatures?: Record<string, unknown>[];
  branchId: string;
  branch: Branch;
  personId: string;
  person: Person;
  authorId: string;
  author: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateDocumentDto {
  type: DocumentType;
  branchId: string;
  personId: string;
  subject?: string;
  amount?: number;
  used?: number;
  startDate?: string;
  endDate?: string;
  destination?: string;
  comment?: string;
  data?: Record<string, unknown>;
  status?: string;
  stage?: number;
}

export interface AdvanceDocumentDto {
  role: string;
  user: string;
  date: string;
  action: string;
}

export interface RejectDocumentDto {
  reason: string;
}

export const documentsApi = {
  getAll: (filters?: { type?: string; branchId?: string; status?: string }) =>
    api.get<Document[]>('/documents', { params: filters }).then((res) => res.data),
  getById: (id: string) => api.get<Document>(`/documents/${id}`).then((res) => res.data),
  create: (data: CreateDocumentDto) => api.post<Document>('/documents', data).then((res) => res.data),
  update: (id: string, data: Partial<CreateDocumentDto>) =>
    api.patch<Document>(`/documents/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/documents/${id}`).then((res) => res.data),
  advance: (id: string, data: AdvanceDocumentDto) =>
    api.post<Document>(`/documents/${id}/advance`, data).then((res) => res.data),
  reject: (id: string, data: RejectDocumentDto) =>
    api.post<Document>(`/documents/${id}/reject`, data).then((res) => res.data),
};
