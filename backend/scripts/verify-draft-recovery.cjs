require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { DocumentsService } = require('../dist/documents/documents.service');
const prisma = new PrismaClient();
const rollback = new Error('ROLLBACK_DRAFT_TEST');
const owners = [randomUUID(), randomUUID()];
async function run() {
  try {
    await prisma.$transaction(async tx => {
      const db = new Proxy(tx, { get(target, key) { return key === '$transaction' ? callback => callback(tx) : Reflect.get(target, key); } });
      const org = await tx.organization.create({ data: { name: 'Draft recovery test' } });
      const dept = await tx.department.create({ data: { name: 'Draft recovery test', organizationId: org.id } });
      const person = await tx.person.create({ data: { name: 'Draft recovery test', departmentId: dept.id } });
      for (const id of owners) await tx.user.create({ data: { id, email: `${id}@draft-test.invalid`, password: 'not-a-password-hash', name: 'Draft test', role: 'ADMIN' } });
      const request = id => ({ userId: id, role: 'ADMIN', email: `${id}@draft-test.invalid`, personId: null, departmentId: null });
      const service = new DocumentsService(db);
      const key = randomUUID();
      const dto = { type: 'LETTER', personId: person.id, departmentId: dept.id, subject: 'Original', comment: 'Text', clientDraftKey: key };
      const first = await service.create(dto, request(owners[0]));
      const repeated = await service.create({ ...dto, subject: 'Must not replace original' }, request(owners[0]));
      assert.equal(first.id, repeated.id); assert.equal(repeated.draftReused, true); assert.equal(repeated.subject, 'Original');
      assert.equal(await tx.document.count({ where: { authorId: owners[0], clientDraftKey: key } }), 1);
      assert.equal(await service.draftByKey(key, request(owners[1])), null);
      const other = await service.create(dto, request(owners[1]));
      assert.notEqual(other.id, first.id);
      const newer = await tx.document.update({ where: { id: first.id }, data: { subject: 'Newer server version', updatedAt: new Date(first.updatedAt.getTime() + 1000) } });
      await assert.rejects(service.update(first.id, { subject: 'Stale text', expectedUpdatedAt: first.updatedAt.toISOString() }, request(owners[0])), /уже изменён/);
      assert.equal((await tx.document.findUnique({ where: { id: first.id } })).subject, 'Newer server version');
      const updated = await service.update(first.id, { comment: 'Current edit', expectedUpdatedAt: newer.updatedAt.toISOString() }, request(owners[0]));
      assert.equal(updated.comment, 'Current edit');
      throw rollback;
    }, { timeout: 15000 });
  } catch (error) { if (error !== rollback) throw error; }
  assert.equal(await prisma.user.count({ where: { id: { in: owners } } }), 0);
  console.log('PASS: real PostgreSQL idempotent creation, per-author keys, private lookup and stale-version protection; all writes rolled back');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
