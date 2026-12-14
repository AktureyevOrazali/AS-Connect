import { api } from "./axios";
import type { Document, DocumentType } from "./documents";
import type { AttendanceDay, AttendanceReport } from "../types/attendance";
import type { TimesheetSummary, Person, GlobalTask } from "../types";
import type { Vacation } from "./vacations";
export interface AttentionItem {
  id: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
  priority: number;
  date: string;
  dueAt?: string;
  dueKind?: 'day' | 'instant';
  actionLabel?: string;
  overdue?: boolean;
  dueToday?: boolean;
}
export interface NotificationItem extends AttentionItem {
  read: boolean;
}
export interface ReviewDay extends AttendanceDay {
  hash: string;
  hours: number | null;
  needsReview: boolean;
  reviewed: boolean;
  review?: { reason: string; at: string; by: string } | null;
}
export interface ReviewReport extends Omit<AttendanceReport, "days"> {
  days: ReviewDay[];
  canReview: boolean;
  effectiveDepartmentId?: string;
}
export interface Closure {
  key: string;
  year: number;
  month: number;
  departmentId?: string;
  status: string;
  revision: number;
  hash: string;
  closedBy: string;
  closedByName: string;
  closedAt: string;
  snapshot: { summary: TimesheetSummary; attendance: ReviewDay[] };
  versions: {
    revision: number;
    hash: string;
    reason: string;
    actorId: string;
    createdAt: string;
  }[];
}
export interface AdvanceEntry {
  id: string;
  kind: string;
  amount: string | number;
  date: string;
  note: string;
  createdBy: string;
  createdByName: string;
  attachmentId?: string;
  createdAt: string;
}
export interface AdvanceLedger {
  document: Document;
  entries: AdvanceEntry[];
  issued: number;
  expenses: number;
  returned: number;
  balance: number;
  overdue: boolean;
  canManage: boolean;
}
export interface ApprovalRule {
  stepDays?: number[];
  id: string;
  name: string;
  documentType: DocumentType;
  departmentId?: string;
  minAmount: string | number;
  approverIds: string[];
  active: boolean;
}
export type WorkOverview =
  | { kind: 'unassigned' }
  | {
    kind: 'team';
    scope: 'department' | 'organization' | 'company';
    name: string;
    employees: number;
    onLeave: number;
    pending: number;
    signed: number;
    tasks: { active: number; overdue: number; completed: number };
    nextTasks: { id: string; title: string; dueDate: string; owners: string }[];
  }
  | { kind: 'hr'; onLeave: number; vacationOrders: number; awaitingOrder: number; pending: number; signed: number }
  | { kind: 'finance'; pending: number; posted: number; postedAmount: number; issued: number; expenses: number; returned: number; balance: number };

export const operationsApi = {
  workOverview: (month: string) => api.get<WorkOverview>('/operations/work-overview', { params: { month } }).then(r => r.data),
  attention: () =>
    api
      .get<{ items: AttentionItem[]; checkedAt: string }>(
        "/operations/attention",
      )
      .then((r) => r.data),
  notifications: () =>
    api
      .get<NotificationItem[]>("/operations/notifications")
      .then((r) => r.data),
  readNotification: (id: string) =>
    api
      .post(`/operations/notifications/${encodeURIComponent(id)}/read`)
      .then((r) => r.data),
  reviews: (month: string, departmentId?: string) =>
    api
      .get<ReviewReport>("/operations/reviews", {
        params: { month, departmentId },
      })
      .then((r) => r.data),
  review: (data: {
    personId: string;
    date: string;
    hash: string;
    reason: string;
    hours?: number;
  }) => api.post("/operations/reviews", data).then((r) => r.data),
  closures: () =>
    api.get<Closure[]>("/operations/closures").then((r) => r.data),
  closureVersion: (key: string, revision: number) =>
    api
      .get<Closure>(
        `/operations/closures/${encodeURIComponent(key)}/versions/${revision}`,
      )
      .then((r) => r.data),
  close: (data: { year: number; month: number; departmentId?: string }) =>
    api.post("/operations/closures", data).then((r) => r.data),
  reopen: (key: string, reason: string) =>
    api
      .post(`/operations/closures/${encodeURIComponent(key)}/reopen`, {
        reason,
      })
      .then((r) => r.data),
  advances: () =>
    api.get<AdvanceLedger[]>("/operations/advances").then((r) => r.data),
  advanceAnalytics: () => api.get<AdvanceLedger[]>('/operations/advances', { params: { analytics: true } }).then(r => r.data),
  entry: (
    id: string,
    data: {
      kind: string;
      amount: number;
      date: string;
      note: string;
      requestId: string;
      attachmentId?: string;
    },
  ) => api.post(`/operations/advances/${id}/entries`, data).then((r) => r.data),
  rules: () =>
    api.get<ApprovalRule[]>("/operations/approval-rules").then((r) => r.data),
  saveRule: (
    data: Omit<ApprovalRule, "id" | "minAmount"> & { minAmount: number; id?: string },
  ) => api.post("/operations/approval-rules", data).then((r) => r.data),
  disableRule: (id: string) =>
    api.post(`/operations/approval-rules/${id}/disable`).then((r) => r.data),
  employee: (id: string) =>
    api
      .get<{
        person: Person;
        documents: Document[];
        vacations: Vacation[];
        advances: AdvanceLedger[];
        tasks: GlobalTask[];
      }>(`/operations/employees/${id}`)
      .then((r) => r.data),
};
