import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ts from 'typescript';

const source = readFileSync(new URL('../src/components/FormDraftBanner.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
const exported = {};
new Function('require', 'exports', outputText)(createRequire(import.meta.url), exported);
const base = { candidate: null, conflict: false, error: '', restoring: false, restore: async () => {}, discard() {}, reload() {} };
const render = (changes = {}, serverConflict = null) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(exported.FormDraftBanner, { draft: { ...base, ...changes }, serverConflict })));

test('quiet autosave has no permanent instruction banner and confirms an actual save', () => {
  assert.equal(render(), '');
  const saved = render({ savedAt: Date.UTC(2026, 10, 18, 7, 30) });
  assert.match(saved, /role="status"/);
  assert.match(saved, /Сохранено/);
  assert.doesNotMatch(saved, /class="form-draft-banner"/);
});

test('compact autosave never hides storage errors or cross-tab conflict recovery', () => {
  assert.match(render({ error: 'Хранилище недоступно' }), /role="alert">Хранилище недоступно/);
  const conflict = render({ conflict: true, savedAt: 1 });
  assert.match(conflict, /Автосохранение приостановлено/);
  assert.match(conflict, /Загрузить актуальный черновик/);
  const server = render({}, { id: 'server-draft', message: 'Версия изменилась' });
  assert.match(server, /Версия изменилась/);
  assert.match(server, /document=server-draft/);
});

test('recovered drafts retain restore and discard actions', () => {
  const draft = { schema: 1, owner: 'user', scope: 'request', savedAt: 1, data: {}, clientKey: 'draft', revision: 'one' };
  assert.match(render({ candidate: draft }), /Продолжить черновик/);
  assert.match(render({ candidate: draft }), /Начать заново/);
  assert.doesNotMatch(render({ candidate: draft, conflict: true }), /Начать заново/);
});
