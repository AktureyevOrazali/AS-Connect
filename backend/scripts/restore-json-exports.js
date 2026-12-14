// Recover API exports after restoring the PostgreSQL backup and applying migrations.
// Does not delete rows or invent missing account credentials.
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });
const { PrismaClient } = require('@prisma/client');
const { isUUID } = require('class-validator');
const prisma = new PrismaClient();
const root = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, '../../archives/local-data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8').replace(/^\uFEFF/, ''));

async function restore() {
  const people = read('people5.json');
  const records = read('records4.json');
  const summary = read('summary3.json');
  const departments = new Map(people.filter((person) => person.department && isUUID(person.department.id)).map((person) => [person.department.id, person.department]));
  function visit(node, organizationId, parentId = null) {
    if (node.type === 'department' && isUUID(node.id) && isUUID(organizationId) && !departments.has(node.id)) {
      departments.set(node.id, { id: node.id, name: node.name, organizationId, parentId });
    }
    for (const child of node.children || []) visit(child, organizationId, node.type === 'department' ? node.id : parentId);
  }
  for (const organization of summary.organizations) visit(organization, organization.id);
  await prisma.$transaction(async (tx) => {
    const existingOrganizations = new Set((await tx.organization.findMany({ select: { id: true } })).map((row) => row.id));
    for (const organization of summary.organizations) {
      // Summary nodes such as "unknown" are aggregate labels, not database records.
      if (isUUID(organization.id) && !existingOrganizations.has(organization.id)) {
        await tx.organization.create({ data: { id: organization.id, name: organization.name } });
      }
    }
    // Create all parents first, then restore the original hierarchy in a second pass.
    for (const department of departments.values()) {
      await tx.department.upsert({ where: { id: department.id }, create: { id: department.id, name: department.name, organizationId: department.organizationId }, update: {} });
    }
    for (const department of departments.values()) {
      await tx.department.update({ where: { id: department.id }, data: { parentId: department.parentId ?? null } });
    }
    const existingPeople = new Map((await tx.person.findMany({ select: { id: true, updatedAt: true } })).map((row) => [row.id, row.updatedAt]));
    const personKeys = ['id', 'legacyId', 'name', 'iin', 'position', 'cardNumber', 'photo', 'status', 'portal', 'departmentId'];
    for (const person of people) {
      if (existingPeople.has(person.id) && existingPeople.get(person.id) > new Date(person.updatedAt)) continue;
      const data = Object.fromEntries(personKeys.filter((key) => person[key] !== undefined).map((key) => [key, person[key]]));
      data.createdAt = new Date(person.createdAt);
      data.updatedAt = new Date(person.updatedAt);
      await tx.person.upsert({ where: { id: person.id }, create: data, update: data });
    }
    const existingRecords = new Map((await tx.timesheetRecord.findMany({ select: { id: true, updatedAt: true } })).map((row) => [row.id, row.updatedAt]));
    const recordKeys = ['id', 'personId', 'departmentId', 'arrival', 'departure', 'breaks', 'hours', 'type', 'comment', 'source'];
    for (const record of records) {
      if (existingRecords.has(record.id) && existingRecords.get(record.id) > new Date(record.updatedAt)) continue;
      const data = Object.fromEntries(recordKeys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]));
      data.date = new Date(record.date);
      data.createdAt = new Date(record.createdAt);
      data.updatedAt = new Date(record.updatedAt);
      await tx.timesheetRecord.upsert({ where: { id: record.id }, create: data, update: data });
    }
  }, { timeout: 120000 });
  console.log(JSON.stringify({ people: await prisma.person.count(), departments: await prisma.department.count(), records: await prisma.timesheetRecord.count() }));
}
restore().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
