import { automaticRoute, finalApprovalRole } from './automatic-route';
const departments = [
  { id: 'team', parentId: 'division', organizationId: 'org' },
  { id: 'division', parentId: null, organizationId: 'org' },
  { id: 'foreign', parentId: null, organizationId: 'other' },
];
const person = (id: string, role: string, departmentId = 'team') => ({
  id,
  role,
  isActive: true,
  person: { departmentId },
});
const people = [
  person('head', 'MANAGER'),
  person('division-head', 'BRANCH_DIRECTOR', 'division'),
  person('hr', 'HR'),
  person('finance', 'ACCOUNTING'),
];
describe('automatic four-signature route', () => {
  it.each(['ADVANCE', 'TRIP'])('routes %s to accounting', (type) =>
    expect(finalApprovalRole(type)).toBe('ACCOUNTING'),
  );
  it.each(['LEAVE', 'HR_CHANGE'])(
    'routes %s to HR even with an amount',
    (type) => expect(finalApprovalRole(type, 50)).toBe('HR'),
  );
  it.each(['purchase', 'payment', 'repair'])(
    'routes %s letters to accounting',
    (template) =>
      expect(finalApprovalRole('LETTER', 0, { template })).toBe('ACCOUNTING'),
  );
  it('routes unstructured nonfinancial letters to HR and monetary letters to accounting', () => {
    expect(finalApprovalRole('LETTER')).toBe('HR');
    expect(finalApprovalRole('LETTER', 1)).toBe('ACCOUNTING');
  });
  it('uses the department and its parent division', () =>
    expect(automaticRoute('team', 'HR', people, departments)).toEqual([
      'head',
      'hr',
      'division-head',
    ]));
  it('rejects duplicate department leaders', () =>
    expect(() =>
      automaticRoute(
        'team',
        'HR',
        [...people, person('second', 'MANAGER')],
        departments,
      ),
    ).toThrow('выбрать подписанта'));
  it('rejects a division outside the hierarchy', () =>
    expect(() =>
      automaticRoute(
        'team',
        'HR',
        people.map((p) =>
          p.id === 'division-head' ? person(p.id, p.role, 'foreign') : p,
        ),
        departments,
      ),
    ).toThrow('Не назначен'));
  it('requires an explicit rule if multiple accountants exist', () => {
    const several = [...people, person('finance2', 'ACCOUNTING')];
    expect(() =>
      automaticRoute('team', 'ACCOUNTING', several, departments),
    ).toThrow('выбрать подписанта');
    expect(
      automaticRoute('team', 'ACCOUNTING', several, departments, [
        'head',
        'finance2',
        'division-head',
      ]),
    ).toEqual(['head', 'finance2', 'division-head']);
  });
  it('uses newly assigned leaders for new documents even if a saved rule names former leaders', () => {
    const reassigned = people.map((p) =>
      p.id === 'head' ? { ...p, id: 'new-head' } : p,
    );
    expect(
      automaticRoute(
        'team',
        'HR',
        reassigned,
        departments,
        ['head', 'hr', 'division-head'],
        false,
      ),
    ).toEqual(['new-head', 'hr', 'division-head']);
  });
  it('selects configured heads when multiple leaders share an area', () => {
    const several = [
      ...people,
      person('head2', 'MANAGER'),
      person('division2', 'BRANCH_DIRECTOR', 'division'),
    ];
    expect(
      automaticRoute('team', 'HR', several, departments, [
        'head2',
        'hr',
        'division2',
      ]),
    ).toEqual(['head2', 'hr', 'division2']);
    expect(() => automaticRoute('team', 'HR', several, departments)).toThrow(
      'выбрать подписанта',
    );
  });
  it('cannot bypass leadership or substitute the wrong final function', () => {
    expect(() =>
      automaticRoute('team', 'HR', people, departments, [
        'division-head',
        'hr',
        'head',
      ]),
    ).toThrow('Маршрут');
    expect(() =>
      automaticRoute('team', 'HR', people, departments, [
        'head',
        'finance',
        'division-head',
      ]),
    ).toThrow('Профильный');
  });
});
