import test from 'node:test';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';
import { markNotificationsRead } from '../src/utils/notifications.ts';

test('reading a notification updates the shared sidebar cache and stays scoped to its user', async () => {
  const cache = new QueryClient();
  cache.setQueryData(['notifications', 'first'], [{ id: 'a', read: false }, { id: 'b', read: false }]);
  cache.setQueryData(['notifications', 'second'], [{ id: 'a', read: false }]);
  const saved = [];
  await markNotificationsRead(cache, 'first', ['a', 'a'], async id => { saved.push(id); });
  assert.deepEqual(saved, ['a']);
  assert.deepEqual(cache.getQueryData(['notifications', 'first']).map(item => item.read), [true, false]);
  assert.equal(cache.getQueryData(['notifications', 'second'])[0].read, false);
  cache.clear();
});

test('read all preserves successful reads and does not falsely hide a failed request', async () => {
  const cache = new QueryClient();
  cache.setQueryData(['notifications', 'first'], [{ id: 'a', read: false }, { id: 'b', read: false }]);
  await assert.rejects(markNotificationsRead(cache, 'first', ['a', 'b'], async id => { if (id === 'b') throw new Error('offline'); }), /offline/);
  assert.deepEqual(cache.getQueryData(['notifications', 'first']).map(item => item.read), [true, false]);
  cache.clear();
});
