import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDocumentSubject, documentTitle } from '../src/utils/documentSubjects.ts';

test('an advance subject is derived from its document type, not a stale letter template', () => {
  assert.equal(resolveDocumentSubject('ADVANCE', 'Служебная записка'), 'Аванс');
});

test('letter subjects remain customizable', () => {
  assert.equal(resolveDocumentSubject('LETTER', 'Согласование закупки'), 'Согласование закупки');
});

test('leave subjects follow the selected leave kind unless it is a custom request', () => {
  assert.equal(resolveDocumentSubject('LEAVE', 'Служебная записка', 'отпуск'), 'Заявление на ежегодный оплачиваемый трудовой отпуск');
  assert.equal(resolveDocumentSubject('LEAVE', '', 'без содержания'), 'Заявление на отпуск без сохранения заработной платы');
  assert.equal(resolveDocumentSubject('LEAVE', '', 'увольнение'), 'Заявление об увольнении по собственному желанию');
  assert.equal(resolveDocumentSubject('LEAVE', '', 'другое'), 'Заявление');
});

test('historic template titles are repaired for display without changing signed content', () => {
  const doc = { type: 'ADVANCE', subject: 'Служебная записка', data: {} };
  assert.equal(documentTitle(doc), 'Аванс');
  assert.equal(doc.subject, 'Служебная записка');
  assert.equal(documentTitle({type:'TRIP',subject:'Согласование оплаты'}), 'Командировка');
  assert.equal(documentTitle({type:'LEAVE',subject:'Служебная записка',data:{kind:'отпуск'}}), 'Заявление на ежегодный оплачиваемый трудовой отпуск');
  assert.equal(documentTitle({type:'LEAVE',subject:'Без содержания',data:{kind:'без содержания'}}), 'Заявление на отпуск без сохранения заработной платы');
  assert.equal(documentTitle({type:'LETTER',subject:'Служебная записка'}), 'Служебная записка');
  assert.equal(documentTitle({type:'ADVANCE',subject:'Аванс на поездку в Астану'}), 'Аванс на поездку в Астану');
});
