// Tests actual SQL filters and submission guards; all writes are rolled back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID, randomInt } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { DocumentsService } = require('../dist/documents/documents.service');
const { DocumentWorkflowService } = require('../dist/documents/document-workflow.service');
const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_PREFLIGHT_TEST');
const ids = Array.from({ length: 5 }, () => randomUUID());
const [author, manager, director, hr, accountant] = ids;
const fakeIin = () => String(randomInt(900000000000, 999999999999));
async function run() {
  try {
    await prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { return key === '$transaction' ? callback => callback(tx) : Reflect.get(target, key); } });
      const org = await tx.organization.create({ data: { name: 'Preflight test' } });
      const dept = await tx.department.create({ data: { name: 'Preflight test', organizationId: org.id } });
      const person = await tx.person.create({ data: { name: 'Preflight test', departmentId: dept.id } });
      const other = await tx.person.create({ data: { name: 'Group trip participant', departmentId: dept.id } });
      for (const [id, role] of [[author, 'NONE'], [manager, 'MANAGER'], [director, 'BRANCH_DIRECTOR'], [hr, 'HR'], [accountant, 'ACCOUNTING']]) {
        const linked = id === author ? person : await tx.person.create({data:{name:'QA signer',departmentId:dept.id,iin:fakeIin()}});
        await tx.user.create({ data: { id, email: `${id}@preflight.invalid`, name: 'Preflight test', password: 'not-a-valid-hash', role, personId:linked.id } });
      }
      for (const [documentType, specialist] of [['LEAVE', hr], ['LETTER', accountant]]) {
        await tx.approvalRule.create({ data: { name: 'QA preflight', documentType, departmentId: dept.id, approverIds: [manager, specialist, director], createdBy: director } });
      }
      const user = { userId: ids[0], role: 'NONE', email: 'test@preflight.invalid', personId: person.id, departmentId: dept.id };
      const documents = new DocumentsService(db);
      const workflow = new DocumentWorkflowService(db, documents, { configured: () => false });
      const create = data => tx.document.create({ data: { type: 'LETTER', status: 'Черновик', authorId: ids[0], personId: person.id, departmentId: dept.id, subject: 'Тема', comment: 'Содержание', ...data } });
      const doc = await create({ subject: '', comment: '{{номер}}', amount: -1, data: { template: 'payment' } });
      const result = await workflow.preflight(doc.id, user);
      assert.equal(result.ready, false);
      for (const field of ['subject', 'comment', 'amount', 'attachments']) assert(result.issues.some(issue => issue.field === field), JSON.stringify(result.issues));
      assert.equal((await tx.document.findUnique({ where: { id: doc.id } })).status, 'Черновик');
      assert.equal(await tx.documentSigning.count({ where: { documentId: doc.id } }), 0);
      await assert.rejects(workflow.submit(doc.id, ids[1], user, ids[2]), /счёт/);
      await tx.document.update({ where: { id: doc.id }, data: { subject: 'Готовый документ', comment: 'Содержание', amount: 100, data: {} } });
      await tx.person.update({ where: { id: person.id }, data: { iin: fakeIin() } });
      const ready = await workflow.preflight(doc.id, user);
      assert.equal(ready.ready, true, JSON.stringify(ready.issues));
      assert.deepEqual(ready.route.map(step => step.id), [author, manager, accountant, director]);
      await tx.user.update({ where: { id: accountant }, data: { isActive: false } });
      await assert.rejects(workflow.submit(doc.id, undefined, user), /Профильный согласующий/);
      assert.equal(await tx.documentSigning.count({ where: { documentId: doc.id } }), 0);
      await tx.user.update({ where: { id: accountant }, data: { isActive: true } });
      assert.equal((await workflow.submit(doc.id, undefined, user)).status, 'На подпись автора');

      const period = { startDate: new Date('2030-01-10'), endDate: new Date('2030-01-12') };
      const leave = await create({ type: 'LEAVE', ...period, data: { kind: 'отпуск' } });
      const vacation = await tx.vacation.create({ data: { personId: person.id, departmentId: dept.id, ...period, status: 'В отпуске' } });
      assert((await workflow.preflight(leave.id, user)).issues.some(issue => issue.code === 'date.conflict'));
      await tx.vacation.delete({ where: { id: vacation.id } });
      const trip = await create({ type: 'TRIP', status: 'Подписан', personId: other.id, ...period, data: { employees: [{ personId: other.id }, { personId: person.id }] } });
      await tx.documentSigning.create({ data: { documentId: trip.id, content: 'Test fixture', hash: 'test', verifiedAt: new Date() } });
      assert((await workflow.preflight(leave.id, user, ids[1], ids[2])).issues.some(issue => issue.code === 'date.conflict'));
      await tx.document.update({ where: { id: trip.id }, data: { status: 'На подпись' } });
      assert.equal((await workflow.preflight(leave.id, user, ids[1], ids[2])).ready, true);
      const missing = `${randomUUID()}.pdf`;
      await tx.documentAttachment.create({ data: { documentId: leave.id, originalName: 'Missing fixture', fileName: missing, path: `/uploads/${missing}` } });
      assert((await workflow.preflight(leave.id, user, ids[1], ids[2])).issues.some(issue => issue.code === 'attachment.unavailable'));
      throw rollback;
    }, { timeout: 20000 });
  } catch (error) { if (error !== rollback) throw error; }
  assert.equal(await prisma.user.count({ where: { id: { in: ids } } }), 0);
  console.log('PASS: read-only checklist, guarded submit, inactive signer, existing vacation and confirmed group-trip conflict, missing attachment; all writes rolled back');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
