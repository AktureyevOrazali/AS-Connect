import { timeMinutes, type AttendanceAnalysis } from './attendance.util';

export const TIMESHEET_DAILY_HOURS = 7;

/** Administrative credit, independent of measured lunch and intermediate exits. */
export function creditedHours(
  arrival?: string | null,
  departure?: string | null,
  plan?: {
    workStart: string;
    workEnd: string;
    creditHours: number;
    isWorking?: boolean;
  },
): number | undefined {
  const start = arrival ? timeMinutes(arrival) : null;
  const end = departure ? timeMinutes(departure) : null;
  if (start === null || end === null || end <= start) return undefined;
  const missedMinutes =
    Math.max(0, start - (plan ? timeMinutes(plan.workStart)! : 540)) +
    Math.max(0, (plan ? timeMinutes(plan.workEnd)! : 1080) - end);
  return Math.max(
    0,
    (plan
      ? plan.isWorking === false
        ? 0
        : plan.creditHours
      : TIMESHEET_DAILY_HOURS) -
      missedMinutes / 60,
  );
}

export function attendanceCredit(
  analysis: AttendanceAnalysis,
  plan?: {
    workStart: string;
    workEnd: string;
    creditHours: number;
    isWorking?: boolean;
  },
): number | undefined {
  // An open final entry must never be mistaken for a completed day.
  if (
    analysis.status !== 'complete' ||
    analysis.events.at(-1)?.direction !== 'exit'
  )
    return undefined;
  return creditedHours(analysis.firstEntry, analysis.lastExit, plan);
}

export function normalizeSchedule(
  schedule: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(schedule).map(([key, value]) => {
      if (!value || typeof value !== 'object' || !('isWorking' in value))
        return [key, value];
      return [
        key,
        { ...value, hours: value.isWorking ? TIMESHEET_DAILY_HOURS : 0 },
      ];
    }),
  );
}
