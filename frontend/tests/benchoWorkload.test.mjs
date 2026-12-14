import test from 'node:test';
import assert from 'node:assert/strict';
import { workloadBars } from '../src/utils/benchoWorkload.ts';

test('workload counts deadlines, excludes missing/future dates and separates overdue tasks', () => {
  const rows = workloadBars([
    { dueDate: '2026-11-17', status: 'Назначено' },
    { dueDate: '2026-11-17', status: 'Выполнено' },
    { dueDate: '2026-11-18', status: 'В работе' },
    { dueDate: '2026-11-19', status: 'Назначено' },
    { dueDate: null, status: 'Назначено' },
    { dueDate: '2026-11-01', status: 'Назначено' },
  ], '2026-11-18');
  assert.equal(rows.length, 14);
  assert.deepEqual(rows.at(-2).vals, [1, 0, 1, 0]);
  assert.equal(rows.at(-2).esc, 1);
  assert.deepEqual(rows.at(-1).vals, [0, 1, 0, 0]);
  assert.equal(rows.at(-1).esc, 0);
  assert.equal(rows.flatMap(row => row.vals).reduce((sum, value) => sum + value, 0), 3);
});

test('weekly buckets are contiguous and non-overlapping across months and years', () => {
  const tasks = Array.from({ length: 98 }, (_, i) => ({ dueDate: new Date(Date.UTC(2027, 0, 5 - i)).toISOString(), status: i % 2 ? 'В работе' : 'Неизвестно' }));
  const rows = workloadBars(tasks, '2027-01-05', true);
  assert.equal(rows.length, 14);
  assert.ok(rows.every(row => row.vals.reduce((a, b) => a + b, 0) === 7));
  assert.equal(rows.flatMap(row => row.vals).reduce((a, b) => a + b, 0), 98);
  assert.equal(rows.reduce((sum, row) => sum + row.esc, 0), 97);
});

test('empty workload stays empty', () => {
  assert.ok(workloadBars([], '2026-11-18').every(row => row.esc === 0 && row.vals.every(value => value === 0)));
});
