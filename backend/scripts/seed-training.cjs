const { PrismaClient } = require('@prisma/client');
const { randomBytes } = require('node:crypto');
const { readFile, writeFile } = require('node:fs/promises');
const { join } = require('node:path');
const bcrypt = require('bcrypt');

const organizationId = process.env.TEST_WORKFLOW_ORGANIZATION_ID;
const database = new URL(process.env.DATABASE_URL);
if (
  process.env.AZIA_TRAINING_STAND !== 'true' ||
  process.env.NODE_ENV !== 'development' ||
  database.hostname !== '127.0.0.1' ||
  database.port !== '55439' ||
  database.pathname !== '/azia_training' ||
  !organizationId
) throw new Error('Select the dedicated training PostgreSQL database before seeding.');

const accounts = [
  { role: 'NONE', login: 'training-employee', name: 'Учебный сотрудник' },
  { role: 'MANAGER', login: 'training-manager', name: 'Учебный руководитель отдела' },
  { role: 'HR', login: 'training-hr', name: 'Учебный кадровик' },
  { role: 'ACCOUNTING', login: 'training-accounting', name: 'Учебный бухгалтер' },
  { role: 'BRANCH_DIRECTOR', login: 'training-branch', name: 'Учебный директор филиала' },
];
const credentials = join(process.cwd(), 'access.json');
const db = new PrismaClient();

async function seed() {
  if (await db.organization.count({ where: { id: { not: organizationId } } })) {
    throw new Error('Another organization exists in the training database.');
  }
  await writeFile(credentials, JSON.stringify({
    url: 'http://127.0.0.1:5184',
    password: randomBytes(18).toString('base64url'),
    accounts,
  }, null, 2), { flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const { password } = JSON.parse(await readFile(credentials, 'utf8'));
  const passwordHash = await bcrypt.hash(password, 12);
  await db.$transaction(async (tx) => {
    await tx.organization.upsert({
      where: { id: organizationId },
      update: {},
      create: { id: organizationId, name: 'ТЕСТ · Учебный AS-Connect', city: 'Шымкент' },
    });
    const branchId = '0bbb0000-0000-4000-8000-000000000001';
    const departmentId = '0bbb0000-0000-4000-8000-000000000002';
    const branch = await tx.department.upsert({
      where: { id: branchId },
      update: {},
      create: { id: branchId, name: 'Учебный филиал', organizationId },
    });
    const department = await tx.department.upsert({
      where: { id: departmentId },
      update: {},
      create: { id: departmentId, name: 'Учебный отдел', organizationId, parentId: branch.id },
    });
    const users = {};
    for (const [index, account] of accounts.entries()) {
      const personId = '0bbb0000-0000-4000-8000-00000000001' + index;
      const person = await tx.person.upsert({
        where: { id: personId },
        update: {},
        create: {
          id: personId,
          name: account.name,
          position: account.name,
          iin: String(index + 1).padStart(12, '0'),
          portal: true,
          departmentId: account.role === 'BRANCH_DIRECTOR' ? branch.id : department.id,
        },
      });
      users[account.role] = await tx.user.upsert({
        where: { email: account.login + '@test.invalid' },
        update: { password: passwordHash, isActive: true, mustChangePassword: false },
        create: { ...account, email: account.login + '@test.invalid', password: passwordHash, personId: person.id },
      });
    }
    const rules = [
      ['LEAVE', 'HR'], ['HR_CHANGE', 'HR'], ['LETTER', 'HR'],
      ['LETTER', 'ACCOUNTING'], ['TRIP', 'ACCOUNTING'], ['ADVANCE', 'ACCOUNTING'],
    ];
    for (const [index, [documentType, specialist]] of rules.entries()) {
      const id = '0bbb0000-0000-4000-8000-00000000002' + index;
      const approverIds = [users.MANAGER.id, users[specialist].id, users.BRANCH_DIRECTOR.id];
      await tx.approvalRule.upsert({
        where: { id },
        update: { approverIds, active: true },
        create: {
          id, name: 'Учебный маршрут ' + documentType + ' / ' + specialist,
          documentType, departmentId: department.id, approverIds, stepDays: [3, 3, 3],
          createdBy: users.BRANCH_DIRECTOR.id,
        },
      });
    }
    const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Qyzylorda' }).slice(0, 7) + '-01';
    const eventDate = new Date(date);
    for (const [index, [role, arrival, departure, hours]] of [
      ['NONE', '09:25', '18:00', 6.58],
      ['MANAGER', '08:55', '17:35', 6.58],
      ['BRANCH_DIRECTOR', '08:55', '18:04', 7],
    ].entries()) {
      const user = users[role];
      const unit = role === 'BRANCH_DIRECTOR' ? branch.id : department.id;
      const id = '0bbb0000-0000-4000-8000-' + String(index + 1000) + date.replaceAll('-', '');
      await tx.timesheetRecord.updateMany({
        where: { id: 'training-' + role + '-' + date, personId: user.personId },
        data: { id },
      });
      await tx.timesheetRecord.upsert({
        where: { id },
        update: {},
        create: { id, personId: user.personId, departmentId: unit, date: eventDate, arrival, departure, hours, type: 'work', comment: 'Учебные данные' },
      });
      for (const [direction, time] of [['entry', arrival], ['exit', departure]]) {
        const id = 'training-' + role + '-' + date + '-' + direction;
        await tx.skudEvent.upsert({
          where: { id },
          update: {},
          create: { id, employeeId: user.personId, eventDate, eventTime: new Date(date + 'T' + time + ':00+05:00'), eventTimeOnly: time, direction, deviceName: 'Учебный турникет' },
        });
      }
    }
  });
  console.log('Training data ready. Local credentials: access.json');
}

seed().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
