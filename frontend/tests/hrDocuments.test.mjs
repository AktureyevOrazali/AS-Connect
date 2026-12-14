import test from 'node:test';
import assert from 'node:assert/strict';
import { hrOrderText, hrKind, personnelRequestText } from '../src/utils/hrDocuments.ts';

test('applications use the supplied wording for paid leave, unpaid leave and resignation', () => {
  const text = personnelRequestText('отпуск', '2026-12-01', '2026-12-14', 'Дополнительные сведения');
  assert.equal(text, 'Прошу Вас предоставить мне ежегодный оплачиваемый трудовой отпуск в размере 14 дней с 01.12 по 14.12.2026 года включительно.\n\nДополнительные сведения');
  const unpaid = personnelRequestText('без содержания', '2026-12-01', '2026-12-01', 'По семейным обстоятельствам.');
  assert.equal(unpaid, 'Прошу Вас предоставить мне отпуск без сохранения заработной платы с 01.12 по 01.12.2026 года включительно.\n\nПо семейным обстоятельствам.');
  assert.equal(personnelRequestText('увольнение', '2026-04-11', '', ''), 'Прошу Вас уволить меня с занимаемой должности по собственному желанию с 11.04.2026г.');
  assert.match(personnelRequestText('отпуск', '2026-12-31', '2027-01-01', ''), /2 дней с 31\.12\.2026 по 01\.01\.2027 года/);
  for (const kind of ['отгул', 'больничный']) assert.match(personnelRequestText(kind, '2026-12-01', '2026-12-02', ''), /01\.12\.2026/);
  assert.equal(personnelRequestText('другое', '', '', 'Мой текст'), 'Мой текст');
});

test('hire order substitutes changed parameters and retains additional terms', () => {
  const values = { employeeName: 'Тестовый сотрудник', startDate: '2026-11-17', position: 'Инженер', departmentName: 'Сервис', newSalary: '250000', schedule: '5/2', probation: 'Без испытания', reason: 'Трудовой договор', additional: 'Рабочее место: Алматы.' };
  const text = hrOrderText('HIRE', values);
  assert.match(text, /Тестовый сотрудник/);
  assert.match(text, /17\.11\.2026/);
  assert.match(text, /Инженер/);
  assert.match(text, /Рабочее место: Алматы/);
  assert.doesNotMatch(text, /__________/);
  const changed = hrOrderText('HIRE', { ...values, position: 'Мастер', newSalary: '350000' });
  assert.match(changed, /Мастер/);
  assert.doesNotMatch(changed, /Инженер|250/);
});

test('historic salary records retain their classification', () => {
  assert.equal(hrKind({ data: { newSalary: 100 } }), 'SALARY');
  assert.equal(hrKind({ data: { hrKind: 'HIRE' } }), 'HIRE');
  assert.equal(hrKind({ data: { hrKind: 'toString' } }), 'SALARY');
});

test('vacation and dismissal produce distinct order text', () => {
  assert.match(hrOrderText('VACATION', { startDate: '2026-11-17', endDate: '2026-11-20' }), /по 20\.11\.2026/);
  assert.match(hrOrderText('DISMISSAL', { reason: 'Заявление сотрудника' }), /Основание прекращения: Заявление сотрудника/);
});
