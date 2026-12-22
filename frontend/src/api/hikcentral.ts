import { api } from './axios';
import type { HikCentralPerson, HikCentralEvent, HikCentralTimesheetRecord } from '../types';

export interface HikCentralConfig {
  enabled: boolean;
  syncMode?: 'openapi' | 'pgsql' | 'bumblebee';
  baseUrl: string;
  apiPath: string;
  authType: 'basic' | 'apikey' | 'none';
  username: string;
  apiKeyHeader: string;
  mockMode: boolean;
  rejectUnauthorized: boolean;
}

export const hikcentralApi = {
  getLiveEvents: () => api.get<LiveSkudFeed>('/hikcentral/live-events', { timeout: 60000 }).then(res => res.data),
  getStoredEvents: () => api.get<LiveSkudFeed>('/timesheet/access-events').then(res => res.data),
  getConfig: () => api.get<HikCentralConfig>('/hikcentral/config').then((res) => res.data),

  getEvents: (startDate?: string, endDate?: string) =>
    api
      .get<{ events: HikCentralEvent[]; count: number }>('/hikcentral/events', {
        params: { startDate, endDate },
      })
      .then((res) => res.data),
  getPersons: () =>
    api
      .get<{ persons: HikCentralPerson[]; count: number }>('/hikcentral/persons')
      .then((res) => ({
        data: res.data,
        count: res.data.count ?? res.data.persons?.length ?? 0,
      })),
  getTimesheet: (startDate?: string, endDate?: string) =>
    api
      .get<{ records: HikCentralTimesheetRecord[]; eventCount: number }>(
        '/hikcentral/timesheet',
        { params: { startDate, endDate } },
      )
      .then((res) => ({
        records: res.data.records ?? [],
      })),

  syncAttendance: (startDate?: string, endDate?: string, mode: 'merge' | 'overwrite' = 'merge') =>
    api
      .post<{
        created: number;
        updated: number;
        skipped: number;
        total: number;
      }>('/hikcentral/sync-attendance', undefined, { params: { startDate, endDate, mode } })
      .then((res) => res.data),

  syncAttendanceFromDb: (
    startDate?: string,
    endDate?: string,
    mode?: 'merge' | 'overwrite',
  ) =>
    api
      .post<{
        created: number;
        updated: number;
        skipped: number;
        total: number;
      }>('/hikcentral/sync-attendance-db', undefined, {
        params: { startDate, endDate, mode },
      })
      .then((res) => res.data),
};

export interface LiveSkudEvent { id: string; time: string; personName: string; device: string; type: 'passage'; detail: string }
export interface LiveSkudFeed { events: LiveSkudEvent[]; checkedAt: string; source: string; doorStateSupported: boolean; stored?: boolean }
