import { api } from './axios';
import type { HikCentralPerson, HikCentralEvent, HikCentralTimesheetRecord } from '../types';

interface HikCentralListResponse<T> {
  data?: { list?: T[]; count?: number };
  code?: string;
  msg?: string;
}

export const hikcentralApi = {
  getEvents: (startDate?: string, endDate?: string) =>
    api
      .get<HikCentralListResponse<HikCentralEvent>>('/hikcentral/events', {
        params: { startDate, endDate },
      })
      .then((res) => res.data),
  getPersons: () =>
    api
      .get<HikCentralListResponse<HikCentralPerson>>('/hikcentral/persons')
      .then((res) => ({
        data: res.data,
        count: res.data.data?.count ?? res.data.data?.list?.length ?? 0,
      })),
  getTimesheet: (startDate?: string, endDate?: string) =>
    api
      .get<{ data?: HikCentralTimesheetRecord[]; code?: string; msg?: string }>(
        '/hikcentral/timesheet',
        { params: { startDate, endDate } },
      )
      .then((res) => ({
        records: res.data.data ?? [],
      })),
};
