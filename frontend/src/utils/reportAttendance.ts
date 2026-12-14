import type { AttendanceDay } from '../types/attendance';

export type ReportMetric = 'all' | 'people' | 'late' | 'early' | 'unclosed';
export const reportGroupKey = (d: AttendanceDay) =>
  `${d.organizationId || d.organizationName}/${d.departmentId || d.departmentName}`;
export const isLateDay = (d: AttendanceDay) =>
  d.isWorking && !!d.firstEntry && (d.lateMin ?? 0) > 0;
export const isEarlyDay = (d: AttendanceDay) =>
  d.isWorking &&
  d.status === 'complete' &&
  !!d.lastExit &&
  (d.earlyLeaveMin ?? 0) > 0;
export const isUnclosedDay = (d: AttendanceDay) =>
  d.status === 'review' || d.status === 'in_progress';
export const matchesReportMetric = (d: AttendanceDay, m: ReportMetric) =>
  m === 'late'
    ? isLateDay(d)
    : m === 'early'
      ? isEarlyDay(d)
      : m === 'unclosed'
        ? isUnclosedDay(d)
        : true;
export const reportPercent = (n: number, base: number) =>
  base ? Math.round((n / base) * 1000) / 10 : null;

export function buildAttendanceReport(
  input: AttendanceDay[],
  month: string,
  today: string,
  sourceDate?: string | null,
) {
  const yesterday = new Date(`${today}T00:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const monthDays = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0),
  ).getUTCDate();
  const monthEnd = `${month}-${String(monthDays).padStart(2, '0')}`;
  const expectedThrough = [
    yesterday.toISOString().slice(0, 10),
    monthEnd,
  ].sort()[0];
  const observed = input.filter(
    (d) =>
      d.date.startsWith(month) &&
      d.date <= expectedThrough &&
      d.events.length > 0,
  );
  const lastObservedDay =
    observed
      .map((d) => d.date)
      .sort()
      .at(-1) || null;
  const through = [
    expectedThrough,
    sourceDate?.slice(0, 10) || lastObservedDay || expectedThrough,
  ].sort()[0];
  const days = observed.filter((d) => d.date <= through);
  const late = days.filter(isLateDay),
    early = days.filter(isEarlyDay),
    unclosed = days.filter(isUnclosedDay);
  const groupsMap = new Map<string, AttendanceDay[]>();
  for (const d of days) {
    const key = reportGroupKey(d);
    const rows = groupsMap.get(key) || [];
    rows.push(d);
    groupsMap.set(key, rows);
  }
  const groups = [...groupsMap]
    .map(([key, rows]) => {
      const late = rows.filter(isLateDay).length,
        early = rows.filter(isEarlyDay).length;
      const lateBase = rows.filter((d) => d.isWorking && !!d.firstEntry && d.lateMin != null).length;
      const earlyBase = rows.filter(
        (d) => d.isWorking && d.status === 'complete' && !!d.lastExit && d.earlyLeaveMin != null,
      ).length;
      return {
        key,
        name: rows[0].departmentName || 'Без подразделения',
        organization: rows[0].organizationName || 'Без организации',
        employees: new Set(rows.map((d) => d.personId)).size,
        days: rows.length,
        late,
        early,
        unclosed: rows.filter(isUnclosedDay).length,
        lateBase,
        earlyBase,
        lateRate: reportPercent(late, lateBase),
        earlyRate: reportPercent(early, earlyBase),
      };
    })
    .sort(
      (a, b) =>
        b.late - a.late ||
        b.unclosed - a.unclosed ||
        a.name.localeCompare(b.name, 'ru'),
    );
  const trend = Array.from({ length: monthDays }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`,
      rows = days.filter((d) => d.date === date);
    return {
      date,
      loaded: !!rows.length,
      finished: date <= through,
      late: rows.filter(isLateDay).length,
      early: rows.filter(isEarlyDay).length,
      days: rows.length,
    };
  });
  return {
    days,
    late,
    early,
    unclosed,
    groups,
    trend,
    through,
    expectedThrough,
    lastObservedDay,
    employeeCount: new Set(days.map((d) => d.personId)).size,
    lateMinutes: late.reduce((s, d) => s + (d.lateMin || 0), 0),
    earlyMinutes: early.reduce((s, d) => s + (d.earlyLeaveMin || 0), 0),
  };
}
