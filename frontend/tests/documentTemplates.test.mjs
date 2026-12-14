import assert from 'node:assert/strict';
import test from 'node:test';
import { getMissingTemplateFields, letterTemplates, renderTemplate } from '../src/utils/documentTemplates.ts';

test('renderTemplate substitutes user text and preserves unknown tokens', () => {
  assert.equal(
    renderTemplate('{{наименование}} для {{цель}}; {{неизвестно}}', {
      наименование: 'Ноутбуки & монитор <офис>',
      цель: 'новых сотрудников',
    }),
    'Ноутбуки & монитор <офис> для новых сотрудников; {{неизвестно}}',
  );
});

test('getMissingTemplateFields treats empty and whitespace values as missing', () => {
  const fields = [
    { key: 'name', label: 'Наименование' },
    { key: 'purpose', label: 'Цель' },
    { key: 'date', label: 'Дата' },
  ];
  assert.deepEqual(getMissingTemplateFields(fields, { name: 'Офис', purpose: '  ' }), [
    { key: 'purpose', label: 'Цель' },
    { key: 'date', label: 'Дата' },
  ]);
});

test('each template declares readable fields for every content token', () => {
  for (const template of letterTemplates) {
    const keys = [...template.content.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1].trim());
    assert.deepEqual(template.fields.map((field) => field.key), keys, template.id);
    assert.ok(template.fields.every((field) => !field.label.includes('{{') && !field.label.includes('}}')));
  }
});
