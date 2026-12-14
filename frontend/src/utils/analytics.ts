import type { Document } from '../api/documents';
import type { AttendanceDay } from '../types/attendance';

export const portalDate = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Qyzylorda' }).format(date);
export const awaitingSignature = (doc: Document) => doc.status === 'На подпись' && !doc.rejected;
export const waitingDays = (doc: Document) => doc.submittedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(doc.submittedAt)) / 86400000)) : 0;
export const signedDocument = (doc: Document) => doc.status === 'Подписан' && !!doc.signing?.verifiedAt;

export function attendanceInsights(input: AttendanceDay[]) {
  const today = portalDate();
  const days = input.filter(day => day.date <= today);
  const completed = days.filter(day => day.status === 'complete');
  const review = days.filter(day => !day.reviewed && (day.status === 'review' || day.flags.some(flag => flag.severity === 'critical')));
  const reviewSet = new Set(review);
  const late = days.filter(day => (day.lateMin || 0) > 0);
  const totalLateMin = late.reduce((sum, day) => sum + (day.lateMin || 0), 0);
  const groups = new Map<string, { departmentId?: string; name: string; days: number; completed: number; review: number; late: number; lateMin: number; workedMin: number }>();
  for (const day of days) {
    const key = day.departmentId || `${day.organizationName}/${day.departmentName}`;
    const group = groups.get(key) || { departmentId: day.departmentId || undefined, name: `${day.organizationName} · ${day.departmentName}`, days: 0, completed: 0, review: 0, late: 0, lateMin: 0, workedMin: 0 };
    group.days++; if (day.status === 'complete') { group.completed++; group.workedMin += day.workedMin || 0; }
    if (reviewSet.has(day)) group.review++;
    if ((day.lateMin || 0) > 0) { group.late++; group.lateMin += day.lateMin || 0; }
    groups.set(key, group);
  }
  return { days, completed, review, late, totalLateMin, workedMin: completed.reduce((sum, day) => sum + (day.workedMin || 0), 0), today: days.filter(day => day.date === today), groups: [...groups.values()].sort((a, b) => b.review - a.review || b.lateMin - a.lateMin) };
}
