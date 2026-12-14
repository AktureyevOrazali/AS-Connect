// All writes are rolled back, including the temporary users and assignments.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { GlobalTasksService } = require('../dist/global-tasks/global-tasks.service');
const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_PERSONAL_TASK_TEST');
async function run() {
  try {
    await prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { return key === '$transaction' ? callback => callback(tx) : Reflect.get(target, key); } });
      const person = await tx.person.create({ data: { name: 'Personal tasks QA' } });
      const accounts = [];
      for (const role of ['DIRECTOR', 'DEPUTY', 'NONE']) {
        const id = randomUUID();
        await tx.user.create({ data: { id, email: `${id}@personal-task-test.invalid`, password: 'not-a-real-hash', name: role, role, ...(role === 'NONE' ? { personId: person.id } : {}) } });
        accounts.push({ userId: id, role, email: `${id}@personal-task-test.invalid`, personId: role === 'NONE' ? person.id : null });
      }
      const [director, deputy, employee] = accounts;
      const service = new GlobalTasksService(db);
      const dto = { title: 'QA personal task', text: 'Rollback only', priority: 'Средний', dueDate: '2026-11-24' };
      const team = await service.create({ ...dto, assigneeIds: [person.id] }, director);
      assert.deepEqual(await service.findAll(director, true), []);
      assert.deepEqual(await service.findAll(deputy, true), []);
      assert.equal((await service.findAll(employee, true))[0].id, team.id);
      const own = await service.create({ ...dto, assignToSelf: true }, director);
      assert.equal((await service.findAll(director, true))[0].id, own.id);
      assert.equal((await service.findAll(deputy)).some(t => t.id === own.id), false);
      await assert.rejects(service.findOne(own.id, deputy), /не найдена/);
      assert.equal((await service.setStatus(own.id, { status: 'Выполнено' }, director)).status, 'Выполнено');
      assert.equal((await service.setStatus(own.id, { status: 'Назначено' }, director)).status, 'Назначено');
      await service.setStatus(own.id, { status: 'В работе' }, director);
      assert.equal((await service.setStatus(own.id, { status: 'Выполнено' }, director)).status, 'Выполнено');
      assert.equal((await service.findOne(team.id, director)).status, 'Назначено');
      const deputyOwn = await service.create({ ...dto, assignToSelf: true }, deputy);
      assert.equal((await service.findAll(deputy, true))[0].id, deputyOwn.id);
      assert.equal((await service.findAll(director)).some(t => t.id === deputyOwn.id), false);

      await assert.rejects(service.setCreatedStatus(team.id, { status: 'В работе' }, deputy), /может постановщик/);
      await assert.rejects(service.setCreatedStatus(team.id, { status: 'В работе' }, employee), /Forbidden/);
      const directAuthorCompletion = await service.setCreatedStatus(team.id, { status: 'Выполнено' }, director);
      assert.equal(directAuthorCompletion.assignments[0].status, 'Выполнено');
      assert.equal((await service.setCreatedStatus(team.id, { status: 'Назначено' }, director)).assignments[0].status, 'Назначено');
      const started = await service.setCreatedStatus(team.id, { status: 'В работе' }, director);
      assert.equal(started.status, 'В работе');
      assert.equal(started.assignments[0].status, 'В работе');
      assert(started.assignments[0].startedAt instanceof Date);
      const singleReset = await service.setStatus(team.id, { status: 'Назначено' }, employee);
      assert.equal(singleReset.status, 'Назначено');
      assert.equal(singleReset.assignments[0].startedAt, null);
      const colleague = await tx.person.create({ data: { name: 'Group task QA' } });
      const mixed = await service.create({ ...dto, assigneeIds: [person.id, colleague.id] }, director);
      const individual = await service.setStatus(mixed.id, { status: 'Выполнено' }, employee);
      assert.equal(individual.status, 'В работе');
      assert(individual.assignments[0].startedAt instanceof Date && individual.assignments[0].completedAt instanceof Date);
      const completed = await service.setCreatedStatus(mixed.id, { status: 'Выполнено' }, director);
      assert.equal(completed.status, 'Выполнено');
      assert.deepEqual(completed.assignments.find(a => a.personId === person.id), individual.assignments[0]);
      const remaining = completed.assignments.find(a => a.personId === colleague.id);
      assert.equal(remaining.status, 'Выполнено');
      assert(remaining.startedAt instanceof Date && remaining.completedAt instanceof Date);
      const retried = await service.setCreatedStatus(mixed.id, { status: 'Выполнено' }, director);
      assert.deepEqual(retried.assignments, completed.assignments);
      const personalReset = await service.setStatus(mixed.id, { status: 'Назначено' }, employee);
      assert.equal(personalReset.status, 'В работе');
      assert.equal(personalReset.assignments[0].completedAt, null);
      assert.deepEqual((await service.findOne(mixed.id, director)).assignments.find(a => a.personId === colleague.id), remaining);

      const controlled = await service.create({ ...dto, assigneeIds: [person.id, colleague.id] }, deputy);
      await assert.rejects(service.setCompanyStatus(controlled.id, { status: 'В работе' }, employee), /Forbidden/);
      await assert.rejects(service.setCompanyStatus(deputyOwn.id, { status: 'В работе' }, director), /не найдена/);
      await assert.rejects(service.setCreatedStatus(controlled.id, { status: 'В работе' }, director), /может постановщик/);
      const controlStarted = await service.setCompanyStatus(controlled.id, { status: 'В работе' }, director);
      assert.equal(controlStarted.status, 'В работе');
      assert(controlStarted.assignments.every(a => a.status === 'В работе' && a.startedAt instanceof Date));
      const controlCompleted = await service.setCompanyStatus(controlled.id, { status: 'Выполнено' }, director);
      assert.equal(controlCompleted.status, 'Выполнено');
      assert(controlCompleted.assignments.every(a => a.status === 'Выполнено' && a.completedAt instanceof Date));
      const reopened = await service.setCompanyStatus(controlled.id, { status: 'В работе' }, director);
      assert.equal(reopened.status, 'В работе');
      for (const assignment of reopened.assignments) {
        assert.equal(assignment.status, 'В работе');
        assert.equal(assignment.completedAt, null);
        assert.deepEqual(assignment.startedAt, controlStarted.assignments.find(a => a.id === assignment.id).startedAt);
      }
      const reset = await service.setCompanyStatus(controlled.id, { status: 'Назначено' }, director);
      assert.equal(reset.status, 'Назначено');
      assert(reset.assignments.every(a => a.status === 'Назначено' && a.startedAt === null && a.completedAt === null));
      assert.equal((await service.setCompanyStatus(controlled.id, { status: 'Выполнено' }, director)).status, 'Выполнено');
      assert.equal((await service.setCompanyStatus(controlled.id, { status: 'Назначено' }, director)).status, 'Назначено');

      const organization = await tx.organization.create({ data: { name: 'Team scope QA' } });
      const department = await tx.department.create({ data: { name: 'Managed team', organizationId: organization.id } });
      await tx.person.update({ where: { id: person.id }, data: { departmentId: department.id } });
      const teamManager = { ...employee, role: 'MANAGER', departmentId: department.id };
      const branchDirector = { ...teamManager, role: 'BRANCH_DIRECTOR', managedOrganizationId: organization.id };
      const shared = await service.create({ ...dto, assigneeIds: [person.id, colleague.id] }, director);
      const outside = await service.create({ ...dto, assigneeIds: [colleague.id] }, director);
      await assert.rejects(service.setTeamStatus(shared.id, { status: 'Выполнено' }, employee), /доступны руководителям/);
      await assert.rejects(service.setTeamStatus(outside.id, { status: 'Выполнено' }, teamManager), /не найдена/);
      await assert.rejects(service.setTeamStatus(shared.id, { status: 'Выполнено' }, { ...teamManager, departmentId: null }), /не найдена/);
      const teamCompleted = await service.setTeamStatus(shared.id, { status: 'Выполнено' }, teamManager);
      assert.equal(teamCompleted.status, 'Выполнено');
      assert.deepEqual(teamCompleted.assignments.map(a => a.personId), [person.id]);
      const overall = await service.findOne(shared.id, director);
      assert.equal(overall.status, 'В работе');
      const untouched = overall.assignments.find(a => a.personId === colleague.id);
      assert.equal(untouched.status, 'Назначено');
      assert.equal(untouched.startedAt, null);
      const teamReset = await service.setTeamStatus(shared.id, { status: 'Назначено' }, branchDirector);
      assert.equal(teamReset.status, 'Назначено');
      assert(teamReset.assignments.every(a => a.startedAt === null && a.completedAt === null));
      assert.equal((await service.findOne(shared.id, director)).status, 'Назначено');
      throw rollback;
    }, { timeout: 20000 });
  } catch (error) { if (error !== rollback) throw error; }
  console.log('PASS: personal isolation, author/company transitions, scoped team transitions and overall status; all database writes rolled back.');
}
run().finally(() => prisma.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
