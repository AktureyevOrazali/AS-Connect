// Real PostgreSQL/service integration. All fixtures and test-only signatures roll back.
require('dotenv').config({ path: require('node:path').join(__dirname, '../.env'), quiet: true });
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { writeFile, unlink } = require('node:fs/promises');
const { join } = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { DocumentsService } = require('../dist/documents/documents.service');
const { DocumentWorkflowService } = require('../dist/documents/document-workflow.service');
const { AuthService } = require('../dist/auth/auth.service');
const { testSignatureSerial } = require('../dist/documents/test-signature');
const { OperationsService } = require('../dist/operations/operations.service');
const { TimesheetService } = require('../dist/timesheet/timesheet.service');
const { confirmedAbsences } = require('../dist/timesheet/confirmed-absence.util');
const { VacationsService } = require('../dist/vacations/vacations.service');
const { PlanningService } = require('../dist/operations/planning.service');
const { uploadsRoot } = require('../dist/common/paths');
const db = new PrismaClient();
const marker = 'QA personnel ' + randomUUID();
const rollback = new Error('ROLLBACK_PERSONNEL_QA');
const results = [];
const simulated = process.argv.includes('--simulated');
const receiptName = `qa-expense-${randomUUID()}.pdf`;
const receiptPath = join(uploadsRoot, receiptName);
let receiptCreated = false;
(async () => {
  try {
    await db.$transaction(async tx => {
      const client = new Proxy(tx, { get(target, key) { return key === '$transaction' ? fn => fn(client) : Reflect.get(target, key); } });
      const org = await tx.organization.create({ data: { name: simulated ? 'ТЕСТ · ' + marker : marker, city: 'Шымкент' } });
      if (simulated) {
        process.env.NODE_ENV = 'development';
        process.env.AZIA_TRAINING_STAND = 'true';
        process.env.DEV_FREE_LOGIN = 'true';
        process.env.TEST_WORKFLOW_ORGANIZATION_ID = org.id;
      }
      const branch = await tx.department.create({ data: { name: 'QA branch', organizationId: org.id } });
      const team = await tx.department.create({ data: { name: 'QA team', organizationId: org.id, parentId: branch.id } });
      const actors = {};
      for (const [index, role] of ['NONE', 'MANAGER', 'HR', 'ACCOUNTING', 'BRANCH_DIRECTOR', 'DIRECTOR'].entries()) {
        const departmentId = role === 'BRANCH_DIRECTOR' ? branch.id : team.id;
        const person = await tx.person.create({ data: { name: 'QA ' + role, position: 'Инженер', departmentId, iin: `${Date.now()}`.slice(-11) + index } });
        const user = await tx.user.create({ data: { name: person.name, role, email: `${role}-${randomUUID()}@test.invalid`, password: 'test-only-no-login', personId: person.id } });
        actors[role] = { userId: user.id, email: user.email, role, departmentId, personId: person.id };
      }
      const employee = actors.NONE, hr = actors.HR, director = actors.BRANCH_DIRECTOR;
      if (simulated) {
        const auth = new AuthService(client, { sign: () => 'test-token' }, null);
        const switched = await auth.switchTestWorkflowRole(employee.userId, 'HR');
        assert.equal(switched.user.id, hr.userId);
        await assert.rejects(auth.switchTestWorkflowRole(actors.DIRECTOR.userId, 'HR'), /Учебная роль недоступна/);
        await assert.rejects(auth.switchTestWorkflowRole(employee.userId, 'ADMIN'), /Учебная роль недоступна/);
      }
      const documents = new DocumentsService(client);
      const workflow = new DocumentWorkflowService(client, documents, { configured: () => true, verify: async (cms, content, iin) => {
        assert.equal(cms, 'TEST-ONLY-NOT-A-REAL-SIGNATURE'); assert.match(iin, /^\d{12}$/);
        assert.equal(JSON.parse(content).workflowVersion, 2);
        return { signerName: 'QA only', serialNumber: 'TEST-ONLY' };
      } });
      const timesheet = new TimesheetService(client);
      const operations = new OperationsService(client, documents, timesheet);
      const vacations = new VacationsService(client);
      for (const type of ['LEAVE', 'ADVANCE', 'TRIP', 'LETTER', 'HR_CHANGE']) {
        const specialist = ['ADVANCE', 'TRIP', 'LETTER'].includes(type) ? actors.ACCOUNTING : hr;
        await operations.saveRule({ name: 'QA ' + type, documentType: type, departmentId: team.id, minAmount: 0, approverIds: [actors.MANAGER.userId, specialist.userId, director.userId], stepDays: [3, 3, 3], active: true }, actors.DIRECTOR);
        if (type === 'LETTER') await operations.saveRule({ name: 'QA HR letter', documentType: type, departmentId: team.id, minAmount: 0, approverIds: [actors.MANAGER.userId, hr.userId, director.userId], stepDays: [3, 3, 3], active: true }, actors.DIRECTOR);
      }
      const sign = async (id, actor) => {
        const payload = await workflow.payload(id, actor);
        if (simulated) return workflow.testSign(id, { hash: payload.hash }, actor);
        return workflow.sign(id, { hash: payload.hash, cms: 'TEST-ONLY-NOT-A-REAL-SIGNATURE' }, actor);
      };
      const advanceToHr = async kind => {
        const doc = await documents.create({ type: 'LEAVE', personId: employee.personId, departmentId: team.id, subject: `QA ${kind}`, startDate: '2027-05-10', ...(kind !== 'увольнение' ? { endDate: '2027-05-19' } : {}), comment: 'QA заявление', data: { kind } }, employee);
        await assert.rejects(documents.createPersonnelOrder(doc.id, hr));
        const check = await workflow.preflight(doc.id, employee);
        assert.equal(check.ready, true, JSON.stringify(check.issues));
        assert.deepEqual(check.route.map(p => p.id), [employee.userId, actors.MANAGER.userId, hr.userId, director.userId]);
        await workflow.submit(doc.id, undefined, employee);
        if (simulated) {
          const payload = await workflow.payload(doc.id, employee);
          assert.equal(payload.testSigningAvailable, true);
          await assert.rejects(workflow.testSign(doc.id, { hash: payload.hash }, hr), { status: 404 });
          process.env.TEST_WORKFLOW_ORGANIZATION_ID = randomUUID();
          try {
            await assert.rejects(workflow.testSign(doc.id, { hash: payload.hash }, employee), /учебном документообороте/);
          } finally {
            process.env.TEST_WORKFLOW_ORGANIZATION_ID = org.id;
          }
        }
        for (const actor of [employee, actors.MANAGER, hr]) await sign(doc.id, actor);
        const ready = await documents.findOne(doc.id, hr);
        assert.equal(ready.status, 'Подготовка приказа');
        assert.equal(ready.approvalSteps.at(-1).startedAt, null);
        await assert.rejects(sign(doc.id, director), /вашей подписи/);
        return ready;
      };
      const completeOrder = async source => {
        const order = await documents.createPersonnelOrder(source.id, hr);
        assert.equal((await documents.createPersonnelOrder(source.id, hr)).id, order.id);
        await assert.rejects(documents.createPersonnelOrder(source.id, actors.ACCOUNTING));
        assert.equal(order.personId, source.personId);
        assert.equal(order.sourceHash, source.signing.hash);
        const data = { ...order.data, templateVersion: '2', language: 'both', positionKk: 'Инженер', reasonKk: 'QA өтініш', workPeriodStart: '2026-05-10', workPeriodEnd: '2027-05-09', contractNumber: 'QA-1', contractDate: '2026-01-01', dismissalBasis: 'по инициативе работника', dismissalBasisKk: 'қызметкердің бастамасы бойынша', textRu: 'QA приказ', textKk: 'QA бұйрық', titleKk: 'QA бұйрық туралы' };
        await documents.update(order.id, { data, comment: `${data.textRu}\n\n${data.titleKk}\n\n${data.textKk}`, startDate: '2027-05-11' }, hr);
        assert((await workflow.preflight(order.id, hr)).issues.some(i => i.code === 'hr.basis'));
        await documents.update(order.id, { startDate: '2027-05-10' }, hr);
        const check = await workflow.preflight(order.id, hr);
        assert.equal(check.ready, true, JSON.stringify(check.issues));
        assert.deepEqual(check.route.map(p => p.id), [hr.userId, director.userId]);
        await workflow.submit(order.id, undefined, hr);
        assert.equal((await documents.findOne(source.id, hr)).status, 'Подготовка приказа');
        await sign(order.id, hr);
        assert.equal((await documents.findOne(source.id, director)).status, 'На подпись');
        const tasks = (await operations.attention(director, false)).items.filter(i => i.href.includes(source.id) || i.href.includes(order.id));
        assert.equal(tasks.length, 1); assert(tasks[0].href.includes(source.id));
        await assert.rejects(sign(order.id, director), /Сначала подпишите заявление/);
        return order;
      };
      const source = await advanceToHr('отпуск');
      const vacationPlan = { personId: employee.personId, departmentId: team.id, startDate: '2027-05-10', endDate: '2027-05-19' };
      assert.equal((await vacations.create(vacationPlan, hr)).status, 'Запланирован');
      await assert.rejects(vacations.create({ ...vacationPlan, status: 'В отпуске' }, hr), /приказ/);
      await assert.rejects(timesheet.createBulkRecords({ records: [{ personId: employee.personId, date: '2027-05-10', type: 'vacation' }] }, hr), /ЭЦП/);
      const calendar = async () => vacations.findAll({ departmentId: team.id }, hr);
      const employeeDays = async () => {
        const summary = await timesheet.getSummary({ year: 2027, month: 5, departmentId: team.id }, hr);
        const findEmployee = nodes => nodes.flatMap(node => node.type === 'person' ? [node] : findEmployee(node.children));
        return findEmployee(summary.organizations).find(node => node.id === employee.personId).days;
      };
      const task = (await operations.attention(hr, false)).items.find(i => i.href.includes(source.id));
      assert.equal(task.actionLabel, 'Создать приказ');
      const order = await completeOrder(source);
      await sign(source.id, director);
      if (simulated) {
        const signature = await tx.documentSigning.findUniqueOrThrow({ where: { documentId: source.id } });
        assert.equal(signature.serialNumber, testSignatureSerial);
        assert.equal(signature.cms, null);
        const steps = await tx.approvalStep.findMany({ where: { documentId: source.id } });
        assert.equal(steps.length, 4);
        assert(steps.every(step => step.serialNumber === testSignatureSerial && step.cms === null));
        results.push('simulation: role switching is scoped, foreign organization is refused, signatures marked and no CMS stored');
      }
      const statementHash = (await documents.findOne(source.id, employee)).signing.hash;
      const absencesBefore = await confirmedAbsences(client, [employee.personId], new Date('2027-05-01'), new Date('2027-06-01'));
      assert.equal(absencesBefore.size, 0);
      assert.deepEqual((await calendar()).map(row => row.orderId), [null]);
      assert.equal((await employeeDays())['2027-05-10'].absence, undefined);
      await documents.reject(order.id, { reason: 'Уточнить текст приказа', decision: 'return' }, director);
      const returned = await documents.findOne(order.id, hr);
      assert.equal(returned.status, 'Отклонено');
      assert.equal(returned.data.reason, order.data.reason); // basis survives a return
      assert.equal((await documents.findOne(source.id, employee)).signing.hash, statementHash);
      assert.equal((await documents.findOne(source.id, employee)).status, 'Подписан');
      const corrected = { ...returned.data, textRu: 'QA исправленный приказ' };
      await documents.update(order.id, { data: corrected, comment: `${corrected.textRu}\n\n${corrected.titleKk}\n\n${corrected.textKk}` }, hr);
      await workflow.submit(order.id, undefined, hr); await sign(order.id, hr); await sign(order.id, director);
      assert.equal((await documents.findOne(order.id, employee)).status, 'Подписан');
      assert.equal((await confirmedAbsences(client, [employee.personId], new Date('2027-05-01'), new Date('2027-06-01'))).size, 10);
      const [confirmed] = await calendar();
      assert.equal((await calendar()).length, 1);
      assert.equal(confirmed.orderId, order.id);
      assert.equal(confirmed.readOnly, true);
      assert.equal('iin' in confirmed.person, false);
      assert.equal((await vacations.findOne(order.id, actors.MANAGER)).orderId, order.id);
      await assert.rejects(vacations.update(order.id, { status: 'Отозван' }, hr), /приказ/);
      await assert.rejects(vacations.remove(order.id, hr), /нельзя удалить/);
      const days = await employeeDays();
      assert.equal(days['2027-05-10'].absence, 'Отпуск');
      assert.equal(days['2027-05-19'].absence, 'Отпуск');
      assert.equal(days['2027-05-20'].absence, undefined);
      assert.equal(days['2027-05-10'].hours, 0);
      results.push('vacation: linked flow, return preserves statement, final signature populates calendar and timesheet, manual confirmation blocked');

      const dismissal = await advanceToHr('увольнение');
      const dismissalOrder = await completeOrder(dismissal);
      await documents.reject(dismissal.id, { reason: 'Другая дата', decision: 'return' }, director);
      assert.equal((await documents.findOne(dismissalOrder.id, hr)).status, 'Отклонено');
      assert.equal((await workflow.preflight(dismissalOrder.id, hr)).ready, false);
      await documents.update(dismissal.id, { startDate: '2027-05-12' }, employee);
      await workflow.submit(dismissal.id, undefined, employee);
      for (const actor of [employee, actors.MANAGER, hr]) await sign(dismissal.id, actor);
      const refreshed = await documents.createPersonnelOrder(dismissal.id, hr);
      assert.equal(refreshed.id, dismissalOrder.id); assert.notEqual(refreshed.sourceHash, dismissalOrder.sourceHash);
      assert.equal(refreshed.startDate.toISOString().slice(0, 10), '2027-05-12');
      results.push('dismissal: statement return invalidates old order, resubmission refreshes the same draft and hash');

      const hire = await documents.create({ type: 'HR_CHANGE', personId: employee.personId, departmentId: team.id, subject: 'Приём', comment: 'QA приказ о приёме', startDate: '2027-06-01', data: { hrKind: 'HIRE', reason: 'QA договор', position: 'Инженер', schedule: '5/2', probation: 'Без испытания', newSalary: 100000 } }, hr);
      assert.deepEqual((await workflow.preflight(hire.id, hr)).route.map(p => p.id), [hr.userId, director.userId]);
      await workflow.submit(hire.id, undefined, hr); await sign(hire.id, hr); await sign(hire.id, director);
      assert.equal((await documents.findOne(hire.id, employee)).status, 'Подписан');
      results.push('hire: HR creates standalone order, director signs after HR');

      const finance = await documents.create({ type: 'ADVANCE', personId: employee.personId, departmentId: team.id, amount: 1000, comment: 'QA аванс' }, employee);
      assert.deepEqual((await workflow.preflight(finance.id, employee)).route.map(p => p.id), [employee.userId, actors.MANAGER.userId, actors.ACCOUNTING.userId, director.userId]);
      await workflow.submit(finance.id, undefined, employee);
      for (const actor of [employee, actors.MANAGER, actors.ACCOUNTING, director]) await sign(finance.id, actor);
      assert.equal((await documents.findOne(finance.id, employee)).status, 'Подписан');
      const accountant = actors.ACCOUNTING;
      const expenseVerifier = { verify: async (cms, content, iin) => {
        assert.equal(cms, 'QA-EXPENSE-CMS');
        assert.equal(iin, (await tx.person.findUniqueOrThrow({ where: { id: accountant.personId } })).iin);
        assert.equal(JSON.parse(content).documentType, 'ADVANCE_EXPENSE_REPORT');
        return { signerName: 'QA accountant only', serialNumber: 'QA-EXPENSE' };
      } };
      const planning = new PlanningService(client, operations, documents, expenseVerifier);
      await writeFile(receiptPath, '%PDF-1.4\n% Synthetic receipt\n%%EOF', { flag: 'wx' });
      receiptCreated = true;
      const date = '2026-10-01';
      const reason = 'Чек проверен';
      await operations.addAdvanceEntry(finance.id, { kind: 'ISSUE', amount: 1000, date, note: 'QA выдача', requestId: randomUUID() }, accountant);
      const expense = await planning.submitExpense(finance.id, { requestId: randomUUID(), amount: 300.25, date, category: 'OTHER', note: 'QA расход с чеком', files: [{ originalName: 'QA receipt.pdf', fileName: receiptName, path: '/uploads/' + receiptName }] }, employee);
      const ledger = async () => (await operations.advances(accountant)).find(item => item.document.id === finance.id);
      assert.equal((await ledger()).balance, 1000);
      await assert.rejects(planning.decideExpense(expense.id, { state: 'accepted', reason }, accountant), /ЭЦП/);
      await assert.rejects(planning.expenseSigningPayload(expense.id, { reason }, actors.DIRECTOR), /бухгалтерия/);
      const { hash, content } = await planning.expenseSigningPayload(expense.id, { reason }, accountant);
      assert.equal(JSON.parse(Buffer.from(content, 'base64')).receipts[0].sha256.length, 64);
      await assert.rejects(planning.signExpense(expense.id, { hash, reason, cms: 'INVALID' }, accountant));
      assert.equal((await ledger()).balance, 1000);
      assert.equal(await tx.advanceExpenseSignature.count({ where: { expenseId: expense.id } }), 0);
      const data = { hash, reason, cms: 'QA-EXPENSE-CMS' };
      assert.equal((await planning.signExpense(expense.id, data, accountant)).state, 'accepted');
      await assert.rejects(planning.signExpense(expense.id, data, accountant), /уже рассмотрен/);
      await assert.rejects(operations.addAdvanceEntry(finance.id, { kind: 'EXPENSE', amount: 1, date, note: 'QA обход', requestId: randomUUID() }, accountant), /Ручное списание/);
      assert.deepEqual([(await ledger()).expenses, (await ledger()).balance], [300.25, 699.75]);
      const signature = await planning.expenseSignature(expense.id, employee);
      assert.deepEqual([signature.hash, signature.content, signature.cms], [hash, content, data.cms]);
      results.push('advance report: signed receipt hashes, only accounting can sign, invalid signature leaves balance intact, posting and signature commit once');
      const letter = await documents.create({ type: 'LETTER', personId: employee.personId, departmentId: team.id, subject: 'QA оплата', comment: 'QA', data: { template: 'payment' } }, employee);
      assert.equal((await workflow.preflight(letter.id, employee)).route[2].id, actors.ACCOUNTING.userId);
      results.push('finance: employee → manager → accountant → branch director; financial letters use accounting');

      const secondTraveler = await tx.person.create({ data: { name: 'QA second traveler', departmentId: team.id } });
      const tripAuthor = simulated ? hr : actors.DIRECTOR;
      const trip = await documents.create({
        type: 'TRIP', personId: employee.personId, departmentId: team.id, destination: 'Шымкент', subject: 'QA групповая командировка',
        startDate: '2027-07-01', endDate: '2027-07-02', amount: 100,
        data: { employees: [{ personId: employee.personId, daily: 50 }, { personId: secondTraveler.id, daily: 50 }] },
      }, tripAuthor);
      const tripAbsences = () => confirmedAbsences(client, [secondTraveler.id], new Date('2027-07-01'), new Date('2027-08-01'));
      await workflow.submit(trip.id, undefined, tripAuthor);
      for (const actor of [tripAuthor, actors.MANAGER, accountant]) await sign(trip.id, actor);
      assert.equal((await tripAbsences()).size, 0);
      await sign(trip.id, director);
      assert.deepEqual([...await tripAbsences()], [
        [secondTraveler.id + '#2027-07-01', 'Командировка'],
        [secondTraveler.id + '#2027-07-02', 'Командировка'],
      ]);
      results.push('attendance: signed group trip counts for a secondary traveler even when selected alone');

      const refusal = await documents.create({ type: 'LETTER', personId: employee.personId, departmentId: team.id, subject: 'QA отказ', comment: 'QA' }, employee);
      await workflow.submit(refusal.id, undefined, employee); await sign(refusal.id, employee);
      await documents.reject(refusal.id, { reason: 'Отказ', decision: 'reject' }, actors.MANAGER);
      await assert.rejects(documents.update(refusal.id, { comment: 'Не разрешено' }, employee));
      results.push('final refusal: cannot edit or resubmit');
      throw rollback;
    }, { timeout: 60000 });
  } catch (error) { if (error !== rollback) throw error; }
  assert.equal(await db.organization.count({ where: { name: simulated ? 'ТЕСТ · ' + marker : marker } }), 0);
  for (const result of results) console.log('PASS:', result);
  console.log('PASS: all fixtures and test-only signatures rolled back');
})().finally(async () => {
  await db.$disconnect();
  if (receiptCreated) await unlink(receiptPath);
}).catch(error => { console.error(error); process.exitCode = 1; });
