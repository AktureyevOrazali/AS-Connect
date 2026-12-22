import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessPath, findNavigationPages, portalSections, sectionForPath, visiblePages } from '../src/router/sections.ts';

test('personal overview stays accessible even when no business dashboard permission is granted', () => {
  assert.equal(canAccessPath('/', []), true);
  assert.equal(visiblePages(portalSections.find(s => s.id === 'workspace'), []).some(p => p.path === '/'), true);
  assert.equal(canAccessPath('/reports', []), false);
});

test('employee gets personal navigation and cannot deep-link into management sections', () => {
  const employee = ['dashboard:personal', 'news:read', 'notifications:read', 'documents:self'];
  assert.equal(canAccessPath('/', employee), true);
  assert.equal(canAccessPath('/tasks', employee), true);
  assert.equal(visiblePages(portalSections.find(s => s.id === 'workspace'), employee).some(p => p.path === '/tasks'), true);
  assert.equal(canAccessPath('/people', employee), false);
  assert.equal(canAccessPath('/reports', employee), false);
  assert.equal(canAccessPath('/spending', employee), false);
  assert.equal(canAccessPath('/spending', ['reports:read']), true);
  assert.equal(sectionForPath('/spending')?.id, 'finance');
  assert.equal(canAccessPath('/integrations', employee), false);
});

test('functional roles and administrator see only their permitted links', () => {
  const hr = ['dashboard:functional', 'people:read', 'people:manage'];
  assert.equal(canAccessPath('/people', hr), true);
  assert.equal(canAccessPath('/reports', hr), false);
  const finance = ['dashboard:functional', 'finance:read'];
  assert.equal(canAccessPath('/advance-ledger', finance), true);
  assert.equal(canAccessPath('/hr', finance), false);
  assert.equal(canAccessPath('/users', ['users:manage']), true);
});

test('finance has its own entry point and each page belongs to one section', () => {
  const paths = portalSections.flatMap(section => section.pages.map(page => page.path));
  assert.equal(new Set(paths).size, paths.length);
  const finance = portalSections.find(section => section.id === 'finance');
  assert.equal(visiblePages(finance, ['finance:read'])[0].path, '/finance');
  assert.equal(sectionForPath('/finance')?.id, 'finance');
  assert.equal(sectionForPath('/advance-ledger')?.id, 'finance');
  assert.equal(sectionForPath('/advances')?.id, 'documents');
  assert.equal(canAccessPath('/finance', ['documents:self']), false);
  assert.equal(canAccessPath('/finance', ['finance:manage']), true);
});

test('employees see their own reports under Finance without company finance links', () => {
  const employee = ['documents:self'];
  assert.equal(canAccessPath('/advance-ledger', employee), true);
  assert.equal(canAccessPath('/finance', employee), false);
  assert.deepEqual(visiblePages(portalSections.find(section => section.id === 'finance'), employee).map(page => page.path), ['/my-advance-reports']);
  assert.equal(canAccessPath('/my-advance-reports', employee), true);
  assert.equal(sectionForPath('/my-advance-reports')?.id, 'finance');
});

test('company directors can open vacations', () => {
  const director = ['dashboard:company'];
  assert.equal(canAccessPath('/vacations', director), true);
  assert.equal(canAccessPath('/vacations', ['dashboard:area']), true);
});

test('calendar has one menu entry and search respects access to each calendar view', () => {
  const calendar = portalSections.find(section => section.id === 'calendar');
  assert.deepEqual(visiblePages(calendar, []).map(page => page.path), ['/my-calendar']);
  for (const path of ['/my-calendar', '/trip-calendar', '/vacations']) assert.equal(sectionForPath(path)?.id, 'calendar');
  assert.equal(findNavigationPages('график командировок', ['documents:self'])[0]?.path, '/my-calendar?calendar=trips');
  assert.equal(findNavigationPages('график отпусков', ['people:manage'])[0]?.path, '/my-calendar?calendar=vacations');
  assert.deepEqual(findNavigationPages('график командировок', []), []);
  assert.deepEqual(findNavigationPages('график отпусков', ['documents:self']), []);
});

test('department reports and reference data appear with the corresponding workflow', () => {
  for (const [path, section] of [
    ['/reports', 'time'], ['/approval-metrics', 'documents'], ['/spending', 'finance'],
    ['/departments', 'employees'], ['/organizations', 'employees'], ['/catalog', 'system'],
  ]) assert.equal(sectionForPath(path)?.id, section);
});

test('navigation search opens the matching register or table directly', () => {
  const permissions = ['documents:self', 'timesheet:read', 'finance:read', 'users:manage', 'people:manage'];
  assert.equal(findNavigationPages('письма служ', permissions)[0]?.path, '/service-docs?type=LETTER');
  assert.equal(findNavigationPages('мои документы', permissions)[0]?.path, '/service-docs?scope=mine');
  assert.equal(findNavigationPages('табель детальный', permissions)[0]?.path, '/timesheet?view=detail');
  assert.equal(findNavigationPages('учет и авансовые отчеты', permissions)[0]?.path, '/advance-ledger');
  assert.equal(findNavigationPages('пользователи и доступ', permissions)[0]?.path, '/users');
  assert.equal(findNavigationPages('остатки отпусков', permissions, 'HR')[0]?.path, '/my-calendar?calendar=vacations&view=balances');
  assert.equal(sectionForPath('/documents/new')?.id, 'documents');
  assert.equal(sectionForPath('/users')?.id, 'system');
});

test('navigation search excludes pages and views unavailable to the current role', () => {
  const employee = ['documents:self', 'news:read'];
  assert.deepEqual(findNavigationPages('события скуд', employee), []);
  assert.deepEqual(findNavigationPages('пользователи и доступ', employee), []);
  assert.deepEqual(findNavigationPages('остатки отпусков', ['dashboard:area'], 'BRANCH_DIRECTOR'), []);
  assert.equal(findNavigationPages('авансовые отчеты', employee)[0]?.path, '/my-advance-reports');
});

test('employees see the honor board without personnel management and ADMIN sees every section', () => {
  const employee = ['dashboard:personal', 'documents:self', 'news:read', 'notifications:read'];
  const peopleSection = portalSections.find(section => section.id === 'employees');
  assert.deepEqual(visiblePages(peopleSection, employee).map(page => page.path), ['/honor-board']);
  assert.equal(canAccessPath('/honor-board', employee), true);
  assert.equal(sectionForPath('/honor-board')?.id, 'employees');
  const financeSection = portalSections.find(section => section.id === 'finance');
  assert.deepEqual(visiblePages(financeSection, employee).map(page => page.path), ['/my-advance-reports']);
  const admin = ['dashboard:personal', 'dashboard:area', 'dashboard:functional', 'dashboard:company', 'news:read', 'news:manage', 'notifications:read', 'documents:self', 'documents:department', 'documents:company', 'documents:approve', 'people:read', 'people:manage', 'people:sensitive', 'finance:read', 'finance:manage', 'timesheet:read', 'timesheet:manage', 'attendance:review', 'planning:manage', 'reports:read', 'meetings:manage', 'directories:manage', 'audit:read', 'integrations:manage', 'community:manage', 'users:manage'];
  assert.equal(portalSections.every(section => visiblePages(section, admin).length > 0), true);
});
