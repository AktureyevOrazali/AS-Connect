import { api } from './axios';

export interface HonorNomination {
  id: string;
  month: string;
  personId: string;
  employeeName: string;
  position: string | null;
  departmentId: string | null;
  departmentName: string;
  nominatorName: string;
  reason: string;
  score: number;
  rank?: number;
  canManage: boolean;
}

export interface HonorBoard {
  month: string;
  total: number;
  canNominate: boolean;
  departments: { departmentId: string | null; departmentName: string }[];
  items: HonorNomination[];
}

export interface HonorCandidate {
  id: string;
  name: string;
  position: string | null;
  department: { name: string } | null;
}

export const honorsApi = {
  board: (month: string, departmentId: string) => api.get<HonorBoard>('/honors', { params: { month, departmentId: departmentId || undefined } }).then(res => res.data),
  candidates: (month: string, search: string) => api.get<HonorCandidate[]>('/honors/candidates', { params: { month, search: search || undefined } }).then(res => res.data),
  nominations: (month: string) => api.get<HonorNomination[]>('/honors/nominations', { params: { month } }).then(res => res.data),
  create: (data: { month: string; personId: string; score: number; reason: string }) => api.post('/honors', data),
  update: (id: string, data: { score: number; reason: string }) => api.patch(`/honors/${id}`, data),
  remove: (id: string) => api.delete(`/honors/${id}`),
};
