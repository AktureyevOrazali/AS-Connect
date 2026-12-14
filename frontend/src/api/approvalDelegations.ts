import { api } from './axios';
export interface DelegationPerson { id: string; name: string; role: string; isActive: boolean }
export interface ApprovalDelegation {
  id: string; principalId: string; deputyId: string; principal: DelegationPerson; deputy: DelegationPerson;
  startDate: string; endDate: string; reason: string; createdAt: string; revokedAt?: string | null;
}
export const approvalDelegationsApi = {
  list: (page = 1) => api.get<{ items: ApprovalDelegation[]; total: number; page: number; limit: number }>('/approval-delegations', { params: { page, limit: 20 } }).then(res => res.data),
  candidates: () => api.get<DelegationPerson[]>('/approval-delegations/candidates').then(res => res.data),
  create: (data: { principalId: string; deputyId: string; startDate: string; endDate: string; reason: string }) => api.post<ApprovalDelegation>('/approval-delegations', data).then(res => res.data),
  revoke: (id: string) => api.post(`/approval-delegations/${id}/revoke`).then(res => res.data),
};
