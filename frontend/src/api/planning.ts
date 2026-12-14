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
  signature?: { signerName: string; verifiedAt: string } | null;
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
      .get<{ items: ExpenseClaim[]; canSubmit: boolean; canReview: boolean; canSign: boolean }>(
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
    api.post(`/operations/advances/${id}/expenses`, data).then((r) => r.data),
  rejectExpense: (id: string, reason: string) =>
    api
      .post(`/operations/expenses/${id}/decision`, { state: 'rejected', reason })
      .then((r) => r.data),
  expenseSigning: (id: string, reason: string) => api
    .post<{ content: string; hash: string }>(`/operations/expenses/${id}/signing`, { reason })
    .then(r => r.data),
  signExpense: (id: string, data: { reason: string; hash: string; cms: string }) => api
    .post(`/operations/expenses/${id}/sign`, data, { timeout: 70_000 })
    .then(r => r.data),
  expenseSignature: (id: string) => api
    .get<{ content: string; cms: string }>(`/operations/expenses/${id}/signature`)
    .then(r => r.data),
};
