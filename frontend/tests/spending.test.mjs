import test from 'node:test';
import assert from 'node:assert/strict';
import { departmentSpending, requested, groupSpending, documentRegion, periodOperations, expenseDocuments, documentDay, inPeriod, isApprovedSpending, spendingArticles, spendingTrend } from '../src/utils/spending.ts';

test('department totals reconcile by category, keep distinct department IDs and use the filtered approved documents', () => {
  const docs = [
    { type: 'TRIP', departmentId: 'a', department: { name: 'Офис' }, amount: '100.10', status: 'Подписан', createdAt: '2026-10-01' },
    { type: 'ADVANCE', departmentId: 'a', department: { name: 'Офис' }, amount: '20.20', status: 'Подписан', createdAt: '2026-10-02' },
    { type: 'LETTER', departmentId: 'b', department: { name: 'Офис' }, lines: [{ quantity: 2, unitPrice: '30.25' }], status: 'Завершено', createdAt: '2026-10-03' },
    { type: 'TRIP', departmentId: 'a', amount: 999, status: 'Создано', createdAt: '2026-10-02' },
    { type: 'TRIP', departmentId: 'b', amount: 999, status: 'Подписан', createdAt: '2026-09-01' },
  ];
  const filtered = docs.filter(d => isApprovedSpending(d) && inPeriod(documentDay(d), '2026-10-01', '2026-10-31'));
  const rows = departmentSpending(filtered);
  assert.deepEqual(rows, [
    { id: 'a', name: 'Офис', count: 2, amount: 120.3, amounts: { TRIP: 100.1, LETTER: 0, ADVANCE: 20.2 } },
    { id: 'b', name: 'Офис', count: 1, amount: 60.5, amounts: { TRIP: 0, LETTER: 60.5, ADVANCE: 0 } },
  ]);
  assert.equal(rows.reduce((sum, row) => sum + row.amount, 0), filtered.reduce((sum, doc) => sum + requested(doc), 0));
  assert.equal(departmentSpending(filtered.filter(d => d.departmentId === 'b')).length, 1);
  assert.deepEqual(departmentSpending([]), []);
});

test('missing departments form an explicit group and non-spending documents are excluded', () => {
  assert.deepEqual(departmentSpending([{ type: 'TRIP', amount: 10 }, { type: 'LETTER', amount: 20 }, { type: 'LEAVE', amount: 999 }]), [
    { id: '', name: 'Не указано', count: 2, amount: 30, amounts: { TRIP: 10, LETTER: 20, ADVANCE: 0 } },
  ]);
});

test('decimal application amounts group without concatenation or float drift', () => {
  const docs = [{ amount: '0.10', data: { region: ' Атырауская область ' } }, { amount: '0.20', data: { region: 'Атырауская область' } }, { amount: null, lines: [{ quantity: 2, unitPrice: '10.25' }] }];
  assert.equal(requested(docs[2]), 20.5);
  assert.deepEqual(groupSpending(docs, documentRegion), [{ name: 'Не указан', count: 1, amount: 20.5 }, { name: 'Атырауская область', count: 2, amount: .3 }]);
});

test('operations count on their own dates even for applications from earlier months', () => {
  const ledgers = [{ document: { id: 'doc', createdAt: '2026-08-01', type: 'ADVANCE', data: { region: 'Регион' } }, entries: [
    { id: '1', kind: 'ISSUE', amount: '100.20', date: '2026-09-01' },
    { id: '2', kind: 'EXPENSE', amount: '70.10', date: '2026-10-01' },
    { id: '3', kind: 'RETURN', amount: '30.10', date: '2026-10-31' },
    { id: '4', kind: 'EXPENSE', amount: '10.00', date: '2026-11-01' },
  ] }];
  assert.deepEqual(periodOperations(ledgers, '2026-10-01', '2026-10-31'), { issued: 0, expenses: 70.1, returned: 30.1 });
  const expenses = expenseDocuments(ledgers, '2026-10-01', '2026-10-31');
  assert.equal(expenses.length, 1);
  assert.equal(documentDay(expenses[0]), '2026-10-01');
  assert.equal(requested(expenses[0]), 70.1);
  assert.equal(documentRegion(expenses[0]), 'Регион');
  assert.equal(inPeriod('2026-10-31', '', '2026-10-31'), true);
});

test('same-named departments stay separate by their identifiers', () => {
  const docs = [{ departmentId: 'a', amount: 100 }, { departmentId: 'b', amount: 200 }];
  const groups = groupSpending(docs, () => 'Офис', d => d.departmentId);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups.map(g => g.amount), [200, 100]);
});

test('only fully approved documents count; pending advance 250k and created trip 522k are excluded', () => {
  const docs = [
    { type: 'ADVANCE', status: 'На подпись', amount: 250000, approvalSteps: [{ state: 'pending' }] },
    { type: 'TRIP', status: 'Создано', amount: 522000 },
    { type: 'ADVANCE', status: 'Создано', amount: 50000 },
    { type: 'LETTER', status: 'Подписан', amount: 100, approvalSteps: [{ state: 'signed' }] },
    { type: 'TRIP', status: 'Завершено', amount: 200 },
    { type: 'LETTER', status: 'Подписан', amount: 300, rejected: true },
    { type: 'ADVANCE', status: 'Подписан', amount: 400, approvalSteps: [{ state: 'pending' }] },
  ];
  assert.deepEqual(docs.filter(isApprovedSpending).map(d => d.amount), [100, 200]);
});

test('each category has its own articles and every article total reconciles to its documents', () => {
  const trip = { type: 'TRIP', amount: 522000, data: { employees: [{ daily: 50000, stay: 400000, transport: 70000, taxi: 2000 }] } };
  const advance = { type: 'ADVANCE', amount: 250000 };
  const letter = { type: 'LETTER', amount: 120, lines: [{ name: 'Бумага', quantity: 2, unitPrice: 50 }] };
  assert.equal(spendingArticles([trip]).reduce((sum, g) => sum + g.amount, 0), 522000);
  assert.deepEqual(spendingArticles([advance]), [{ name: 'Без детализации', amount: 250000 }]);
  assert.deepEqual(spendingArticles([letter]), [{ name: 'Бумага', amount: 100 }, { name: 'Без детализации', amount: 20 }]);
  assert.deepEqual(spendingArticles([{ ...letter, amount: 80 }]), [{ name: 'Без детализации', amount: 80 }]);
});

test('six-month chart separates document types, crosses year boundaries and preserves real zeroes', () => {
  const points = spendingTrend([
    { type: 'TRIP', amount: 100, createdAt: '2025-12-01' },
    { type: 'ADVANCE', amount: 20, createdAt: '2025-12-20' },
    { type: 'LETTER', amount: 30, createdAt: '2026-01-02' },
    { type: 'TRIP', amount: 999, createdAt: '2025-01-01' },
  ], '2026-02-20');
  assert.deepEqual(points.map(p => p.month), ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02']);
  assert.deepEqual(points[3].amounts, { TRIP: 100, LETTER: 0, ADVANCE: 20 });
  assert.deepEqual(points[4].amounts, { TRIP: 0, LETTER: 30, ADVANCE: 0 });
  assert.deepEqual(spendingTrend([], '2026-10-28')[5].amounts, { TRIP: 0, LETTER: 0, ADVANCE: 0 });
});
