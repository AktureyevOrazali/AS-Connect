import type { AttendanceReport } from '../types/attendance';
import { api } from './axios';
import type { TimesheetSettings, TimesheetRecord, TimesheetSummary } from '../types';

export interface BreakInterval {
  exitTime: string;
  entryTime: string;
  durationMin: number;
  lunchOverlapMin: number;
  countedMin: number;
}

export interface BreakDayReport {
  personId: string;
  personName: string;
  departmentName: string;
  date: string;
  intervals: BreakInterval[];
  totalMin: number;
  countedMin: number;
  breakCount: number;
}

export interface BreaksReport {
  year: number;
  month: number;
  days: BreakDayReport[];
  monthTotalMin: number;
  monthCountedMin: number;
}

export interface CreateTimesheetSettingsDto {
  year: number;
  month: number;
  departmentId?: string;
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
  getAttendanceReport: (filters: { year: number; month: number; organizationId?: string; departmentId?: string; personId?: string }) => api.get<AttendanceReport>('/timesheet/attendance-report', { params: filters }).then(res => res.data),
  getDataStatus: () => api.get<{latestDate: string | null; updatedAt: string | null; count: number}>('/timesheet/data-status').then(res => res.data),
  getSettings: (filters?: { year?: number; month?: number; departmentId?: string }) =>
    api.get<TimesheetSettings[]>('/timesheet/settings', { params: filters }).then((res) => res.data),
  getHolidays: (year: number) =>
    api.get<{ date: string; name: string }[]>(`/timesheet/holidays`, { params: { year } }).then((res) => res.data),
  createSettings: (data: CreateTimesheetSettingsDto) =>
    api.post<TimesheetSettings>('/timesheet/settings', data).then((res) => res.data),
  updateSettings: (id: string, data: Partial<CreateTimesheetSettingsDto>) =>
    api.patch<TimesheetSettings>(`/timesheet/settings/${id}`, data).then((res) => res.data),
  deleteSettings: (id: string) => api.delete(`/timesheet/settings/${id}`).then((res) => res.data),

  getRecords: (filters?: { personId?: string; start?: string; end?: string }) =>
    api.get<TimesheetRecord[]>('/timesheet/records', { params: { ...filters, compact: true } }).then((res) => res.data),
  createBulkRecords: (records: CreateTimesheetRecordDto[]) =>
    api.post<{ count: number }>('/timesheet/records/bulk', { records }).then((res) => res.data),
  updateRecord: (id: string, data: Partial<CreateTimesheetRecordDto>) =>
    api.patch<TimesheetRecord>(`/timesheet/records/${id}`, data).then((res) => res.data),
  deleteRecord: (id: string) => api.delete(`/timesheet/records/${id}`).then((res) => res.data),

  getSummary: (filters: {
    year: number;
    month: number;
    organizationId?: string;
    departmentId?: string;
  }) =>
    api
      .get<TimesheetSummary>('/timesheet/summary', { params: filters })
      .then((res) => res.data),

  getBreaksReport: (filters: {
    year: number;
    month: number;
    organizationId?: string;
    departmentId?: string;
    personId?: string;
  }) =>
    api
      .get<BreaksReport>('/timesheet/breaks-report', { params: filters })
      .then((res) => res.data),

  importCsv: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api
      .post<{ created: number; updated: number; errors: string[] }>('/timesheet/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((res) => res.data);
  },
};
