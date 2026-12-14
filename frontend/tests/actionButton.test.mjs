import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { createContext, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Exercise the real TSX component in Node without a DOM or CSS loader dependency.
const source = readFileSync(new URL('../src/components/ActionButton.tsx', import.meta.url), 'utf8')
  .replace("import './ActionButton.css';", '');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});
const exported = {};
const DialogActionContext = createContext(false);
const moduleRequire = createRequire(import.meta.url);
new Function('require', 'exports', outputText)(name => name === './DialogActionContext' ? { DialogActionContext } : moduleRequire(name), exported);
const { ActionButton } = exported;
const icon = createElement('svg', { 'data-test-icon': 'save' });

test('an explicit action icon stays the same when its label is translated', () => {
  for (const label of ['Сохранить', 'Save changes']) {
    const html = renderToStaticMarkup(createElement(ActionButton, { icon }, label));
    assert.match(html, /data-test-icon="save"/);
    assert.ok(html.includes(`aria-label="${label}"`));
    assert.ok(html.includes(`title="${label}"`));
    assert.ok(!html.includes(`>${label}<`));
  }
});

test('icon actions preserve native form attributes and an explicit accessible name', () => {
  const html = renderToStaticMarkup(createElement(ActionButton, {
    icon, type: 'submit', form: 'document-form', disabled: true,
    'aria-label': 'Сохранить документ', title: 'Записать изменения',
  }, 'Сохранение…'));
  assert.match(html, /type="submit"/);
  assert.match(html, /form="document-form"/);
  assert.match(html, /disabled=""/);
  assert.match(html, /aria-label="Сохранить документ"/);
  assert.match(html, /title="Записать изменения"/);
});

test('an action without an explicit icon retains its visible text', () => {
  const html = renderToStaticMarkup(createElement(ActionButton, null, 'Сохранить'));
  assert.match(html, />Сохранить<\/button>/);
  assert.ok(!html.includes('<svg'));
});

test('dialog actions show their text and preserve submit behavior', () => {
  const html = renderToStaticMarkup(createElement(DialogActionContext.Provider, { value: true },
    createElement(ActionButton, { icon, type: 'submit', disabled: true }, 'Сохранить')));
  assert.match(html, /action-label-button/);
  assert.match(html, />Сохранить<\/span>/);
  assert.match(html, /type="submit"/);
  assert.match(html, /disabled=""/);
});
