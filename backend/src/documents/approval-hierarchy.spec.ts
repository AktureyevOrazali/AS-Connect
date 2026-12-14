import { hierarchyIssues } from './approval-hierarchy';
const departments = [
  { id: 'branch', parentId: null, organizationId: 'org' },
  { id: 'team', parentId: 'branch', organizationId: 'org' },
  { id: 'other', parentId: null, organizationId: 'other' },
];
const head = { id: 'head', role: 'MANAGER', person: { departmentId: 'team' } };
const director = { id: 'director', role: 'DIRECTOR', person: null };
describe('Department head then superior', () => {
  it('allows the department head followed by a company director', () =>
    expect(hierarchyIssues('team', [head, director], departments)).toEqual([]));
  it('rejects an unrelated department head and a technical administrator as the first signer', () => {
    for (const first of [
      { ...head, person: { departmentId: 'other' } },
      { ...head, role: 'ADMIN' },
    ])
      expect(
        hierarchyIssues('team', [first, director], departments)[0].code,
      ).toBe('route.departmentHead');
  });
  it('requires the final signer to supervise the first', () => {
    expect(
      hierarchyIssues(
        'team',
        [
          head,
          { id: 'peer', role: 'MANAGER', person: { departmentId: 'team' } },
        ],
        departments,
      )[0].code,
    ).toBe('route.superior');
    expect(
      hierarchyIssues(
        'team',
        [
          head,
          {
            id: 'branch',
            role: 'BRANCH_DIRECTOR',
            person: { departmentId: 'branch' },
          },
        ],
        departments,
      ),
    ).toEqual([]);
    expect(
      hierarchyIssues(
        'team',
        [
          head,
          {
            id: 'outsider',
            role: 'BRANCH_DIRECTOR',
            person: { departmentId: 'other' },
          },
        ],
        departments,
      )[0].code,
    ).toBe('route.superior');
  });
  it('allows accounting between the head and the director', () =>
    expect(
      hierarchyIssues(
        'team',
        [head, { id: 'accountant', role: 'ACCOUNTING' }, director],
        departments,
      ),
    ).toEqual([]));
});
