import test from 'node:test';
import assert from 'node:assert/strict';
import { attachmentName } from '../src/utils/attachmentName.ts';

test('repairs legacy attachment labels and keeps valid filenames', () => {
  const name = 'Снимок экрана 2026-06-22 151237.png';
  assert.equal(attachmentName(Buffer.from(name).toString('latin1')), name);
  for (const original of [name, 'Есеп №1.pdf', 'café.pdf', 'file.png']) {
    assert.equal(attachmentName(original), original);
  }
});
