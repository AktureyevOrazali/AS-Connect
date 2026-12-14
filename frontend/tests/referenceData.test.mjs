import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { referenceData, invalidateReferenceData } from '../src/api/referenceData.ts';
import { queryClient } from '../src/queryClient.ts';
import { useAuthStore } from '../src/store/auth.ts';

beforeEach(() => { queryClient.clear(); useAuthStore.setState({user:{id:'first-user'}}); });
afterEach(() => queryClient.clear());

test('simultaneous page and directory requests share one fetch and reuse the fresh result', async () => {
  let calls = 0;
  const load = async () => { calls++; return [{id:'person'}]; };
  const [page, directory] = await Promise.all([referenceData('people', load), referenceData('people', load)]);
  assert.equal(calls, 1);
  assert.deepEqual(page, directory);
  assert.deepEqual(await referenceData('people', load), page);
  assert.equal(calls, 1);
});

test('changing users never returns the previous user’s scoped directory', async () => {
  await referenceData('people', async () => ['first-user-person']);
  useAuthStore.setState({user:{id:'second-user'}});
  assert.deepEqual(await referenceData('people', async () => ['second-user-person']), ['second-user-person']);
});

test('successful writes invalidate cached lists and the derived global directory', async () => {
  await referenceData('people', async () => ['old-name']);
  queryClient.setQueryData(['employee-directory','first-user'], {people:['old-name']});
  invalidateReferenceData();
  assert.equal(queryClient.getQueryState(['employee-directory','first-user']).isInvalidated, true);
  assert.deepEqual(await referenceData('people', async () => ['new-name']), ['new-name']);
});

test('expired reference data is fetched again instead of persisting for the session', async () => {
  queryClient.setQueryData(['reference-data','first-user','people'], ['old'], {updatedAt:Date.now()-31000});
  assert.deepEqual(await referenceData('people', async () => ['fresh']), ['fresh']);
});

test('a failed reference request is retried by the next action, without caching failure or repeated automatic calls', async () => {
  let calls=0;
  await assert.rejects(referenceData('people', async () => {calls++; throw Error('offline');}), /offline/);
  assert.equal(calls, 1);
  assert.deepEqual(await referenceData('people', async () => ['recovered']), ['recovered']);
});
