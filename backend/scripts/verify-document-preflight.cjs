// Tests actual SQL filters and submission guards; all writes are rolled back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { DocumentsService } = require('../dist/documents/documents.service');
const { DocumentWorkflowService } = require('../dist/documents/document-workflow.service');
const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_PREFLIGHT_TEST');
const ids = Array.from({ length: 3 }, () => randomUUID());
async function run() {
  try {
    await prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { return key === '$transaction' ? callback => callback(tx) : Reflect.get(target, key); } });
      const org = await tx.organization.create({ data: { name: 'Preflight test' } });
      const dept = await tx.department.create({ data: { name: 'Preflight test', organizationId: org.id } });
      const person = await tx.person.create({ data: { name: 'Preflight test', departmentId: dept.id } });
      const other = await tx.person.create({ data: { name: 'Group trip participant', departmentId: dept.id } });
      for (const [id, role] of [[ids[0], 'NONE'], [ids[1], 'MANAGER'], [ids[2], 'DIRECTOR']]) {
        const linked = id === ids[0] ? person : await tx.person.create({data:{name:'QA signer',departmentId:dept.id,iin:id===ids[1]?'000000000001':'000000000002'}});
        await tx.user.create({ data: { id, email: `${id}@preflight.invalid`, name: 'Preflight test', password: 'not-a-valid-hash', role, personId:linked.id } });
      }
      const user = { userId: ids[0], role: 'NONE', email: 'test@preflight.invalid', personId: person.id, departmentId: dept.id };
      const documents = new DocumentsService(db);
      const workflow = new DocumentWorkflowService(db, documents, { configured: () => false });
      const create = data => tx.document.create({ data: { type: 'LETTER', status: 'Черновик', authorId: ids[0], personId: person.id, departmentId: dept.id, subject: 'Тема', comment: 'Содержание', ...data } });
      const doc = await create({ subject: '', comment: '{{номер}}', amount: -1, data: { template: 'payment' } });
      const result = await workflow.preflight(doc.id, user);
      assert.equal(result.ready, false);
      for (const field of ['subject', 'comment', 'amount', 'attachments', 'route']) assert(result.issues.some(issue => issue.field === field));
      assert.equal((await tx.document.findUnique({ where: { id: doc.id } })).status, 'Черновик');
      assert.equal(await tx.documentSigning.count({ where: { documentId: doc.id } }), 0);
      await assert.rejects(workflow.submit(doc.id, ids[1], user, ids[2]), /счёт/);
      await tx.document.update({ where: { id: doc.id }, data: { subject: 'Готовый документ', comment: 'Содержание', amount: 100, data: {} } });
      assert.equal((await workflow.preflight(doc.id, user, ids[1], ids[2])).ready, true);
      await tx.user.update({ where: { id: ids[2] }, data: { isActive: false } });
      await assert.rejects(workflow.submit(doc.id, ids[1], user, ids[2]), /недоступный согласующий/);
      assert.equal(await tx.documentSigning.count({ where: { documentId: doc.id } }), 0);
      await tx.user.update({ where: { id: ids[2] }, data: { isActive: true } });
      assert.equal((await workflow.submit(doc.id, ids[1], user, ids[2])).status, 'На подпись');

      const period = { startDate: new Date('2030-01-10'), endDate: new Date('2030-01-12') };
      const leave = await create({ type: 'LEAVE', ...period, data: { kind: 'отпуск' } });
      const vacation = await tx.vacation.create({ data: { personId: person.id, departmentId: dept.id, ...period, status: 'В отпуске' } });
      assert((await workflow.preflight(leave.id, user, ids[1], ids[2])).issues.some(issue => issue.code === 'date.conflict'));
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
  console.log('PASS: real PostgreSQL read-only checklist, guarded submit, changed route, vacation/group-trip conflicts, missing attachment; all writes rolled back');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
