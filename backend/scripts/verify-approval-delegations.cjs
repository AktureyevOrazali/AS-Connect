// Exercises the real PostgreSQL schema; every test write is rolled back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { ApprovalDelegationsService } = require('../dist/documents/approval-delegations.service');
const { DocumentsService } = require('../dist/documents/documents.service');
const { DocumentWorkflowService } = require('../dist/documents/document-workflow.service');
const { activeDelegationWhere, delegationInclude } = require('../dist/documents/approval-access');
const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_TEST');
const ids = Array.from({ length: 4 }, () => randomUUID());
const [principal, deputy, second, author] = ids;
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Qyzylorda' }).format(new Date());
const request = (id, role) => ({ userId: id, role, email: `${id}@delegation-test.invalid`, personId: null, departmentId: null });
async function run() {
  try {
    await prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { return key === '$transaction' ? callback => callback(tx) : Reflect.get(target, key); } });
      for (const [id, role] of [[principal, 'MANAGER'], [deputy, 'HR'], [second, 'DIRECTOR'], [author, 'NONE']]) {
        await tx.user.create({ data: { id, email: `${id}@delegation-test.invalid`, password: 'not-a-valid-password-hash', name: 'Тест замещения', role } });
      }
      const signerPerson=await tx.person.create({data:{name:'QA signing deputy',iin:String(require('node:crypto').randomInt(900000000000, 999999999999))}});
      await tx.user.update({where:{id:deputy},data:{personId:signerPerson.id}});
      const service = new ApprovalDelegationsService(db);
      const grant = await service.create({ deputyId: deputy, startDate: today, endDate: today, reason: 'Тест транзакции' }, request(principal, 'MANAGER'));
      await assert.rejects(service.create({ deputyId: second, startDate: today, endDate: today, reason: 'Пересечение' }, request(principal, 'MANAGER')), /пересекается/);
      await assert.rejects(service.create({ deputyId: second, startDate: today, endDate: today, reason: 'Цепочка' }, request(deputy, 'HR')), /цепочку/);
      assert.equal((await tx.approvalDelegation.findMany({ where: { ...activeDelegationWhere(), id: grant.id }, include: delegationInclude })).length, 1);

      const org = await tx.organization.create({ data: { name: 'Тест замещения' } });
      const dept = await tx.department.create({ data: { name: 'Тест замещения', organizationId: org.id } });
      const person = await tx.person.create({ data: { name: 'Тест замещения', departmentId: dept.id } });
      const doc = await tx.document.create({ data: { type: 'LETTER', status: 'На подпись', stage: 1, subject: 'Тест замещения', authorId: author, personId: person.id, departmentId: dept.id, approverId: principal, submittedAt: new Date() } });
      const content = JSON.stringify({ approvalRoute: [{ position: 1 }, { position: 2, days: 3 }] });
      const hash = 'a'.repeat(64);
      await tx.documentSigning.create({ data: { documentId: doc.id, hash, content } });
      await tx.approvalStep.createMany({ data: [{ documentId: doc.id, position: 1, userId: principal, startedAt: new Date() }, { documentId: doc.id, position: 2, userId: second }] });
      const documents = new DocumentsService(db);
      let verifications = 0;
      const workflow = new DocumentWorkflowService(db, documents, { verify: async () => { verifications++; return { signerName: 'Тестовый сертификат', serialNumber: 'test' }; } });
      const visible = await documents.findOne(doc.id, request(deputy, 'HR'));
      assert.equal(visible.approvalAccess.canAct, true);
      const result = await workflow.sign(doc.id, { hash, cms: 'TEST_ONLY' }, request(deputy, 'HR'));
      assert.equal(result.approverId, second);
      assert.equal(result.approvalSteps[0].userId, principal);
      assert.equal(result.approvalSteps[0].actedById, deputy);
      assert.equal(result.signatures[0].actingFor.id, principal);
      assert.equal((await tx.documentSigning.findUnique({ where: { documentId: doc.id } })).content, content);

      const legacy = await tx.document.create({ data: { type: 'LETTER', status: 'На подпись', stage: 1, subject: 'Legacy delegation test', authorId: author, personId: person.id, departmentId: dept.id, approverId: principal } });
      const returned = await documents.reject(legacy.id, { reason: 'Тест возврата' }, request(deputy, 'HR'));
      assert.equal(returned.status, 'Отклонено');
      assert.equal(returned.approvalSteps[0].actedById, deputy);

      const another = await service.create({ deputyId: deputy, startDate: today, endDate: today, reason: 'Второе замещение' }, request(second, 'DIRECTOR'));
      await assert.rejects(workflow.sign(doc.id, { hash, cms: 'TEST_ONLY' }, request(deputy, 'HR')), /вашей подписи/);
      assert.equal(verifications, 1);
      await service.revoke(grant.id, request(principal, 'MANAGER'));
      await service.revoke(another.id, request(second, 'DIRECTOR'));
      assert.equal((await tx.approvalDelegation.findMany({ where: { ...activeDelegationWhere(), id: { in: [grant.id, another.id] } } })).length, 0);
      throw rollback;
    }, { timeout: 20000 });
  } catch (error) { if (error !== rollback) throw error; }
  assert.equal(await prisma.user.count({ where: { id: { in: ids } } }), 0);
  console.log('PASS: real PostgreSQL delegation creation, overlap/chain protection, delegated step, immutable snapshot, double-sign prevention, revocation; all writes rolled back');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
