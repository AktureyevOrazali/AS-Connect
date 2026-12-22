import { api } from "./axios";
import type { DocumentType } from './documents';
import { documentTitle } from '../utils/documentSubjects';
export interface DayPlan {
  id: string;
  personId: string;
  date: string;
  isWorking: boolean;
  workStart: string;
  workEnd: string;
  lunchStart: string;
  lunchEnd: string;
  creditHours: number;
  reason: string;
}
export interface CalendarEventDraft {
  title: string;
  day: string;
  startMinute: number;
  endMinute: number;
  predecessorId?: string | null;
}
export interface CalendarEvent extends CalendarEventDraft {
  id: string;
  revision: number;
  predecessorId: string | null;
}

const readCalendarEvent = (event: CalendarEvent): CalendarEvent => ({ ...event, day: event.day.slice(0, 10) });
export type CalendarEventRevision = Pick<CalendarEvent, 'id' | 'revision'>;
type CalendarEventChange = { event: CalendarEvent; shifted: CalendarEvent[] };
export interface Receipt {
  originalName: string;
  fileName: string;
  path: string;
}
export interface ExpenseClaim {
  id: string;
  amount: number | string;
  date: string;
  category: string;
  note: string;
  files: Receipt[];
  state: string;
  claimantName: string;
  reviewerName?: string;
  reason?: string;
  reviewedAt?: string;
  signature?: { signerName: string; verifiedAt: string; simulated?: boolean } | null;
}
export interface ApprovalMetric {
  attempt?: number;
  endedAt?: string;
  documentType?: DocumentType;
  documentData?: Record<string, unknown>;
  documentId: string;
  subject: string;
  department: string;
  userId: string;
  name: string;
  position: number;
  state: string;
  startedAt?: string;
  dueAt?: string;
  signedAt?: string;
  elapsedHours: number | null;
  overdue: boolean;
  current: boolean;
}
export const planningApi = {
  calendarEvents: (period: { week: string } | { month: string }) => api.get<CalendarEvent[]>('/operations/calendar-events', { params: period })
    .then(result => result.data.map(readCalendarEvent)),
  calendarPredecessors: (day: string, eventId?: string) =>
    api.get<CalendarEvent[]>('/operations/calendar-events/preceding', { params: { day, eventId } })
      .then(result => result.data.map(readCalendarEvent)),
  createCalendarEvent: (draft: CalendarEventDraft) => api.post<CalendarEvent>('/operations/calendar-events', draft)
    .then(result => readCalendarEvent(result.data)),
  updateCalendarEvent: (id: string, draft: CalendarEventDraft, revision: number, expectedFollowers?: CalendarEventRevision[]) =>
    api.patch<CalendarEventChange>(`/operations/calendar-events/${id}`, { ...draft, revision, expectedFollowers })
      .then(({ data }) => ({ event: readCalendarEvent(data.event), shifted: data.shifted.map(readCalendarEvent) })),
  deleteCalendarEvent: (id: string, revision: number) =>
    api.delete(`/operations/calendar-events/${id}`, { params: { revision } }),
  myCalendar: (month: string) => api.get<{
    people: { id: string; name: string }[];
    plans: DayPlan[];
    calendar: { personId: string; date: string; isWorking: boolean }[];
    absences: { personId: string; date: string; kind: string }[];
    tasks: { id: string; title: string; dueDate: string; status: string }[];
  }>('/operations/my-calendar', { params: { month } }).then(r => r.data),
  schedules: (month: string) =>
    api
      .get<{
        people: { id: string; name: string; department?: { name: string } }[];
        plans: DayPlan[];
        calendar: { personId: string; date: string; isWorking: boolean }[];
        absences: { personId: string; date: string; kind: string }[];
        canManage: boolean;
      }>("/operations/schedules", { params: { month } })
      .then((r) => r.data),
  saveSchedule: (data: {
    personId: string;
    from: string;
    to: string;
    weekdays: number[];
    workStart: string;
    workEnd: string;
    lunchStart: string;
    lunchEnd: string;
    creditHours: number;
    workOnHolidays: boolean;
    reason: string;
  }) => api.post("/operations/schedules", data).then((r) => r.data),
  metrics: () =>
    api
      .get<{ rows: ApprovalMetric[] }>("/operations/approval-metrics")
      .then((r) => ({ ...r.data, rows: r.data.rows.map(row => ({ ...row, subject: row.documentType ? documentTitle({type:row.documentType,subject:row.subject,data:row.documentData}) : row.subject })) })),
  expenses: (id: string) =>
    api
      .get<{ items: ExpenseClaim[]; canSubmit: boolean; canReview: boolean; canSign: boolean; testSigningAvailable?: boolean }>(
        `/operations/advances/${id}/expenses`,
      )
      .then((r) => r.data),
  submitExpense: (
    id: string,
    data: {
      requestId: string;
      amount: number;
      date: string;
      category: string;
      note: string;
      files: Receipt[];
    },
  ) =>
    api.post(`/operations/advances/${id}/expenses`, {
      ...data,
      files: data.files.map(({ originalName, fileName, path }) => ({ originalName, fileName, path })),
    }).then((r) => r.data),
  rejectExpense: (id: string, reason: string) =>
    api
      .post(`/operations/expenses/${id}/decision`, { state: 'rejected', reason })
      .then((r) => r.data),
  expenseSigning: (id: string, reason: string) => api
    .post<{ content: string; hash: string; testSigningAvailable?: boolean }>(`/operations/expenses/${id}/signing`, { reason })
    .then(r => r.data),
  signExpense: (id: string, data: { reason: string; hash: string; cms: string }) => api
    .post(`/operations/expenses/${id}/sign`, data, { timeout: 70_000 })
    .then(r => r.data),
  testSignExpense: (id: string, data: { reason: string; hash: string }) => api
    .post(`/operations/expenses/${id}/test-sign`, data)
    .then(r => r.data),
  expenseSignature: (id: string) => api
    .get<{ content: string; cms: string }>(`/operations/expenses/${id}/signature`)
    .then(r => r.data),
};
