import { api } from './axios';
import type { TimesheetSettings, TimesheetRecord } from '../types';

export interface CreateTimesheetSettingsDto {
  year: number;
  month: number;
  branchId?: string;
  workDays?: number;
  weekStart?: string;
  schedule?: Record<string, unknown>;
  transfers?: unknown[];
  holidays?: unknown[];
}

export interface CreateTimesheetRecordDto {
  personId: string;
  date: string;
  hours?: number;
  type?: string;
  comment?: string;
}

export const timesheetApi = {
  getSettings: (filters?: { year?: number; month?: number; branchId?: string }) =>
    api.get<TimesheetSettings[]>('/timesheet/settings', { params: filters }).then((res) => res.data),
  createSettings: (data: CreateTimesheetSettingsDto) =>
    api.post<TimesheetSettings>('/timesheet/settings', data).then((res) => res.data),
  updateSettings: (id: string, data: Partial<CreateTimesheetSettingsDto>) =>
    api.patch<TimesheetSettings>(`/timesheet/settings/${id}`, data).then((res) => res.data),
  deleteSettings: (id: string) => api.delete(`/timesheet/settings/${id}`).then((res) => res.data),

  getRecords: (filters?: { personId?: string; start?: string; end?: string }) =>
    api.get<TimesheetRecord[]>('/timesheet/records', { params: filters }).then((res) => res.data),
  createBulkRecords: (records: CreateTimesheetRecordDto[]) =>
    api.post<{ count: number }>('/timesheet/records/bulk', { records }).then((res) => res.data),
  updateRecord: (id: string, data: Partial<CreateTimesheetRecordDto>) =>
    api.patch<TimesheetRecord>(`/timesheet/records/${id}`, data).then((res) => res.data),
  deleteRecord: (id: string) => api.delete(`/timesheet/records/${id}`).then((res) => res.data),
};
