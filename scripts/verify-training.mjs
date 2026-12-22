import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const { password } = JSON.parse(await readFile(new URL('../work/training/access.json', import.meta.url), 'utf8'));
const base = 'http://127.0.0.1:5184';
const stamp = randomUUID().slice(0, 8);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const signed = 'Подписан';

function watch(page) {
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('same key')) errors.push(message.text());
  });
  return page;
}

async function dismissWelcome(page) {
  const welcome = page.getByRole('button', { name: 'Начать работу', exact: true });
  const visible = await welcome.waitFor({ timeout: 3500 }).then(() => true, () => false);
  if (visible) {
    await welcome.click();
    await welcome.waitFor({ state: 'hidden' });
  }
}

async function api(session, path, data, { method = data === undefined ? 'GET' : 'POST', status } = {}) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: {
      ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const text = await response.text();
  assert.ok(status ? response.status === status : response.ok, `${method} ${path}: ${response.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function clickPost(page, button, path) {
  const [response] = await Promise.all([
    page.waitForResponse((item) => item.url().endsWith('/api' + path) && item.request().method() === 'POST'),
    button.click(),
  ]);
  assert.ok(response.ok(), `${path}: ${response.status()} ${await response.text()}`);
  return response.json();
}

async function sign(session, doc) {
  const path = '/documents/' + doc.id;
  const payload = await api(session, path + '/signing');
  assert.equal(payload.testSigningAvailable, true);
  await session.page.goto(base + '/service-docs?document=' + doc.id);
  await session.page.getByText('Учебный режим', { exact: true }).waitFor();
  await clickPost(session.page, session.page.getByRole('button', { name: 'Подписать (тест)', exact: true }), path + '/test-sign');
}

function employeeRow(nodes, id) {
  for (const node of nodes) {
    if (node.type === 'person' && node.id === id) return node;
    const result = employeeRow(node.children || [], id);
    if (result) return result;
  }
}

try {
  assert.equal((await api(null, '/health')).database, 'up');
  const employee = { page: watch(await browser.newPage({ viewport: { width: 1440, height: 900 } })) };
  await employee.page.goto(base + '/login');
  await employee.page.getByRole('heading', { name: 'Вход в учебный портал' }).waitFor();
  await employee.page.getByLabel('Логин или email').fill('training-employee');
  await employee.page.getByLabel('Пароль', { exact: true }).fill(password);
  await employee.page.getByRole('button', { name: 'Войти', exact: true }).click();
  await employee.page.waitForURL(base + '/');
  await dismissWelcome(employee.page);
  employee.token = await employee.page.evaluate(() => localStorage.getItem('token'));
  employee.user = await api(employee, '/auth/me');
  assert.equal(employee.user.testWorkflow, true);
  const roles = {};
  for (const role of ['MANAGER', 'HR', 'ACCOUNTING', 'BRANCH_DIRECTOR']) {
    const session = await api(employee, '/auth/test-workflow-role', { role });
    assert.equal(session.user.role, role);
    const page = watch(await browser.newPage({ viewport: { width: 1440, height: 900 } }));
    await page.addInitScript((token) => localStorage.setItem('token', token), session.access_token);
    await page.goto(base + '/');
    await dismissWelcome(page);
    roles[role] = { token: session.access_token, user: session.user, page };
  }
  const { MANAGER: manager, HR: hr, ACCOUNTING: accountant, BRANCH_DIRECTOR: branch } = roles;
  await api(employee, '/auth/test-workflow-role', { role: 'ADMIN' }, { status: 401 });

  const personId = employee.user.personId;
  const departmentId = employee.user.departmentId;
  const currentVacations = await api(hr, '/vacations?departmentId=' + departmentId);
  const date = new Date('2027-05-10T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + 14 * currentVacations.length);
  const start = date.toISOString().slice(0, 10);
  date.setUTCDate(date.getUTCDate() + 2);
  const end = date.toISOString().slice(0, 10);
  const party = { personId, departmentId };
  const statement = await api(employee, '/documents', {
    ...party, type: 'LEAVE', subject: 'Учебный отпуск ' + stamp,
    startDate: start, endDate: end, comment: 'Учебное заявление на отпуск', data: { kind: 'отпуск' },
  });
  const check = await api(employee, `/documents/${statement.id}/preflight`, {});
  assert.equal(check.ready, true, JSON.stringify(check.issues));
  assert.deepEqual(check.route.map(({ id }) => id), [employee.user.id, manager.user.id, hr.user.id, branch.user.id]);
  await api(employee, `/documents/${statement.id}/submit`, {});
  for (const actor of [employee, manager, hr]) await sign(actor, statement);
  await hr.page.goto(base + '/service-docs?scope=queue&document=' + statement.id);
  const order = await clickPost(hr.page, hr.page.getByRole('button', { name: 'Создать приказ', exact: true }), `/documents/${statement.id}/personnel-order`);
  assert.equal(order.sourceDocumentId, statement.id);
  const orderPath = `/documents/${order.id}`;
  const orderData = {
    ...order.data, templateVersion: '2', language: 'ru',
    workPeriodStart: start, workPeriodEnd: end, reason: 'Учебное заявление',
    textRu: 'Учебный приказ о предоставлении отпуска, ' + stamp,
  };
  await api(hr, orderPath, { data: orderData, comment: orderData.textRu }, { method: 'PATCH' });
  const orderCheck = await api(hr, orderPath + '/preflight', {});
  assert.equal(orderCheck.ready, true, JSON.stringify(orderCheck.issues));
  await api(hr, orderPath + '/submit', {});
  await sign(hr, order);
  await sign(branch, statement);
  assert.ok(!(await api(hr, '/vacations?departmentId=' + departmentId)).some((item) => item.orderId === order.id));
  await sign(branch, order);
  assert.equal((await api(employee, orderPath)).status, signed);
  assert.equal((await api(employee, `/documents/${statement.id}`)).status, signed);
  assert.ok((await api(hr, '/vacations?departmentId=' + departmentId)).some((item) => item.orderId === order.id && item.readOnly));
  const [year, month] = start.split('-');
  const summary = await api(hr, `/timesheet/summary?year=${year}&month=${Number(month)}&departmentId=${departmentId}`);
  assert.equal(employeeRow(summary.organizations, personId).days[start].absence, 'Отпуск');
  console.log('PASS: отпуск и связанный приказ подписаны, отпуск подтверждён в календаре и табеле');

  const advance = await api(employee, '/documents', {
    ...party, type: 'ADVANCE', amount: 1000, comment: 'Учебный аванс ' + stamp,
  });
  const finance = await api(employee, `/documents/${advance.id}/preflight`, {});
  assert.equal(finance.ready, true, JSON.stringify(finance.issues));
  assert.deepEqual(finance.route.map(({ id }) => id), [employee.user.id, manager.user.id, accountant.user.id, branch.user.id]);
  const submissions = await Promise.allSettled(
    Array.from({ length: 2 }, () => api(employee, `/documents/${advance.id}/submit`, {})),
  );
  assert.equal(submissions.filter(result => result.status === 'fulfilled').length, 1);
  const duplicate = submissions.find(result => result.status === 'rejected');
  assert.match(duplicate.reason.message, /: (400|403|409) \{/);
  for (const actor of [employee, manager, accountant, branch]) await sign(actor, advance);
  assert.equal((await api(employee, `/documents/${advance.id}`)).status, signed);

  const ledger = async () => (await api(accountant, '/operations/advances')).find(({ document }) => document.id === advance.id);
  const dateOfIssue = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Qyzylorda' });
  const advancePath = '/operations/advances/' + advance.id;
  const issue = {
    kind: 'ISSUE', amount: 1000, date: dateOfIssue, note: 'Учебная выдача', requestId: randomUUID(),
  };
  const issued = await Promise.all(
    Array.from({ length: 2 }, () => api(accountant, advancePath + '/entries', issue)),
  );
  assert.equal(issued[0].id, issued[1].id);
  console.log('PASS: параллельная отправка документа и повтор запроса выдачи не создают дублей');
  assert.equal((await ledger()).balance, 1000);
  await employee.page.goto(base + '/my-advance-reports?document=' + advance.id);
  await employee.page.getByText(/^Авансовый отчёт и чеки/).click();
  await employee.page.getByLabel('Сумма, ₸', { exact: true }).fill('300.25');
  await employee.page.getByLabel('Описание расхода').fill('Учебная покупка');
  await employee.page.getByLabel(/Чеки: изображения/).setInputFiles({
    name: `Учебный-чек-${stamp}.pdf`, mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% Synthetic receipt ' + stamp + '\n%%EOF'),
  });
  const expense = await clickPost(employee.page, employee.page.getByRole('button', { name: 'Отправить расход на проверку' }), advancePath + '/expenses');
  assert.equal((await ledger()).balance, 1000);
  const expensePath = '/operations/expenses/' + expense.id;
  await api(hr, expensePath + '/test-sign', { reason: 'Учебный отказ', hash: '0'.repeat(64) }, { status: 403 });
  await accountant.page.goto(base + '/advance-ledger?document=' + advance.id);
  await accountant.page.getByText(/^Авансовый отчёт и чеки/).click();
  await accountant.page.getByLabel('Решение по расходу ' + expense.id).fill('Учебный чек проверен');
  assert.equal((await clickPost(accountant.page, accountant.page.getByRole('button', { name: 'Подписать и провести (тест)', exact: true }), expensePath + '/test-sign')).state, 'accepted');
  await accountant.page.getByText('Проведён в учебном режиме', { exact: true }).waitFor();
  const signature = await api(accountant, expensePath + '/signature');
  assert.equal(signature.cms, '');
  assert.equal(signature.serialNumber, 'AS-CONNECT-QA-NOT-A-CERTIFICATE');
  await api(accountant, expensePath + '/test-sign', { reason: 'Учебный чек проверен', hash: signature.hash }, { status: 400 });
  assert.deepEqual([(await ledger()).expenses, (await ledger()).balance], [300.25, 699.75]);
  await api(accountant, advancePath + '/entries', {
    kind: 'RETURN', amount: 699.75, date: dateOfIssue, note: 'Учебный возврат', requestId: randomUUID(),
  });
  assert.equal((await ledger()).balance, 0);
  assert.deepEqual(errors, []);
  const result = { statement: statement.id, order: order.id, advance: advance.id, expense: expense.id, issued: 1000, spent: 300.25, returned: 699.75, balance: 0 };
  await writeFile(new URL('../work/training/last-verification.json', import.meta.url), JSON.stringify(result, null, 2));
  console.log('PASS: аванс согласован, выдан, подтверждён чеком и закрыт возвратом, остаток 0 ₸');
  console.log(JSON.stringify(result, null, 2));
} finally {
  await browser.close();
}
