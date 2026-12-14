import type { TimesheetRecord } from '../types';

type Break = { start: string; end: string; reason?: string };
const text = (value: unknown): string => typeof value === 'string' ? value : '';

export function parseTimesheetRecord(record: TimesheetRecord) {
  let details: Record<string, unknown> = {};
  let note = record.comment || '';
  try {
    const parsed: unknown = JSON.parse(note);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      details = parsed as Record<string, unknown>;
      note = text(details.note);
    }
  } catch { /* Plain-text comments are also supported. */ }
  const breaks: Break[] = Array.isArray(details.breaks)
    ? details.breaks.flatMap((item: unknown) => {
      if (!item || typeof item !== 'object') return [];
      const interval = item as Record<string, unknown>;
      const start = text(interval.start);
      const end = text(interval.end);
      return start || end ? [{ start, end, reason: text(interval.reason) }] : [];
    }) : [];
  return {
    id: record.id, personId: record.personId, date: record.date.slice(0, 10),
    hours: record.hours, type: record.type,
    arrival: record.arrival || text(details.arrival),
    departure: record.departure || text(details.departure), breaks, note,
  };
}
