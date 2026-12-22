export type UserRole = 'ADMIN' | 'DIRECTOR' | 'DEPUTY' | 'BRANCH_DIRECTOR' | 'MANAGER' | 'ACCOUNTING' | 'HR' | 'NONE';

export type PortalPermission = string;

export interface User {
  isDemo?: boolean;
  testWorkflow?: boolean;
  id: string;
  login?: string | null;
  mustChangePassword?: boolean;
  email: string;
  name: string;
  role: UserRole;
  permissions?: PortalPermission[];
  departmentId?: string | null;
  isActive: boolean;
  personId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Organization {
  id: string;
  legacyId?: string;
  name: string;
  bin?: string;
  city?: string;
}

export interface Department {
  id: string;
  legacyId?: string;
  name: string;
  city?: string;
  parentId?: string;
  parent?: Department;
  organizationId: string;
  organization?: Organization;
  children?: Department[];
}

export interface EnbekContract {
  contractId: string;
  organization?: { id: string; name: string };
  data: Partial<Record<'contractNumber' | 'contractDate' | 'beginDate' | 'endDate' | 'establishedPost' | 'workPlace', string>>;
}

export interface ContractEmployment {
  organization: { id: string; name: string };
  positions: string[];
  departments: string[];
}

export interface Person {
  contractEmployments?: ContractEmployment[];
  profileId?: string;
  displayName?: string;
  displayPhoto?: string;
  hireRequired?: boolean;
  id: string;
  legacyId?: string;
  name: string;
  iin?: string;
  birthDate?: string | null;
  position?: string;
  cardNumber?: string;
  photo?: string;
  status?: string;
  portal: boolean;
  departmentId?: string;
  department?: Department;
  user?: { id?: string; role: UserRole; managedOrganizationId?: string | null; isActive?: boolean };
  dossier?: { notes: string | null } | null;
  enbekContracts?: EnbekContract[];
  createdAt: string;
  updatedAt: string;
}

export interface CatalogItem {
  id: string;
  legacyId?: string;
  code: string;
  name: string;
  group?: string;
  limit: number;
}

export interface LoginCredentials {
  email: string;
  password: string;
  demo?: boolean;
}

export interface AuthResponse {
  access_token: string;
  user: User;
}

export interface TimesheetSettings {
  id: string;
  year: number;
  month: number;
  departmentId?: string;
  workDays: number;
  weekStart: string;
  schedule: Record<string, unknown>;
  transfers: unknown[];
  holidays: unknown[];
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleDay {
  isWorking: boolean;
  hours: number;
}

export interface TimesheetRecord {
  id: string;
  personId: string;
  departmentId?: string;
  date: string;
  arrival?: string;
  departure?: string;
  breaks?: number;
  hours?: number;
  type?: string;
  comment?: string;
  source?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimesheetRecordDetails {
  arrival?: string;
  departure?: string;
  breaks: { start: string; end: string; reason?: string }[];
  note?: string;
}

export interface HikCentralPerson {
  personId: string;
  iin?: string;
  cardNo: string;
  personName: string;
  department: string;
  photo: string;
}

export interface HikCentralEvent {
  personName: string;
  personId: string;
  cardNo: string;
  date: string;
  time: string;
  direction: string;
  deviceName: string;
}

export interface HikCentralTimesheetRecord {
  personId: string;
  cardNo: string;
  personName: string;
  date: string;
  arrival: string;
  departure: string;
  breaks: { start: string; end: string; reason: string }[];
  source: string;
}

export interface TimesheetDayInfo {
  absence?: string;
  hours: number;
  actualHours: number;
  type?: string;
  isWorking: boolean;
  isHoliday: boolean;
  isWeekend: boolean;
}

export interface TimesheetSummaryNode {
  id: string;
  name: string;
  type: 'organization' | 'department' | 'person';
  totalDays: number;
  totalHours: number;
  normHours: number;
  days: Record<string, TimesheetDayInfo>;
  children: TimesheetSummaryNode[];
}

export interface TimesheetSummary {
  year: number;
  month: number;
  organizations: TimesheetSummaryNode[];
}

export interface Meeting {
  id: string;
  legacyId?: string;
  number: string;
  date: string;
  place: string;
  subject: string;
  status: string;
  participants: string[];
  agenda?: Record<string, unknown>[];
  departmentId?: string;
  department?: Department;
  chairId: string;
  chair?: User;
  secretaryId: string;
  secretary?: User;
  createdAt: string;
  updatedAt: string;
}

export interface News {
  id: string;
  legacyId?: string;
  title: string;
  date: string;
  type: string;
  text: string;
  createdAt: string;
  updatedAt: string;
}

export type TaskAttachment = { id: string; name: string; size: number };
export type TaskSubtask = { id: string; title: string; status: string };

export interface GlobalTask {
  creatorId?: string | null;
  selfAssigned?: boolean;
  id: string;
  legacyId?: string;
  title: string;
  dueDate?: string;
  priority: string;
  owners: string;
  text: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  creator?: { id: string; name: string } | null;
  attachments?: TaskAttachment[];
  selfSubtasks?: TaskSubtask[];
  assignments?: {
    id: string;
    personId: string;
    status: string;
    startedAt?: string | null;
    completedAt?: string | null;
    person: { id: string; name: string };
    subtasks?: TaskSubtask[];
  }[];
}
