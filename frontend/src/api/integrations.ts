import { api } from './axios';

export interface CsvWatcherConfig {
  enabled?: boolean;
  watchPath?: string;
  intervalMs?: number;
  processedSubdir?: string;
  peopleFilenamePattern?: string;
  timesheetFilenamePattern?: string;
}

export interface PgSyncConfig {
  enabled?: boolean;
  tableName?: string;
  schema?: string;
  useSameDb?: boolean;
  host?: string;
  port?: number;
  database?: string;
  username?: string;
  password?: string;
  mapping?: Record<string, string>;
}

export interface IntegrationConfig {
  authenticationFailure?: { code?: number; message: string; checkedAt: string };
  syncMode?: 'openapi' | 'pgsql' | 'bumblebee';
  baseUrl?: string;
  apiPath?: string;
  authType?: 'basic' | 'apikey' | 'none';
  username?: string;
  password?: string;
  apiKey?: string;
  apiKeyHeader?: string;
  rejectUnauthorized?: boolean;
  directionEntry?: string[];
  directionExit?: string[];
  autoSyncIntervalMin?: number;
  morningFixHour?: number;
  csvWatcher?: CsvWatcherConfig;
  pgSync?: PgSyncConfig;
}

export interface Integration {
  id: string;
  type: string;
  enabled: boolean;
  mockMode: boolean;
  config: IntegrationConfig;
  createdAt: string;
  updatedAt: string;
}

export interface IntegrationStatus {
  type: string;
  enabled: boolean;
  mockMode: boolean;
  reachable: boolean;
  message: string;
}

export interface UpsertIntegrationDto {
  enabled?: boolean;
  mockMode?: boolean;
  config?: IntegrationConfig;
}

export const integrationsApi = {
  getAll: () => api.get<Integration[]>('/integrations').then((res) => res.data),
  getByType: (type: string) =>
    api.get<Integration | null>(`/integrations/${type}`).then((res) => res.data),
  upsert: (type: string, data: UpsertIntegrationDto) =>
    api.put<Integration>(`/integrations/${type}`, data).then((res) => res.data),
  test: (type: string, data?: { enabled?: boolean; mockMode?: boolean; config?: IntegrationConfig }) =>
    api.post<IntegrationStatus>(`/integrations/${type}/test`, data).then((res) => res.data),
  scanCsv: (type: string) =>
    api.post<{ message: string }>(`/integrations/${type}/scan-csv`).then((res) => res.data),
  scanCsvNow: (type: string) =>
    api.post<{ scanned: number; processed: number; errors: number; message: string }>(`/integrations/${type}/scan-csv-now`).then((res) => res.data),
  enqueueCsvScan: (type: string) => api.post<{ jobId: string | null; message: string }>(`/integrations/${type}/csv-jobs`).then(res => res.data),
  csvJob: (id: string) => api.get<{ state: string; result?: { message: string }; message?: string }>(`/integrations/csv-jobs/${id}`).then(res => res.data),
};
