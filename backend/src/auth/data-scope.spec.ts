import { dataScopeForUser, departmentIdsForScope } from './data-scope';

const tree = [
  { id: 'branch', parentId: null },
  { id: 'department', parentId: 'branch' },
  { id: 'team', parentId: 'department' },
  { id: 'other', parentId: null },
];

describe('user data scope', () => {
  it('limits a branch director to the branch and its descendants', () => {
    const scope = dataScopeForUser({
      userId: 'u',
      role: 'BRANCH_DIRECTOR',
      personId: null,
      departmentId: 'branch',
    });
    expect(departmentIdsForScope(scope, tree)).toEqual([
      'branch',
      'department',
      'team',
    ]);
  });

  it('fails closed for managers without an assigned department', () => {
    expect(
      dataScopeForUser({
        userId: 'u',
        role: 'MANAGER',
        personId: null,
        departmentId: null,
      }),
    ).toEqual({ kind: 'unassigned', userId: 'u' });
  });

  it('uses the assigned organization even if the director works elsewhere', () => {
    const scope = dataScopeForUser({
      userId: 'u',
      role: 'BRANCH_DIRECTOR',
      personId: 'p',
      departmentId: 'other',
      managedOrganizationId: 'org',
    });
    expect(
      departmentIdsForScope(scope, [
        { id: 'root-a', parentId: null, organizationId: 'org' },
        { id: 'root-b', parentId: null, organizationId: 'org' },
        { id: 'other', parentId: null, organizationId: 'foreign' },
      ]),
    ).toEqual(['root-a', 'root-b']);
  });
});

it.each(['ADMIN', 'DEPUTY', 'HR', 'ACCOUNTING', 'MANAGER'] as const)(
  'restricts %s to its own department',
  (role) => {
    const scope = dataScopeForUser({
      userId: 'u',
      role,
      personId: 'p',
      departmentId: 'department',
    });
    expect(departmentIdsForScope(scope, tree)).toEqual(['department']);
  },
);
it('only the general director has company scope', () => {
  expect(
    dataScopeForUser({
      userId: 'u',
      role: 'DIRECTOR',
      personId: null,
      departmentId: null,
    }),
  ).toEqual({ kind: 'company' });
});
