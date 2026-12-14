// Real service/database checks. All employees, orders and messages are rolled back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { DocumentsService } = require('../dist/documents/documents.service');
const { DocumentWorkflowService } = require('../dist/documents/document-workflow.service');
const { CommunityService } = require('../dist/community/community.service');
const { BirthdayAnnouncementsService } = require('../dist/community/birthday-announcements.service');
const { PeopleImportService } = require('../dist/people/people-import.service');
const { companyDay } = require('../dist/community/employee-events');
const db = new PrismaClient();
const rollback = new Error('ROLLBACK_EMPLOYEE_ADMISSION_QA');
const results = [];
(async () => {
  try {
    await db.$transaction(async tx => {
      const client = new Proxy(tx, { get(target, key) { return key === '$transaction' ? fn => fn(client) : Reflect.get(target, key); } });
      const tag = randomUUID();
      const org = await tx.organization.create({ data: { name: 'QA admission ' + tag } });
      const branch = await tx.department.create({ data: { name: 'QA branch ' + tag, organizationId: org.id } });
      const team = await tx.department.create({ data: { name: 'QA team ' + tag, organizationId: org.id, parentId: branch.id } });
      const actors = {};
      for (const [index, role] of ['HR', 'BRANCH_DIRECTOR', 'NONE'].entries()) {
        const p = await tx.person.create({ data: { name: `QA ${role} ${tag}`, iin: '90111111111' + index, departmentId: role === 'BRANCH_DIRECTOR' ? branch.id : team.id } });
        const u = await tx.user.create({ data: { name: p.name, role, email: `${role}-${tag}@test.invalid`, password: 'test-only', personId: p.id } });
        actors[role] = { userId: u.id, email: u.email, role, personId: p.id, departmentId: p.departmentId };
      }
      const hr = actors.HR, leader = actors.BRANCH_DIRECTOR;
      const documents = new DocumentsService(client);
      const community = new CommunityService(client);
      const workflow = new DocumentWorkflowService(client, documents, { configured: () => true, verify: async cms => {
        assert.equal(cms, 'TEST-ONLY-NOT-A-REAL-SIGNATURE');
        return { signerName: 'QA signer', serialNumber: 'TEST-ONLY' };
      } });
      const sign = async (id, actor) => {
        const payload = await workflow.payload(id, actor);
        return workflow.sign(id, { hash: payload.hash, cms: 'TEST-ONLY-NOT-A-REAL-SIGNATURE' }, actor);
      };
      const date = companyDay();
      const birthDate = '2000-' + date.slice(5);
      const dto = {
        type: 'HR_CHANGE', clientDraftKey: randomUUID(), departmentId: team.id,
        newEmployee: { name: 'QA new employee ' + tag, iin: '902222222222', birthDate, phone: '+77001234567', email: 'qa@test.invalid' },
        startDate: date, subject: 'Приказ о приёме', comment: 'Принять на работу',
        data: { hrKind: 'HIRE', position: 'Инженер', reason: 'Трудовой договор', schedule: '5/2', probation: 'Без испытания', newSalary: 200000 },
      };
      await assert.rejects(documents.create(dto, actors.NONE), /кадровик/);
      const draft = await documents.create(dto, hr);
      assert.equal((await documents.create(dto, hr)).id, draft.id);
      assert.equal(await tx.person.count({ where: { iin: dto.newEmployee.iin } }), 1);
      await assert.rejects(documents.create({ ...dto, clientDraftKey: randomUUID() }, hr), /ИИН уже есть/);
      assert.equal((await documents.hireCandidates(hr)).some(p => p.id === draft.personId), true);
      assert.deepEqual(await community.employeeEvents({ ...actors.NONE, personId: draft.personId }), { welcome: false, birthday: null });
      assert.equal((await community.newcomers()).some(p => p.personId === draft.personId), false);
      assert.equal((await community.birthdayRecipients()).people.some(p => p.personId === draft.personId), false);
      results.push('atomic employee/order creation, retry idempotency, duplicate IIN and HR access');
      const check = await workflow.preflight(draft.id, hr);
      assert.equal(check.ready, true, JSON.stringify(check.issues));
      assert.deepEqual(check.route.map(p => p.id), [hr.userId, leader.userId]);
      await workflow.submit(draft.id, undefined, hr);
      await sign(draft.id, hr);
      assert.equal(await tx.employeeAdmission.findUnique({ where: { personId: draft.personId } }), null);
      assert.equal(await tx.communityMessage.count({ where: { id: 'employee-admission:' + draft.id } }), 0);
      await documents.reject(draft.id, { reason: 'QA уточнение', decision: 'return' }, leader);
      assert.equal(await tx.employeeAdmission.findUnique({ where: { personId: draft.personId } }), null);
      await documents.update(draft.id, { data: { ...draft.data, employeeProfile: { birthDate, phone: '+77007654321' } } }, hr);
      await workflow.submit(draft.id, undefined, hr);
      await sign(draft.id, hr);
      await sign(draft.id, leader);
      assert.equal((await documents.findOne(draft.id, hr)).status, 'Подписан');
      assert.equal((await tx.person.findUnique({ where: { id: draft.personId } })).hireRequired, false);
      assert.equal((await tx.dossier.findUnique({ where: { personId: draft.personId } })).phone, '+77007654321');
      assert.equal((await documents.hireCandidates(hr)).some(p => p.id === draft.personId), false);
      const message = await tx.communityMessage.findUnique({ where: { id: 'employee-admission:' + draft.id }, include: { channel: true } });
      assert.equal(message.channel.type, 'GLOBAL'); assert.equal(message.channel.isNews, true); assert.deepEqual(message.channel.allowedRoles, []);
      assert(message.text.includes(dto.newEmployee.name)); assert(!message.text.includes(dto.newEmployee.iin)); assert(!message.text.includes('200000')); assert(!message.text.includes(birthDate));
      await assert.rejects(sign(draft.id, leader));
      assert.equal(await tx.communityMessage.count({ where: { id: message.id } }), 1);
      assert((await community.newcomers()).some(p => p.personId === draft.personId));
      results.push('HR + division signatures, return/resubmit, no premature events, exactly one public announcement without private data');
      // Link the account after admission, just as future provisioning will do.
      const account = await tx.user.create({ data: { name: dto.newEmployee.name, email: `${tag}@test.invalid`, password: 'test-only', personId: draft.personId } });
      const employee = { userId: account.id, email: account.email, role: 'NONE', personId: draft.personId, departmentId: team.id };
      assert.deepEqual(await community.employeeEvents(employee), { welcome: true, birthday: date });
      await community.acknowledgeWelcome(actors.NONE);
      assert((await community.employeeEvents(employee)).welcome); // Another person cannot dismiss it.
      await community.acknowledgeWelcome(employee);
      assert.deepEqual(await new CommunityService(client).employeeEvents(employee), { welcome: false, birthday: date });
      await community.acknowledgeBirthday(date, employee);
      assert.deepEqual(await community.employeeEvents(employee), { welcome: false, birthday: null });
      const birthday = (await community.birthdayRecipients()).people.find(p => p.personId === draft.personId);
      assert.deepEqual(birthday, { personId: draft.personId, userId: employee.userId, name: dto.newEmployee.name });
      const announcements = new BirthdayAnnouncementsService(client, {
        birthdayRecipients: async () => ({ date, people: [birthday] }),
      });
      await announcements.publishToday();
      await announcements.publishToday();
      const messages = await tx.communityMessage.findMany({
        where: { authorId: 'community-birthday-author', text: { contains: birthday.name } },
        include: { channel: true },
      });
      assert.equal(messages.length, 1);
      const [{ channel }] = messages;
      assert.equal(channel.type, 'CHAT');
      assert.equal(channel.isNews, false);
      assert.deepEqual(new Set(channel.memberIds), new Set([employee.userId, 'community-birthday-author']));
      assert((await community.findChannels(employee)).some(item => item.id === channel.id));
      assert(!(await community.findChannels(hr)).some(item => item.id === channel.id));
      await assert.rejects(community.findMessages(channel.id, { ...hr, role: 'ADMIN' }));
      results.push('persistent welcome and birthday acknowledgement, private birthday delivery, duplicate protection and access isolation');
      const future = new Date(date + 'T00:00:00Z'); future.setUTCDate(future.getUTCDate() + 30);
      const futureOrder = await documents.create({ ...dto, clientDraftKey: randomUUID(), startDate: future.toISOString().slice(0, 10), newEmployee: { ...dto.newEmployee, name: 'QA future ' + tag, iin: '903333333333' } }, hr);
      await workflow.submit(futureOrder.id, undefined, hr); await sign(futureOrder.id, hr); await sign(futureOrder.id, leader);
      assert.deepEqual(await community.employeeEvents({ ...employee, personId: futureOrder.personId }), { welcome: false, birthday: null });
      assert.equal((await community.birthdayRecipients()).people.some(p => p.personId === futureOrder.personId), false);
      results.push('future hire does not receive an early welcome');
      const importer = new PeopleImportService(client);
      const csv = `ФИО;ИИН;Подразделение\nQA import ${tag};904444444444;${team.name}`;
      assert.equal((await importer.importFromCsv(csv, hr)).created, 1);
      const imported = await tx.person.findFirst({ where: { iin: '904444444444' } });
      assert.equal(imported.hireRequired, true);
      await tx.person.update({ where: { id: imported.id }, data: { hireRequired: false } });
      assert.equal((await importer.importFromCsv(csv, hr)).updated, 1);
      assert.equal((await tx.person.findUnique({ where: { id: imported.id } })).hireRequired, false);
      results.push('new imported employees enter the HR queue; repeated imports do not reopen admission');
      const sibling = await tx.department.create({ data: { name: 'QA sibling ' + tag, organizationId: org.id } });
      const namesake = await tx.person.create({ data: { name: imported.name, iin: '904444444445', position: 'Keep', departmentId: sibling.id } });
      const sameIin = `ФИО;ИИН;Подразделение\n${namesake.name};${namesake.iin};${team.name}`;
      const scopedActor = { ...hr, role: 'DEPUTY' };
      assert.equal((await importer.importFromCsv(sameIin, scopedActor)).errors.length, 1);
      assert.equal((await importer.importFromCsv(sameIin, hr)).updated, 1);
      assert.equal((await tx.person.findUnique({ where: { id: namesake.id } })).departmentId, sibling.id);
      assert.equal((await tx.person.findUnique({ where: { id: namesake.id } })).position, 'Keep');
      assert.equal((await importer.importFromCsv(csv.replace(team.name, sibling.name), scopedActor)).errors.length, 1);
      const repeated = `${imported.name};904444444446;${team.name}`;
      assert.deepEqual(await importer.importFromCsv(`ФИО;ИИН;Подразделение\n${repeated}\n${repeated}`, hr), { created: 1, updated: 1, errors: [] });
      assert.equal((await importer.importFromCsv(`ФИО;Подразделение\n${imported.name};${team.name}`, hr)).errors.length, 1);
      results.push('CSV preserves departments and fields, distinguishes namesakes, respects actor scope and handles repeated rows');
      const unassigned = await tx.person.create({ data: { name: 'QA unassigned ' + tag, hireRequired: true } });
      const importedOrder = await documents.create({ ...dto, clientDraftKey: randomUUID(), newEmployee: undefined, personId: unassigned.id, data: { ...dto.data, employeeIin: '905555555555', employeeProfile: { birthDate } } }, hr);
      await workflow.submit(importedOrder.id, undefined, hr); await sign(importedOrder.id, hr); await sign(importedOrder.id, leader);
      const assigned = await tx.person.findUnique({ where: { id: unassigned.id } });
      assert.equal(assigned.departmentId, team.id); assert.equal(assigned.iin, '905555555555'); assert.equal(assigned.hireRequired, false);
      assert((await tx.communityMessage.findUnique({ where: { id: 'employee-admission:' + importedOrder.id } })).text.includes(team.name));
      results.push('imported employee without department/IIN can be completed in the hire order');
      throw rollback;
    }, { timeout: 60000 });
  } catch (error) { if (error !== rollback) throw error; }
  console.log(JSON.stringify({ ok: true, rolledBack: true, checks: results }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
