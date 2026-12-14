import test from 'node:test';
import assert from 'node:assert/strict';
import { documentProgress, workflowDateTime } from '../src/utils/documentProgress.ts';

const base = {
  id: 'doc', status: 'На подпись', rejected: false, stage: 2, approverId: 'second',
  author: { name: 'Автор', role: 'NONE' }, approver: { name: 'Второй', role: 'DIRECTOR' },
  createdAt: '2026-11-01T09:00:00Z',
  approvalSteps: [
    { id: 'step2', position: 2, userId: 'second', state: 'pending', dueAt: '2026-11-09T10:00:00Z', user: { name: 'Второй', role: 'DIRECTOR' } },
    { id: 'step1', position: 1, userId: 'first', state: 'signed', user: { name: 'Первый', role: 'MANAGER' } },
  ], signatures: [],
};

test('identifies the current signer and exact overdue deadline, orders route steps', () => {
  const progress = documentProgress(base, new Date('2026-11-09T10:01:00Z'));
  assert.equal(progress.owner, 'Второй');
  assert.equal(progress.current.position, 2);
  assert.equal(progress.overdue, true);
  assert.deepEqual(progress.steps.map(step => step.id), ['step1', 'step2']);
  assert.deepEqual(base.approvalSteps.map(step => step.id), ['step2', 'step1']);
});

test('returns responsibility to the author and shows the latest recorded reason', () => {
  const progress = documentProgress({ ...base, status: 'Отклонено', rejected: true, data: { reason: 'Старое замечание' }, signatures: [{ action: 'Отклонено', user: 'Второй', reason: 'Уточните сумму', date: '2026-11-09T10:01:00Z', step: 2 }] });
  assert.equal(progress.owner, 'Автор');
  assert.equal(progress.current, undefined);
  assert.equal(progress.reason, 'Уточните сумму');
  assert.equal(progress.overdue, false);
});

test('preserves return history and routes across resubmission without showing an old return as current', () => {
  const progress = documentProgress({ ...base, data: { reason: 'Старое замечание' }, signatures: [
    { action: 'Отправлено на подпись', user: 'Автор', approver: 'Первый' },
    { action: 'Отклонено', user: 'Первый', reason: 'Исправьте сумму' },
    { action: 'Отправлено на подпись', user: 'Автор', route: [{ name: 'Новый первый' }, { name: 'Новый второй' }] },
    { action: 'Подписано ЭЦП', user: 'Новый первый', step: 1 },
  ] });
  assert.equal(progress.reason, undefined);
  assert.deepEqual(progress.events.map(event => event.cycle), [0, 1, 1, 2, 2]);
  assert.equal(progress.events[1].routeComplete, false);
  assert.deepEqual(progress.events[3].route, ['Новый первый', 'Новый второй']);
  assert.equal(progress.events[2].reason, 'Исправьте сумму');
});

test('completed approvals do not leave the last signer as a current owner', () => {
  const progress = documentProgress({ ...base, status: 'Подписан' });
  assert.equal(progress.completed, true);
  assert.equal(progress.owner, undefined);
  assert.equal(progress.current, undefined);
  assert.equal(progress.overdue, false);
});

test('shows an active deputy and preserves who acted for the original signer', () => {
  const progress = documentProgress({ ...base, approvalAccess: { canAct: true, deputy: { id: 'deputy', name: 'Заместитель' } }, signatures: [{ action: 'Подписано ЭЦП', user: 'Заместитель', userId: 'deputy', actingFor: { id: 'first', name: 'Первый' }, step: 1 }] });
  assert.equal(progress.owner, 'Заместитель');
  assert.equal(progress.events.at(-1).actingFor, 'Первый');
});

test('supports legacy history and malformed dates without inventing steps or timestamps', () => {
  const progress = documentProgress({ ...base, approvalSteps: [], createdAt: 'bad-date', signatures: [null, 'legacy', {}, { action: 'Отклонено', reason: 'Причина', date: 'bad-date' }] });
  assert.equal(progress.owner, 'Второй');
  assert.equal(progress.events.length, 2);
  assert.equal(progress.events[1].date, undefined);
  assert.equal(workflowDateTime('bad-date'), 'Дата не указана');
  assert.match(workflowDateTime('2026-11-09T19:30:00Z'), /10\.11\.(?:20)?26.*00:30/);
});
