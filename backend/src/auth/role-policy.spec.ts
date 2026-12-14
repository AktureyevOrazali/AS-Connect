import { hasPermission, permissionsForRole } from './role-policy';
import { UserRole } from '@prisma/client';
import { ROLES_KEY } from './decorators/roles.decorator';
import { IntegrationsController } from '../integrations/integrations.controller';

jest.mock('../integrations/csv-jobs.service', () => ({
  CsvJobsService: class {},
}));

describe('portal role permissions', () => {
  it('matches integration endpoint access to the navigation permission', () => {
    const roles: UserRole[] = Reflect.getMetadata(
      ROLES_KEY,
      IntegrationsController,
    ) as UserRole[];
    for (const role of Object.values(UserRole))
      expect(roles.includes(role)).toBe(
        hasPermission(role, 'integrations:manage'),
      );
  });
  it.each([
    'ADMIN',
    'DIRECTOR',
    'DEPUTY',
    'BRANCH_DIRECTOR',
    'MANAGER',
    'HR',
    'ACCOUNTING',
    'NONE',
  ] as const)('gives %s a personal dashboard', (role) => {
    expect(hasPermission(role, 'dashboard:personal')).toBe(true);
  });
  it('keeps technical ADMIN without company-wide or account-management permissions', () => {
    const permissions = permissionsForRole('ADMIN');
    expect(permissions).not.toContain('users:manage');
    expect(permissions).not.toContain('dashboard:company');
    expect(permissions).toContain('integrations:manage');
  });

  it('lets the deputy open personal and assigned documents without company-wide access', () => {
    expect(hasPermission('DEPUTY', 'documents:self')).toBe(true);
    expect(hasPermission('DEPUTY', 'documents:approve')).toBe(true);
    expect(hasPermission('DEPUTY', 'documents:company')).toBe(false);
  });

  it('gives only the general director account-management permission', () => {
    expect(hasPermission('DIRECTOR', 'dashboard:company')).toBe(true);
    expect(hasPermission('DIRECTOR', 'users:manage')).toBe(true);
  });

  it('keeps department leaders scoped and gives HR and accounting separate functions', () => {
    for (const role of ['BRANCH_DIRECTOR', 'MANAGER'] as const) {
      expect(hasPermission(role, 'dashboard:area')).toBe(true);
      expect(hasPermission(role, 'people:read')).toBe(true);
      expect(hasPermission(role, 'users:manage')).toBe(false);
      expect(hasPermission(role, 'dashboard:company')).toBe(false);
    }
    expect(hasPermission('HR', 'people:sensitive')).toBe(true);
    expect(hasPermission('HR', 'finance:read')).toBe(false);
    expect(hasPermission('ACCOUNTING', 'finance:read')).toBe(true);
    expect(hasPermission('ACCOUNTING', 'people:read')).toBe(false);
  });

  it('keeps NONE to personal and general-information permissions', () => {
    expect(hasPermission('NONE', 'dashboard:personal')).toBe(true);
    expect(hasPermission('NONE', 'news:read')).toBe(true);
    expect(hasPermission('NONE', 'documents:self')).toBe(true);
    expect(hasPermission('NONE', 'reports:read')).toBe(false);
  });
  it('limits personnel order management to HR and the general director', () => {
    expect(hasPermission('HR', 'documents:hr')).toBe(true);
    expect(hasPermission('DIRECTOR', 'documents:hr')).toBe(true);
    for (const role of [
      'ADMIN',
      'NONE',
      'MANAGER',
      'BRANCH_DIRECTOR',
      'DEPUTY',
      'ACCOUNTING',
    ] as const)
      expect(hasPermission(role, 'documents:hr')).toBe(false);
  });
});
