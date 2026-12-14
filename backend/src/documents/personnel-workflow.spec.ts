import { orderBasisIssues, personnelKind } from './personnel-workflow';

const source = {
  type: 'LEAVE',
  status: 'Подготовка приказа',
  personId: 'employee',
  departmentId: 'team',
  startDate: new Date('2027-01-10'),
  endDate: new Date('2027-01-19'),
  data: { kind: 'отпуск' },
  signing: { hash: 'signed-statement' },
};
const order = {
  ...source,
  sourceHash: 'signed-statement',
  data: { hrKind: 'VACATION', leaveKind: 'отпуск' },
};

it('requires orders only for vacations and dismissals, not arbitrary statements', () => {
  expect(personnelKind(source)).toBe('VACATION');
  expect(personnelKind({ type: 'LEAVE', data: { kind: 'увольнение' } })).toBe(
    'DISMISSAL',
  );
  expect(
    personnelKind({ type: 'LEAVE', data: { kind: 'больничный' } }),
  ).toBeNull();
  expect(
    personnelKind({ type: 'LETTER', data: { kind: 'отпуск' } }),
  ).toBeNull();
});
it('accepts a matching frozen basis and requires its current hash', () => {
  expect(orderBasisIssues(order, source)).toEqual([]);
  expect(
    orderBasisIssues({ ...order, sourceHash: 'old-version' }, source).join(),
  ).toContain('Заявление изменилось');
  expect(
    orderBasisIssues(order, { ...source, status: 'Отклонено' }).join(),
  ).toContain('возвращено');
});
it('rejects a different employee, dates, order type, or leave type', () => {
  for (const changes of [
    { personId: 'another' },
    { departmentId: 'another' },
    { startDate: new Date('2027-01-11') },
    { endDate: new Date('2027-01-20') },
    { data: { hrKind: 'DISMISSAL' } },
    { data: { hrKind: 'VACATION', leaveKind: 'без содержания' } },
  ]) {
    expect(
      orderBasisIssues({ ...order, ...changes }, source).length,
    ).toBeGreaterThan(0);
  }
});
