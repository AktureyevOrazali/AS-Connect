import type { Document } from '../api/documents';

export function tripPeriod(trip: Pick<Document, 'startDate' | 'endDate'>) {
  const start = trip.startDate?.slice(0, 10) || '';
  const end = trip.endDate?.slice(0, 10) || start;
  const valid = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  return valid(start) && valid(end) && end >= start ? { start, end } : null;
}

export function tripCalendarDays(month: string) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const offset = (first.getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, index) => {
    const day = new Date(first);
    day.setUTCDate(1 - offset + index);
    return day.toISOString().slice(0, 10);
  });
}

export function shiftTripMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
