import { api } from './axios';
import { normalizeCms } from '../utils/cms';
import type { Department, Person } from '../types';

export type DocumentType = 'LETTER' | 'ADVANCE' | 'LEAVE' | 'TRIP' | 'HR_CHANGE';
export type DocumentLineType = 'ITEM' | 'PERSON';

export interface DocumentLine {
  id: string;
  documentId: string;
  lineType: DocumentLineType;
  personId?: string;
  person?: Person;
  name: string;
  quantity: number;
  unitPrice?: number;
  totalAmount?: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentAttachment {
  id: string;
  documentId: string;
  originalName: string;
  fileName: string;
  path: string;
  mimeType?: string;
  size?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Document {
  sourceDocumentId?: string | null;
  sourceHash?: string | null;
  sourceDocument?: { id: string; number?: string; subject?: string; status: string; authorId: string } | null;
  personnelOrder?: { id: string; number?: string; subject?: string; status: string; authorId: string } | null;
  id: string;
  clientDraftKey?: string | null;
  draftReused?: boolean;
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
  lines?: DocumentLine[];
  attachments?: DocumentAttachment[];
  departmentId: string;
  department: Department;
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
  approverId?: string | null;
  approver?: { id: string; name: string; role: string } | null;
  approvalAccess?: { canAct: boolean; delegationId?: string; actingFor?: { id: string; name: string }; deputy?: { id: string; name: string } };
  submittedAt?: string | null;
  signedAt?: string | null;
  signing?: { hash: string; verifiedAt?: string | null; signerName?: string | null; serialNumber?: string | null } | null;
  approvalSteps?: { id: string; position: number; userId: string; actedById?: string | null; actedBy?: { id: string; name: string } | null; state: string; startedAt?: string; dueAt?: string; signedAt?: string; signerName?: string; serialNumber?: string; hash?: string; user: { name: string; role: string } }[];
}

export interface CreateDocumentLineDto {
  lineType: DocumentLineType;
  personId?: string;
  name: string;
  quantity?: number;
  unitPrice?: number;
  totalAmount?: number;
  comment?: string;
}

export interface CreateDocumentAttachmentDto {
  originalName: string;
  fileName: string;
  path: string;
  mimeType?: string;
  size?: number;
}

export interface CreateDocumentDto {
  newEmployee?: { name: string; iin: string; birthDate?: string; phone?: string; email?: string; address?: string; birthPlace?: string; citizenship?: string; marital?: string };
  number?: string;
  date?: string;
  clientDraftKey?: string;
  type: DocumentType;
  departmentId: string;
  personId: string;
  subject?: string;
  amount?: number;
  used?: number;
  startDate?: string | null;
  endDate?: string | null;
  destination?: string;
  comment?: string;
  data?: Record<string, unknown>;
  status?: string;
  stage?: number;
  lines?: CreateDocumentLineDto[];
  attachments?: CreateDocumentAttachmentDto[];
}

export interface AdvanceDocumentDto {
  role: string;
  user: string;
  date: string;
  action: string;
}

export interface RejectDocumentDto {
  reason: string;
  decision?: 'return' | 'reject';
}

export interface SubmissionIssue { code: string; field: string; message: string }
export interface DocumentApprover { id: string; name: string; role: string; managedOrganization?: { name: string } | null; firstForDepartmentIds?: string[]; higherThanIds?: string[]; person?: { departmentId: string | null; department?: {name:string} | null } | null }
export interface SubmissionCheck { ready: boolean; issues: SubmissionIssue[]; checkedAt: string; documentUpdatedAt: string; route: { id: string; name: string }[] }

export const documentsApi = {
  hireCandidates: () => api.get<{ id: string; name: string; position: string | null; departmentId: string | null; department: { name: string } | null; documents: { id: string; status: string }[] }[]>('/documents/hire-candidates').then(res => res.data),
  hireProfile: (personId: string) => api.get<Record<string, string | null> | null>(`/documents/hire-profile/${personId}`).then(res => res.data),
  createPersonnelOrder: (id: string) => api.post<Document>(`/documents/${id}/personnel-order`).then(res => res.data),
  draftByKey: (key: string) => api.get<Pick<Document, 'id' | 'authorId' | 'type' | 'status' | 'updatedAt'> | null>(`/documents/draft-key/${key}`).then(res => res.data),
  preflight: (id: string, approverId?: string, secondApproverId?: string, signal?: AbortSignal) => api.post<SubmissionCheck>(`/documents/${id}/preflight`, { approverId: approverId || undefined, secondApproverId: secondApproverId || undefined }, { signal }).then(res => res.data),
  approvers: () => api.get<DocumentApprover[]>('/documents/approvers').then(res => res.data),
  submit: (id: string, approverId?: string, secondApproverId?: string) => api.post<Document>(`/documents/${id}/submit`, { approverId, secondApproverId }).then(res => res.data),
  signing: (id: string) => api.get<{ content: string; hash: string; fileName: string; cms?: string | null; verificationConfigured: boolean; verificationToken?: string; testSigningAvailable?: boolean }>(`/documents/${id}/signing`).then(res => res.data),
  sign: (id: string, cms: string, hash: string) => api.post<Document>(`/documents/${id}/sign`, { cms: normalizeCms(cms), hash }).then(res => res.data),
  testSign: (id: string, hash: string) => api.post<Document>(`/documents/${id}/test-sign`, { hash }).then(res => res.data),
  getAll: (filters?: { type?: string; departmentId?: string; status?: string; analytics?: boolean }) =>
    api.get<Document[]>('/documents', { params: filters }).then((res) => res.data),
  getById: (id: string) => api.get<Document>(`/documents/${id}`).then((res) => res.data),
  create: (data: CreateDocumentDto) => api.post<Document>('/documents', data).then((res) => res.data),
  update: (id: string, data: Partial<CreateDocumentDto> & { expectedUpdatedAt?: string }) =>
    api.patch<Document>(`/documents/${id}`, data).then((res) => res.data),
  delete: (id: string) => api.delete(`/documents/${id}`).then((res) => res.data),
  advance: (id: string, data: AdvanceDocumentDto) =>
    api.post<Document>(`/documents/${id}/advance`, data).then((res) => res.data),
  reject: (id: string, data: RejectDocumentDto) =>
    api.post<Document>(`/documents/${id}/reject`, data).then((res) => res.data),
};
