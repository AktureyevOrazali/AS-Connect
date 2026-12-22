import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDays, hrOrderText, personnelRequestText } from '../src/utils/hrDocuments.ts';
import { inDocumentScope } from '../src/utils/documentRegister.ts';

test('vacation requests include dates and inclusive duration across a leap day', () => {
  assert.equal(calendarDays('2028-02-28', '2028-03-01'), 3);
  assert.equal(calendarDays('', ''), 0);
  const text = personnelRequestText('отпуск', '2028-02-28', '2028-03-01', 'Дополнение');
  assert.match(text, /3 дней с 28\.02 по 01\.03\.2028 года/);
  assert.match(text, /Дополнение$/);
  assert.match(personnelRequestText('увольнение', '2027-05-12', '', ''), /с 12.05.2027/);
});
test('bilingual orders share employee, dates and contract details without inventing a salary', () => {
  const values = { templateVersion: '2', language: 'both', salaryMode: 'schedule', employeeName: 'Тестовый сотрудник', startDate: '2027-06-01', position: 'Инженер', positionKk: 'Инженер', contractNumber: '17-27', contractDate: '2027-05-30', reason: 'Договор', reasonKk: 'Еңбек шарты' };
  const text = hrOrderText('HIRE', values);
  assert.match(text, /штатному расписанию/);
  assert.match(text, /штаттық кестеге/);
  assert.equal(text.split('17-27').length - 1, 2);
  assert.doesNotMatch(text, /__________|0 ₸/);
  assert.doesNotMatch(hrOrderText('HIRE', { ...values, language: 'ru' }), /БҰЙЫРАМЫН/);
});
test('HR preparation is actionable only for the responsible HR worker', () => {
  const doc = {
    status: 'Подготовка приказа',
    authorId: 'employee',
    approvalSteps: [
      { position: 1, state: 'signed', userId: 'employee', user: { role: 'NONE' } },
      { position: 2, state: 'signed', userId: 'manager', user: { role: 'MANAGER' } },
      { position: 3, state: 'signed', userId: 'hr', actedById: 'substitute', user: { role: 'HR' } },
      { position: 4, state: 'pending', userId: 'director', user: { role: 'BRANCH_DIRECTOR' } },
    ],
  };
  assert.equal(inDocumentScope(doc, 'queue', { id: 'hr' }), true);
  assert.equal(inDocumentScope(doc, 'queue', { id: 'substitute' }), true);
  assert.equal(inDocumentScope(doc, 'queue', { id: 'another' }), false);
});
