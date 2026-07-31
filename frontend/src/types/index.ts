export type UserRole = 'DIRECTOR' | 'DEPUTY' | 'BRANCH_DIRECTOR' | 'MANAGER' | 'ACCOUNTING' | 'HR' | 'NONE';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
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

export interface Branch {
  id: string;
  legacyId?: string;
  name: string;
  city?: string;
  parentId?: string;
  organizationId: string;
  organization?: Organization;
}

export interface Department {
  id: string;
  legacyId?: string;
  name: string;
  branchId: string;
  branch?: Branch;
}

export interface Person {
  id: string;
  legacyId?: string;
  name: string;
  iin?: string;
  position?: string;
  cardNumber?: string;
  portal: boolean;
  branchId: string;
  branch?: Branch;
  departmentId?: string;
  department?: Department;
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
}

export interface AuthResponse {
  access_token: string;
  user: User;
}

export interface TimesheetSettings {
  id: string;
  year: number;
  month: number;
  branchId?: string;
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
  date: string;
  hours?: number;
  type?: string;
  comment?: string;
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
