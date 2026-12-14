import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'hr@azia.local', password: '', demo: true }) });
assert.equal(response.status, 201);
const session = await response.json();
const user = await (await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${session.access_token}` } })).json();
assert.equal(user.role, 'HR');
const date = new Date().toISOString();
const department = { id: randomUUID(), name: 'Сервисный отдел', organization: { name: 'ТОО «Азия-Сервис»', city: 'Шымкент' } };
const person = { id: randomUUID(), name: 'Тестовый сотрудник', position: 'Инженер', departmentId: department.id, status: 'active' };
const source = {
  id: randomUUID(), type: 'LEAVE', number: 'З-17', subject: 'Заявление на отпуск', status: 'Подготовка приказа', stage: 4, rejected: false,
  personId: person.id, person, departmentId: department.id, department,
  authorId: 'employee', author: { id: 'employee', name: person.name, role: 'NONE' }, createdAt: date, updatedAt: date,
  approverId: 'branch', approver: { id: 'branch', name: 'Директор филиала', role: 'BRANCH_DIRECTOR' },
  startDate: '2027-05-10', endDate: '2027-05-19', comment: 'Прошу предоставить ежегодный оплачиваемый трудовой отпуск на 10 календарных дней с 10.05.2027 по 19.05.2027 включительно.',
  data: { kind: 'отпуск' }, approvalSteps: [
    { id: 's1', position: 1, userId: 'employee', state: 'signed', user: { name: person.name, role: 'NONE' } },
    { id: 's2', position: 2, userId: 'manager', state: 'signed', user: { name: 'Руководитель отдела', role: 'MANAGER' } },
    { id: 's3', position: 3, userId: user.id, actedById: user.id, state: 'signed', user: { name: user.name, role: 'HR' } },
    { id: 's4', position: 4, userId: 'branch', state: 'pending', user: { name: 'Директор филиала', role: 'BRANCH_DIRECTOR' } },
  ], signatures: [], signing: { hash: 'test-hash' }, personnelOrder: null,
};
let order = {
  id: randomUUID(), type: 'HR_CHANGE', subject: 'Приказ: предоставление отпуска', status: 'Черновик', stage: 0, rejected: false,
  sourceDocumentId: source.id, sourceHash: 'test-hash', sourceDocument: { id: source.id, subject: source.subject, status: source.status },
  authorId: user.id, author: { id: user.id, name: user.name, role: 'HR' }, personId: person.id, person, departmentId: department.id, department,
  startDate: source.startDate, endDate: source.endDate, comment: '', createdAt: date, updatedAt: date, approvalSteps: [],
  data: { templateVersion: '2', language: 'both', hrKind: 'VACATION', leaveKind: 'отпуск', employeeName: person.name, position: person.position, organizationName: department.organization.name, city: 'Шымкент', reason: 'Заявление от 24.11.2026 № З-17', reasonKk: '24.11.2026 күнгі өтініш' },
};
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [], unexpectedWrites = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(token => localStorage.setItem('token', token), session.access_token);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === '/api/documents') return route.fulfill({ json: [source, ...(source.personnelOrder ? [order] : [])] });
    if (path === `/api/documents/${source.id}/personnel-order`) {
      source.personnelOrder = { id: order.id, subject: order.subject, status: order.status, authorId: user.id };
      return route.fulfill({ json: order });
    }
    if (path.endsWith('/preflight') && path.startsWith('/api/documents/')) return route.fulfill({ json: { ready: true, issues: [], route: [{ id: user.id, name: user.name }, { id: 'branch', name: 'Директор филиала' }] } });
    if (path === `/api/documents/${order.id}/submit`) {
      order = { ...order, status: 'На подпись автора', approverId: user.id, approvalAccess: { canAct: true }, signing: { hash: 'test-order-hash' }, approvalSteps: [{ id: 'o1', position: 1, userId: user.id, state: 'pending', user: { name: user.name, role: 'HR' } }, { id: 'o2', position: 2, userId: 'branch', state: 'pending', user: { name: 'Директор филиала', role: 'BRANCH_DIRECTOR' } }] };
      return route.fulfill({ json: order });
    }
    if (path === `/api/documents/${order.id}/signing`) return route.fulfill({ json: { content: Buffer.from(JSON.stringify({ ...order, documentId: order.id, employee: person.name, department: department.name, author: user.name })).toString('base64'), hash: 'test-order-hash', verificationConfigured: true } });
    if (path === `/api/documents/${source.id}/signing`) return route.fulfill({ json: { content: Buffer.from(JSON.stringify({ documentId: source.id, type: source.type, subject: source.subject, employee: person.name, department: department.name, comment: source.comment, startDate: source.startDate, endDate: source.endDate, data: source.data })).toString('base64'), hash: 'test-hash', verificationConfigured: true } });
    if (path === `/api/documents/${order.id}`) {
      if (request.method() === 'PATCH') order = { ...order, ...request.postDataJSON(), updatedAt: new Date().toISOString() };
      return route.fulfill({ json: order });
    }
    if (path === `/api/documents/${source.id}`) return route.fulfill({ json: source });
    if (path === '/api/people') return route.fulfill({ json: [person] });
    if (path === '/api/departments') return route.fulfill({ json: [department] });
    if (!['GET', 'HEAD'].includes(request.method())) { unexpectedWrites.push(`${request.method()} ${path}`); return route.abort(); }
    return route.continue();
  });
  await page.goto(`${base}/service-docs?document=${source.id}`, { waitUntil: 'networkidle' });
  await page.getByRole('dialog').getByRole('button', { name: 'Создать приказ', exact: true }).click();
  await page.getByRole('heading', { name: 'Редактирование приказа', exact: true }).waitFor();
  assert.equal(await page.getByLabel('Сотрудник', { exact: true }).inputValue(), person.id);
  assert.equal(await page.getByLabel('Начало отпуска', { exact: true }).inputValue(), '2027-05-10');
  await page.getByLabel('Номер приказа', { exact: true }).fill('47-Л/С');
  await page.getByLabel('Лауазымы · ҚАЗ', { exact: true }).fill('Инженер');
  await page.getByLabel('Рабочий период с', { exact: true }).fill('2026-05-10');
  await page.getByLabel('Рабочий период по', { exact: true }).fill('2027-05-09');
  assert.match(await page.locator('.hr-preview .document-paper').innerText(), /47-Л\/С/);
  await page.locator('.hr-preview').getByRole('button', { name: 'ҚАЗ', exact: true }).click();
  assert.match(await page.locator('.hr-preview .document-paper').innerText(), /БҰЙЫРАМЫН/);
  mkdirSync('outputs/personnel-workflow', { recursive: true });
  await page.screenshot({ path: 'outputs/personnel-workflow/editor-desktop.png' });
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.getByRole('button', { name: 'Предпросмотр приказа', exact: true }).click();
  await page.locator('.hr-preview .document-paper').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'outputs/personnel-workflow/editor-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Сохранить черновик', exact: true }).click();
  await page.getByRole('button', { name: /Заявление · Подготовка приказа/ }).waitFor();
  assert.equal(order.data.positionKk, 'Инженер');
  assert.match(order.comment, /БҰЙЫРАМЫН/);
  assert.equal(order.number, '47-Л/С');
  await page.screenshot({ path: 'outputs/personnel-workflow/package-desktop.png' });
  await page.getByRole('button', { name: /Заявление · Подготовка приказа/ }).click();
  await page.getByRole('button', { name: 'Открыть приказ', exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({ path: 'outputs/personnel-workflow/package-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Открыть приказ', exact: true }).click();
  await page.getByRole('button', { name: 'Сохранить и подписать', exact: true }).click();
  await page.getByRole('button', { name: 'Подписать и отправить директору', exact: true }).waitFor();

  const branchLogin = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'branch@azia.local', password: '', demo: true }) });
  assert.equal(branchLogin.status, 201);
  const branchSession = await branchLogin.json();
  const branchUser = await (await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${branchSession.access_token}` } })).json();
  source.status = 'На подпись'; source.approverId = branchUser.id; source.approvalAccess = { canAct: true };
  source.approvalSteps.at(-1).userId = branchUser.id;
  order.status = 'На подпись'; order.approverId = branchUser.id; order.sourceDocument.status = 'На подпись';
  order.approvalSteps[0].state = 'signed'; order.approvalSteps[1].userId = branchUser.id;
  source.personnelOrder.status = 'На подпись';
  await context.addInitScript(token => localStorage.setItem('token', token), branchSession.access_token);
  await page.goto(`${base}/service-docs?document=${source.id}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Подписать заявление', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Приказ · На подпись', exact: true }).click();
  await page.getByRole('button', { name: 'К подписи заявления', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Подписать приказ', exact: true }).count(), 0);
  await page.screenshot({ path: 'outputs/personnel-workflow/director-desktop.png' });
  await page.evaluate(() => localStorage.setItem('azia-theme', 'dark'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({ path: 'outputs/personnel-workflow/director-dark-mobile.png' });
  assert.deepEqual(errors, []); assert.deepEqual(unexpectedWrites, []);
  console.log('PASS: statement → create order → autofilled compact bilingual editor → save → linked tabs → prepare HR signature; director signs statement first; 1440/768/390 px, light/dark; no browser errors; document writes mocked');
} finally { await browser.close(); }
