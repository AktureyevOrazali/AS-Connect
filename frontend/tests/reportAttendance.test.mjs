import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAttendanceReport,
  reportPercent,
} from '../src/utils/reportAttendance.ts';

const day = (date, extra = {}) => ({
  date,
  personId: 'one',
  personName: 'Сотрудник',
  organizationId: 'org',
  organizationName: 'Компания',
  departmentId: 'dept',
  departmentName: 'Отдел',
  isWorking: true,
  firstEntry: '09:10',
  lastExit: '17:50',
  lateMin: 10,
  earlyLeaveMin: 10,
  status: 'complete',
  events: [{ time: '09:10', direction: 'entry' }],
  flags: [],
  ...extra,
});

test('limits data to completed dates and source coverage, without inventing zeroes', () => {
  const r = buildAttendanceReport(
    [
      day('2026-10-01'),
      day('2026-10-14'),
      day('2026-10-15'),
      day('2026-10-20'),
    ],
    '2026-10',
    '2026-10-20',
    '2026-10-14',
  );
  assert.equal(r.days.length, 2);
  assert.equal(r.employeeCount, 1);
  assert.equal(r.through, '2026-10-14');
  assert.equal(r.trend[1].loaded, false);
  assert.equal(r.trend[14].loaded, false);
});
test('distinguishes incomplete passes from early departure and excludes non-working days', () => {
  const r = buildAttendanceReport(
    [
      day('2026-10-01'),
      day('2026-10-02', { status: 'review', lastExit: null }),
      day('2026-10-03', { isWorking: false }),
      day('2026-10-04', { firstEntry: null }),
      day('2026-10-05', { events: [] }),
    ],
    '2026-10',
    '2026-10-20',
  );
  assert.equal(r.days.length, 4);
  assert.equal(r.late.length, 2);
  assert.equal(r.early.length, 2);
  assert.equal(r.unclosed.length, 1);
  assert.equal(r.groups[0].lateBase, 2);
  assert.equal(r.groups[0].earlyBase, 2);
});
test('does not merge same-named departments from different organizations', () => {
  const r = buildAttendanceReport(
    [
      day('2026-10-01'),
      day('2026-10-01', {
        organizationId: 'other',
        departmentId: 'other-dept',
        personId: 'two',
      }),
    ],
    '2026-10',
    '2026-10-20',
  );
  assert.equal(r.groups.length, 2);
  assert.equal(r.employeeCount, 2);
});
test('excludes current day without a source date and handles leap months and empty denominators', () => {
  const r = buildAttendanceReport(
    [day('2024-02-28'), day('2024-02-29')],
    '2024-02',
    '2024-02-29',
  );
  assert.equal(r.days.length, 1);
  assert.equal(r.trend.length, 29);
  assert.equal(reportPercent(0, 0), null);
  assert.equal(
    buildAttendanceReport([], '2026-11', '2026-10-20').days.length,
    0,
  );
});

test('does not treat unknown timing calculations as on-time days in percentage denominators', () => {
  const r = buildAttendanceReport([day('2026-10-01'), day('2026-10-02', { lateMin: null, earlyLeaveMin: null })], '2026-10', '2026-10-20');
  assert.equal(r.groups[0].lateBase, 1);
  assert.equal(r.groups[0].earlyBase, 1);
  assert.equal(r.groups[0].lateRate, 100);
});
