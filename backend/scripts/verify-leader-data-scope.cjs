// Exercises real PostgreSQL queries. All fixture data is rolled back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { PeopleService } = require('../dist/people/people.service');
const { DepartmentsService } = require('../dist/departments/departments.service');
const { OrganizationsService } = require('../dist/organizations/organizations.service');
const { TimesheetService } = require('../dist/timesheet/timesheet.service');
const { DocumentsService } = require('../dist/documents/documents.service');
const { OperationsService } = require('../dist/operations/operations.service');
const { PlanningService } = require('../dist/operations/planning.service');
const { CommunityService } = require('../dist/community/community.service');
const { UsersService } = require('../dist/users/users.service');
const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_LEADER_SCOPE_TEST');
const idsEqual = (items, ids) => assert.deepEqual(items.map(i => i.id).sort(), [...ids].sort());
async function run() {
  try {
    await prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { return key === '$transaction' ? work => Array.isArray(work) ? Promise.all(work) : work(tx) : Reflect.get(target, key); } });
      const ownOrg = await tx.organization.create({ data: { name: 'QA leader own organization' } });
      const foreignOrg = await tx.organization.create({ data: { name: 'QA leader foreign organization' } });
      const departments = [];
      for (const [index, name] of ['Branch', 'Department', 'Team', 'Sibling', 'Outside'].entries()) {
        departments.push(await tx.department.create({ data: { name: `QA scope ${name}`, organizationId: index === 4 ? foreignOrg.id : ownOrg.id, ...(index === 1 || index === 3 ? { parentId: departments[0].id } : index === 2 ? { parentId: departments[1].id } : {}) } }));
      }
      const people = [], accounts = [];
      for (const [index, department] of departments.entries()) {
        const person = await tx.person.create({ data: { name: `QA scoped employee ${index}`, departmentId: department.id, status: 'active' } });
        people.push(person);
        const role = index === 0 ? 'BRANCH_DIRECTOR' : index === 1 ? 'MANAGER' : 'NONE';
        const account = await tx.user.create({ data: { email: `${randomUUID()}@scope-test.invalid`, password: 'not-a-real-hash', name: person.name, role, personId: person.id } });
        accounts.push({ userId: account.id, email: account.email, role, personId: person.id, departmentId: department.id });
        await tx.timesheetRecord.create({ data: { personId: person.id, departmentId: department.id, source: 'hikcentral', date: new Date(`2026-11-0${index + 1}`), arrival: '09:00', departure: '18:00', hours: 7 } });
        await tx.timesheetSettings.create({ data: { year: 2026, month: 11, departmentId: department.id } });
      }
      const [branch, manager] = accounts;
      for (let index = 0; index < departments.length; index++) {
        await tx.document.create({ data: { type: 'ADVANCE', departmentId: departments[index].id, personId: people[index].id, authorId: manager.userId, approverId: manager.userId, status: 'На подпись', subject: `QA scoped document ${index}`, approvalSteps: { create: { position: 1, userId: manager.userId, startedAt: new Date(), dueAt: new Date(Date.now() + 86400000) } } } });
      }
      const staff = new PeopleService(db), units = new DepartmentsService(db), orgs = new OrganizationsService(db, {});
      const time = new TimesheetService(db), docs = new DocumentsService(db), operations = new OperationsService(db, docs, time);
      const planning = new PlanningService(db, operations, docs), community = new CommunityService(db), users = new UsersService(db);
      const treeIds = nodes => nodes.flatMap(n => [n.id, ...treeIds(n.children)]);
      for (const [leader, indexes] of [[manager, [1]], [branch, [0, 1, 2, 3]]]) {
        const personIds = indexes.map(i => people[i].id), departmentIds = indexes.map(i => departments[i].id);
        idsEqual(await staff.findAll(leader), personIds);
        const page = await staff.findPage(leader, { page: 1, limit: 50, status: 'active', departmentId: departments[4].id });
        assert.equal(page.total, 0);
        await assert.rejects(staff.findOne(people[4].id, leader), /not found/);
        const unitList = await units.findAll(leader);
        idsEqual(unitList, departmentIds);
        if (leader.role === 'MANAGER') assert.equal(unitList[0]._count.children, 0);
        assert.deepEqual(treeIds(await units.findTree(leader)).sort(), [...departmentIds].sort());
        await assert.rejects(units.findOne(departments[4].id, leader), /not found/);
        idsEqual(await orgs.findAll(leader), [ownOrg.id]);
        await assert.rejects(orgs.findOne(foreignOrg.id, leader), /not found/);
        const allowedAccounts = indexes.map(i => accounts[i].userId);
        idsEqual(await users.findAssignable(leader), allowedAccounts);
        idsEqual(await community.directory(leader), allowedAccounts);
        assert(!(await community.newcomers(leader)).some(newcomer => people.some(person => person.id === newcomer.personId)));
        const records = await time.findRecords({}, leader);
        assert(records.every(r => personIds.includes(r.personId)));
        assert.equal(records.length, indexes.length);
        assert.equal((await time.findRecords({ personId: people[4].id }, leader)).length, 0);
        const summary = await time.getSummary({ year: 2026, month: 11 }, leader);
        const summaryPeople = nodes => nodes.flatMap(node => node.type === 'person' ? [node.id] : summaryPeople(node.children));
        assert.deepEqual(summaryPeople(summary.organizations).sort(), [...personIds].sort());
        assert.equal((await time.getSummary({ year: 2026, month: 11, departmentId: departments[4].id }, leader)).organizations.length, 0);
        const report = await time.getAttendanceReport({ year: 2026, month: 11 }, leader);
        assert(report.days.length > 0);
        assert(report.days.every(day => personIds.includes(day.personId)));
        assert.equal((await time.getAttendanceReport({ year: 2026, month: 11, departmentId: departments[4].id }, leader)).days.length, 0);
        assert.equal((await time.getDataStatus(leader)).count, indexes.length);
        assert.equal((await time.findAllSettings({ departmentId: departments[4].id }, leader)).length, 0);
        const schedule = await planning.schedules('2026-11', leader);
        idsEqual(schedule.people, personIds);
        const analytics = await docs.findAll({ analytics: true }, leader);
        assert.equal(analytics.length, indexes.length);
        assert(analytics.every(d => departmentIds.includes(d.departmentId)));
        const advances = await operations.advances(leader, true);
        assert.equal(advances.length, indexes.length);
        assert(advances.every(a => departmentIds.includes(a.document.departmentId)));
        const metrics = await planning.metrics(leader);
        assert(metrics.rows.length > 0);
        assert(metrics.rows.every(row => indexes.some(i => row.department === departments[i].name)));
        console.log(`PASS: ${leader.role}: employees, direct foreign IDs, units/counts/tree, organizations, directories, attendance/status/settings, schedules, document/advance/approval analytics.`);
      }
      // Analytics scope must not remove explicitly assigned document workflow access.
      assert.equal((await docs.findAll({}, manager)).length, 5);
      const unlinked = { ...manager, personId: null, departmentId: null };
      assert.equal((await staff.findAll(unlinked)).length, 0);
      assert.equal((await units.findAll(unlinked)).length, 0);
      assert.equal((await docs.findAll({ analytics: true }, unlinked)).length, 0);
      assert.equal((await time.getDataStatus(unlinked)).count, 0);
      throw rollback;
    }, { timeout: 45000 });
  } catch (error) { if (error !== rollback) throw error; }
  console.log('PASS: unassigned leaders fail closed; assigned workflow access preserved; all database fixtures rolled back.');
}
run().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
