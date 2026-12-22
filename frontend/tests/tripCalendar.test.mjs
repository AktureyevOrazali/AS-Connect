import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarMonthDays, shiftCalendarMonth } from '../src/utils/calendarMonth.ts';
import { tripPeriod } from '../src/utils/tripCalendar.ts';

test('calendar uses full Monday–Sunday weeks and includes leap day', () => {
  const days = calendarMonthDays('2024-02');
  assert.equal(days[0], '2024-01-29');
  assert.equal(days.at(-1), '2024-03-03');
  assert.equal(days.length % 7, 0);
  assert.ok(days.includes('2024-02-29'));
  assert.equal(new Set(days).size, days.length);
});

test('month navigation crosses year boundaries', () => {
  assert.equal(shiftCalendarMonth('2026-12', 1), '2027-01');
  assert.equal(shiftCalendarMonth('2026-01', -1), '2025-12');
});

test('trip periods preserve date ranges and reject invalid dates', () => {
  assert.deepEqual(tripPeriod({ startDate: '2026-10-30T00:00:00.000Z', endDate: '2026-11-03T00:00:00.000Z' }), { start: '2026-10-30', end: '2026-11-03' });
  assert.deepEqual(tripPeriod({ startDate: '2026-11-03' }), { start: '2026-11-03', end: '2026-11-03' });
  assert.equal(tripPeriod({}), null);
  assert.equal(tripPeriod({ startDate: '2026-11-04', endDate: '2026-11-03' }), null);
  assert.equal(tripPeriod({ startDate: '2026-02-31' }), null);
});
