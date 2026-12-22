import test from 'node:test';
import assert from 'node:assert/strict';
import { tasksDueInRange, workloadBars } from '../src/utils/benchoWorkload.ts';

test('workload includes upcoming deadlines alongside the existing past window', () => {
  const rows = workloadBars([
    { dueDate: '2026-11-05', status: 'Назначено' },
    { dueDate: '2026-11-17', status: 'Назначено' },
    { dueDate: '2026-11-17', status: 'Выполнено' },
    { dueDate: '2026-11-18', status: 'В работе' },
    { dueDate: '2026-11-19', status: 'Назначено' },
    { dueDate: null, status: 'Назначено' },
    { dueDate: '2026-11-01', status: 'Назначено' },
    { dueDate: '2026-11-26', status: 'Назначено' },
  ], '2026-11-18');
  assert.equal(rows.length, 21);
  assert.equal(rows.findIndex(row => row.current), 13);
  assert.deepEqual(rows[0].vals, [1, 0, 0, 0]);
  assert.deepEqual(rows[12].vals, [1, 0, 1, 0]);
  assert.equal(rows[12].esc, 1);
  assert.deepEqual(rows[13].vals, [0, 1, 0, 0]);
  assert.equal(rows[13].esc, 0);
  assert.deepEqual(rows[14].vals, [1, 0, 0, 0]);
  assert.equal(rows[14].esc, 0);
  assert.equal(rows.flatMap(row => row.vals).reduce((sum, value) => sum + value, 0), 5);
});

test('weekly buckets are contiguous and non-overlapping across months and years', () => {
  const tasks = Array.from({ length: 147 }, (_, i) => ({ dueDate: new Date(Date.UTC(2027, 0, 5 + 49 - i)).toISOString(), status: i % 2 ? 'В работе' : 'Неизвестно' }));
  const rows = workloadBars(tasks, '2027-01-05', true);
  assert.equal(rows.length, 21);
  assert.ok(rows.every(row => row.vals.reduce((a, b) => a + b, 0) === 7));
  assert.equal(rows.flatMap(row => row.vals).reduce((a, b) => a + b, 0), 147);
  assert.equal(rows.reduce((sum, row) => sum + row.esc, 0), 97);
});

test('empty workload stays empty', () => {
  assert.ok(workloadBars([], '2026-11-18').every(row => row.esc === 0 && row.vals.every(value => value === 0)));
});

test('a selected bar gives the exact dates for its task list', () => {
  const tasks = [
    { id: 'current', dueDate: '2026-12-27', status: 'В работе' },
    { id: 'monday', dueDate: '2026-12-28T00:00:00.000Z', status: 'Назначено' },
    { id: 'sunday', dueDate: '2027-01-03', status: 'Выполнено' },
    { id: 'following', dueDate: '2027-01-04', status: 'В работе' },
  ];
  for (const weekly of [false, true]) {
    const bar = workloadBars(tasks, '2026-12-27', weekly).find(row => row.startDate === '2026-12-28');
    assert.equal(bar.endDate, weekly ? '2027-01-03' : '2026-12-28');
    const selected = tasksDueInRange(tasks, bar.startDate, bar.endDate);
    assert.deepEqual(selected.map(task => task.id), weekly ? ['monday', 'sunday'] : ['monday']);
    assert.equal(selected.length, bar.vals.reduce((sum, count) => sum + count, 0));
  }
});
