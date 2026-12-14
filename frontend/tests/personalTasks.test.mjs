import test from 'node:test';
import assert from 'node:assert/strict';
import { personalTaskStatus } from '../src/utils/personalTasks.ts';

test('personal progress uses the employee assignment even for a company leader', () => {
  const task = { status: 'В работе', assignments: [{ personId: 'mine', status: 'Выполнено' }, { personId: 'other', status: 'В работе' }] };
  assert.equal(personalTaskStatus(task, { id: 'director', personId: 'mine' }), 'Выполнено');
  assert.equal(personalTaskStatus(task, { id: 'director', personId: null }), undefined);
  assert.equal(personalTaskStatus(task, { id: 'deputy', personId: 'third' }), undefined);
});
test('a self-assigned task belongs only to its creator, including unlinked accounts', () => {
  const task = { status: 'Назначено', selfAssigned: true, creatorId: 'director', assignments: [] };
  assert.equal(personalTaskStatus(task, { id: 'director', personId: null }), 'Назначено');
  assert.equal(personalTaskStatus(task, { id: 'deputy', personId: null }), undefined);
  assert.equal(personalTaskStatus(task, null), undefined);
});
