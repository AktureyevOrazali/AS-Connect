export interface AttendanceEvent { time: string; direction: 'entry' | 'exit' | 'unknown'; device?: string }
export interface AttendanceFlag { code: string; label: string; severity: 'info' | 'warning' | 'critical' }
export interface AttendanceDay {
  reviewed?: boolean;
  absence?: string;
  plan?: { workStart: string; workEnd: string; lunchStart: string; lunchEnd: string; creditHours: number; isWorking: boolean };
  departmentId?: string | null; organizationId?: string | null;
  personId: string; personName: string; departmentName: string; organizationName: string; date: string;
  directionMode: 'explicit' | 'alternating'; isWorking: boolean;
  firstEntry: string | null; lastExit: string | null; firstPass: string | null; lastPass: string | null;
  presenceMin: number | null; workedMin: number | null; lunchMin: number | null; breakMin: number | null; lunchExcessMin: number | null;
  lateMin: number | null; earlyLeaveMin: number | null; overtimeMin: number | null;
  status: 'complete' | 'in_progress' | 'review' | 'no_events'; events: AttendanceEvent[];
  intervals: { exitTime: string; entryTime: string; durationMin: number; lunchMin: number; earlyLunchMin?: number; breakMin: number; lunchExcessMin: number; kind: 'lunch' | 'early_lunch' | 'break' | 'outside'; ongoing?: boolean }[];
  flags: AttendanceFlag[];
}
export interface AttendanceReport {
  year: number; month: number; directionMode: 'explicit' | 'alternating';
  policy: { workStart: string; workEnd: string; earlyLunchStart?: string; lunchStart: string; lunchEnd: string; expectedWorkMin: number; criticalDelayMin: number; criticalBreakMin: number; timeZone: string };
  days: AttendanceDay[];
}
