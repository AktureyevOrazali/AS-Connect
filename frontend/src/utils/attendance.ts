import type { AttendanceDay } from '../types/attendance';
export type AttendanceFilter = 'all' | 'deviations' | 'critical' | 'review';
export const attendanceIsCritical = (day: AttendanceDay) => day.flags.some(flag => flag.severity === 'critical');
export const attendanceNeedsReview = (day: AttendanceDay) => day.status === 'review' || day.status === 'no_events';
export const attendanceHasDeviations = (day: AttendanceDay) => day.flags.some(flag => ['late', 'early_leave', 'long_lunch', 'long_breaks'].includes(flag.code));
export function filterAttendanceDays(days: AttendanceDay[], search = '', filter: AttendanceFilter = 'all') {
  const term = search.trim().toLocaleLowerCase('ru');
  return days.filter(day => `${day.personName} ${day.departmentName} ${day.organizationName}`.toLocaleLowerCase('ru').includes(term) && (filter === 'all' || (filter === 'critical' ? attendanceIsCritical(day) : filter === 'review' ? attendanceNeedsReview(day) : attendanceHasDeviations(day))));
}

export function sumAttendanceDays(days: AttendanceDay[]) {
  return days.reduce((sum, day) => ({ worked: sum.worked + (day.workedMin ?? 0), lunch: sum.lunch + (day.lunchMin ?? 0), breaks: sum.breaks + (day.breakMin ?? 0), late: sum.late + ((day.lateMin ?? 0) > 0 ? (day.lateMin ?? 0) : 0), early: sum.early + (day.earlyLeaveMin ?? 0), valid: sum.valid + (day.workedMin !== null ? 1 : 0) }), { worked: 0, lunch: 0, breaks: 0, late: 0, early: 0, valid: 0 });
}

export interface AttendanceGroup {
  key: string; name: string; kind: 'organization' | 'department' | 'person';
  days: AttendanceDay[]; children: AttendanceGroup[];
}
/** Stable identity prevents different people or departments with equal names merging. */
export function groupAttendanceDays(days: AttendanceDay[]): AttendanceGroup[] {
  const root = new Map<string, AttendanceGroup>();
  const departments = new Map<string, AttendanceGroup>();
  const people = new Map<string, AttendanceGroup>();
  for (const day of days) {
    const orgKey = `organization:${day.organizationId ?? day.organizationName}`;
    let org = root.get(orgKey);
    if (!org) { org = { key: orgKey, name: day.organizationName, kind: 'organization', days: [], children: [] }; root.set(orgKey, org); }
    const deptKey = `${orgKey}:department:${day.departmentId ?? day.departmentName}`;
    let dept = departments.get(deptKey);
    if (!dept) { dept = { key: deptKey, name: day.departmentName, kind: 'department', days: [], children: [] }; departments.set(deptKey, dept); org.children.push(dept); }
    const personKey = `${deptKey}:person:${day.personId}`;
    let person = people.get(personKey);
    if (!person) { person = { key: personKey, name: day.personName, kind: 'person', days: [], children: [] }; people.set(personKey, person); dept.children.push(person); }
    org.days.push(day); dept.days.push(day); person.days.push(day);
  }
  const sort = (groups: AttendanceGroup[]) => {
    groups.sort((a,b) => a.name.localeCompare(b.name, 'ru'));
    for (const group of groups) { group.days.sort((a,b) => a.date.localeCompare(b.date)); sort(group.children); }
  };
  const groups = [...root.values()]; sort(groups); return groups;
}
