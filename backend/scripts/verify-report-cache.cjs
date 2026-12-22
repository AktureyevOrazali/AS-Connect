const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { performance } = require('node:perf_hooks');
require('dotenv').config({ path: ['.env.local', '.env'], quiet: true });
const { PrismaService } = require('../dist/prisma/prisma.service');
const { ReportCacheService } = require('../dist/common/report-cache.service');
const { TimesheetService } = require('../dist/timesheet/timesheet.service');
const { OperationsService } = require('../dist/operations/operations.service');
const db = new PrismaService();
const rollback = new Error('intentional rollback');
const revision = async client => (await client.$queryRaw`SELECT "version" FROM "ReportRevision" WHERE "id" = 1`)[0].version;
(async () => {
  try {
    const before = await revision(db);
    await db.$transaction(async tx => {
      const user = await tx.user.create({ data: { email: `${randomUUID()}@test.invalid`, name: 'Проверка кэша отчётов', password: 'not-a-login-password', role: 'DIRECTOR' } });
      const actor = { userId: user.id, email: user.email, role: user.role, personId: null, departmentId: null };
      const organization = await tx.organization.create({ data: { name: 'Учебная проверка отчётов ' + randomUUID() } });
      for (let index = 1; index <= 2; index++) {
        const department = await tx.department.create({ data: { name: 'QA отдел ' + index, organizationId: organization.id } });
        const person = await tx.person.create({ data: { name: 'QA сотрудник ' + index, departmentId: department.id } });
        await tx.timesheetRecord.create({ data: { personId: person.id, departmentId: department.id, date: new Date('2024-08-12'), arrival: '09:00', departure: '18:00', hours: 7, type: 'work' } });
      }
      const filters = { year: 2024, month: 8, organizationId: organization.id };
      const cache = new ReportCacheService(tx);
      const cached = new TimesheetService(tx, cache);
      const plain = new TimesheetService(tx);
      const operations = new OperationsService(tx, {}, cached, cache);
      const uncachedOperations = new OperationsService(tx, {}, plain);
      for (const method of ['getSummary', 'getAttendanceReport', 'getBreaksReport']) {
        const expected = await plain[method](filters);
        const actual = await cached[method](filters);
        assert.deepEqual(actual, expected, method + ' response changed');
        const start = performance.now();
        assert.deepEqual(await cached[method](filters), expected);
        console.log('PASS', method, 'identical response, warm call', Math.round(performance.now() - start), 'ms');
      }
      const month = `${filters.year}-${String(filters.month).padStart(2, '0')}`;
      assert.deepEqual(await operations.reviews(month, undefined, actor), await uncachedOperations.reviews(month, undefined, actor));
      console.log('PASS review report identical');
      const report = await plain.getAttendanceReport(filters);
      const departments = [...new Set(report.days.map(d => d.departmentId).filter(Boolean))].slice(0, 2);
      assert.equal(departments.length, 2, 'Need two departments with actual attendance');
      for (const departmentId of departments) {
        const manager = { ...actor, role: 'MANAGER', departmentId };
        const expected = await plain.getAttendanceReport(filters, manager);
        const actual = await cached.getAttendanceReport(filters, manager);
        assert(actual.days.length > 0);
        assert(actual.days.every(day => day.departmentId === departmentId));
        assert.deepEqual(actual, expected);
      }
      assert.equal((await cached.getAttendanceReport(filters, { ...actor, role: 'MANAGER', departmentId: null })).days.length, 0);
      assert.equal((await cached.getAttendanceReport({ ...filters, personId: 'not-a-person' })).days.length, 0);
      console.log('PASS company, two department scopes, missing scope and person filter isolated');

      const initial = await cached.getSummary(filters);
      const person = await tx.person.findFirst({ where: { department: { organizationId: organization.id } } });
      assert(person);
      await tx.person.update({ where: { id: person.id }, data: { name: 'Тест обновления отчёта ' + randomUUID() } });
      assert.notDeepEqual(await cached.getSummary(filters), initial);
      assert.deepEqual(await cached.getSummary(filters), await plain.getSummary(filters));
      console.log('PASS source edit refreshes an existing cached report immediately');
      for (const table of ['Person', 'Department', 'Organization', 'TimesheetRecord', 'skud_events',
        'EmployeeSchedule', 'TimesheetSettings', 'Vacation', 'Document', 'DocumentSigning',
        'TimesheetReview', 'IntegrationSettings', 'User']) {
        const previous = await revision(tx);
        // Statement-level triggers must also cover bulk/direct SQL source changes.
        await tx.$executeRawUnsafe(`DELETE FROM "${table}" WHERE false`);
        assert.equal(await revision(tx), previous + 1n, table + ' trigger');
      }
      console.log('PASS all 13 source tables invalidate through database triggers');
      throw rollback;
    }, { timeout: 120000, maxWait: 10000 }).catch(error => { if (error !== rollback) throw error; });
    assert.equal(await revision(db), before, 'A rollback must preserve the committed revision');
    console.log('PASS transaction rollback preserves source data and committed report revision');
  } finally { await db.$disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
