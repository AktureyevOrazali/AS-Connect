import test from 'node:test';
import assert from 'node:assert/strict';
import { readFormDraft, writeFormDraft, removeFormDraft, formDraftKey, draftLifetime, isRequestDraft, isTripDraft } from '../src/utils/formDrafts.ts';
const storage = () => { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }; };
const record = (revision = 'one') => ({ schema: 1, owner: 'user', scope: 'request:new:LETTER', revision, savedAt: Date.now(), clientKey: 'client', data: { subject: 'Текст' } });
test('isolates users and form scopes and handles invalid or expired records', () => {
  const store = storage();
  writeFormDraft(store, record(), null);
  assert.equal(readFormDraft(store, 'other-user', record().scope), null);
  assert.equal(readFormDraft(store, 'user', 'trip:new'), null);
  assert.equal(readFormDraft(store, 'user', record().scope, Date.now() + draftLifetime + 1), null);
  store.setItem(formDraftKey('user', record().scope), '{bad-json');
  assert.equal(readFormDraft(store, 'user', record().scope), null);
});
test('rejects stale writes and deletes while keeping the newer tab’s work', () => {
  const store = storage();
  assert(writeFormDraft(store, record(), null));
  assert(writeFormDraft(store, record('two'), 'one'));
  assert.equal(writeFormDraft(store, record('stale'), 'one'), false);
  assert.equal(removeFormDraft(store, 'user', record().scope, 'one'), false);
  assert.equal(readFormDraft(store, 'user', record().scope).revision, 'two');
  assert(removeFormDraft(store, 'user', record().scope, 'two'));
});
test('surfaces quota failures and leaves the existing record intact', () => {
  const store = storage();
  writeFormDraft(store, record(), null);
  store.setItem = () => { throw new Error('quota'); };
  assert.throws(() => writeFormDraft(store, record('two'), 'one'), /quota/);
  assert.equal(readFormDraft(store, 'user', record().scope).revision, 'one');
});
test('validates recovered data before it can enter a form', () => {
  assert.equal(isRequestDraft({ type: 'LETTER', lines: null }), false);
  assert.equal(isTripDraft({ employees: [{ personId: 'x', daily: 'not a number' }] }), false);
  const request = { type: 'LETTER', typeChosen: true, personId: '', departmentId: '', approverId: '', secondApproverId: '', subject: '', comment: '', templateId: '', templateValues: {}, amount: '', region: '', kind: '', startDate: '', endDate: '', lines: [], attachments: [] };
  assert(isRequestDraft(request));
  assert(isTripDraft({ departmentId: '', destination: '', region: '', activePerson: '', purpose: '', startDate: '', endDate: '', comment: '', legacyAmount: 0, employees: [] }));
});
