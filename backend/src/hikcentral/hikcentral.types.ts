export interface LiveSkudEvent {
  id: string;
  time: string;
  personName: string;
  device: string;
  type: 'passage';
  detail: string;
}

export interface HikCentralConfig {
  authenticationFailure?: { code?: number; message: string; checkedAt: string };
  enabled: boolean;
  syncMode: 'openapi' | 'pgsql' | 'bumblebee';
  baseUrl: string;
  apiPath: string;
  authType: 'basic' | 'apikey' | 'none';
  username: string;
  password: string;
  apiKey: string;
  apiKeyHeader: string;
  mockMode: boolean;
  rejectUnauthorized: boolean;
  directionMapping: { entry: string[]; exit: string[] };
  autoSyncIntervalMin: number;
  morningFixHour: number;
  attendanceDirectionMode?: 'explicit' | 'alternating';
  pgSync?: {
    enabled?: boolean;
    tableName?: string;
    schema?: string;
    useSameDb?: boolean;
    mapping?: Record<string, string>;
  };
  csvWatcher?: {
    watchPath?: string;
    processedSubdir?: string;
    peopleFilenamePattern?: string;
    timesheetFilenamePattern?: string;
  };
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
  eventTime?: string;
  direction: string;
  deviceName: string;
  department?: string;
}

export interface TimesheetRecord {
  personId: string;
  cardNo: string;
  personName: string;
  date: string;
  arrival: string;
  departure: string;
  breaks: { start: string; end: string; reason: string }[];
  source: string;
}

export interface BumblebeeAttendanceRecord {
  PersonInfo: {
    PersonID: number;
    GivenName: string;
    FamilyName: string;
    FullName: string;
    EmployeeID: string;
    DepartmentID: number;
    DepartmentName: string;
    AttGroupID: number;
    AttGroupName: string;
  };
  Date: string;
  AttendanceBaseInfo?: {
    BeginTime?: string;
    EndTime?: string;
    AttendanceStatus?: number;
  };
  AttendanceDetailInfo?: {
    RecordTime?: Array<{ BeginTime?: string; EndTime?: string }>;
  };
}

export interface BumblebeeTransactionRecord {
  PersonInfo: {
    PersonID: number;
    GivenName: string;
    FamilyName: string;
    FullName: string;
    EmployeeID: string;
    DepartmentID: number;
    DepartmentName: string;
    AttGroupID: number;
    AttGroupName: string;
  };
  SwipeTime: string;
  WeekDay: number;
  SwipeType: number;
  VerifyType: number;
  AttendancePointID: number;
  AttendancePointName: string;
  Processtype: number;
  SourceType: number;
}
