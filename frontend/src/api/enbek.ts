import { api } from './axios';

interface EnbekRequest {
  requestId: string;
  xml: string;
}

export interface EnbekImportResult {
  created: number;
  updated: number;
  contracts: number;
  skipped: number;
  inactive: number;
}

export const enbekApi = {
  prepareEnrollment: (organizationId: string) =>
    api.post<EnbekRequest>('/people/enbek/enroll/prepare', { organizationId }).then(res => res.data),
  enroll: (requestId: string, signedXml: string) =>
    api.post<{ enrolled: boolean }>('/people/enbek/enroll', { requestId, signedXml }, { timeout: 55_000 }).then(res => res.data),
  prepareImport: (organizationId: string) =>
    api.post<EnbekRequest>('/people/enbek/import/prepare', { organizationId }).then(res => res.data),
  importContracts: (requestId: string, signedXml: string) =>
    api.post<EnbekImportResult>('/people/enbek/import', { requestId, signedXml }, { timeout: 90_000 }).then(res => res.data),
};
