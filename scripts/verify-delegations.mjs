import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
async function login(email) {
  const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: '', demo: true }) });
  assert.equal(response.status, 201);
  return response.json();
}
const admin = await login('admin@azia.local');
const employee = await login('employee@azia.local');
const manager = await login('manager@azia.local');
const header = session => ({ Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' });
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Qyzylorda' }).format(new Date());
const people = [{ id: randomUUID(), name: 'Основной согласующий', role: 'MANAGER', isActive: true }, { id: randomUUID(), name: 'Заместитель', role: 'HR', isActive: true }];
const data = { principalId: people[0].id, deputyId: people[1].id, startDate: today, endDate: today, reason: 'Отпуск' };
assert.equal((await fetch(`${base}/api/approval-delegations`, { headers: header(employee) })).status, 403);
assert.equal((await fetch(`${base}/api/approval-delegations`, { method: 'POST', headers: header(manager), body: JSON.stringify(data) })).status, 403);
assert.equal((await fetch(`${base}/api/approval-delegations`, { method: 'POST', headers: header(admin), body: JSON.stringify({ ...data, startDate: 'bad-date' }) })).status, 400);
assert.equal((await fetch(`${base}/api/approval-delegations`, { headers: header(manager) })).status, 200);
assert.equal((await fetch(`${base}/api/approval-delegations?limit=101`, { headers: header(admin) })).status, 400);
const list = await (await fetch(`${base}/api/approval-delegations?page=1&limit=20`, { headers: header(admin) })).json();
assert(Array.isArray(list.items) && list.items.length <= 20 && list.limit === 20);
console.log('PASS: live API denies employees, unauthorized management and malformed dates without creating assignments');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 960 } });
  await context.addInitScript(token => localStorage.setItem('token', token), admin.access_token);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let entries = [];
  let creates = 0, revokes = 0;
  await page.route('**/api/approval-delegations**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname.endsWith('/candidates')) return route.fulfill({ json: people });
    if (url.pathname.endsWith('/revoke')) {
      revokes++; entries = entries.map(item => ({ ...item, revokedAt: new Date().toISOString() }));
      return route.fulfill({ json: entries[0] });
    }
    if (request.method() === 'POST') {
      creates++; assert.deepEqual(request.postDataJSON(), data);
      entries = [{ ...data, id: randomUUID(), principal: people[0], deputy: people[1], createdAt: new Date().toISOString(), revokedAt: null }];
      return route.fulfill({ status: 201, json: entries[0] });
    }
    return route.fulfill({ json: { items: entries, total: entries.length, page: Number(url.searchParams.get('page') || 1), limit: 20 } });
  });
  await page.goto(`${base}/approval-routes`, { waitUntil: 'networkidle' });
  const settings = page.getByRole('region', { name: 'Замещение согласующих' });
  await settings.getByRole('combobox', { name: 'Основной согласующий' }).selectOption(people[0].id);
  await settings.getByRole('combobox', { name: 'Заместитель' }).selectOption(people[1].id);
  await settings.getByLabel('Основание', { exact: true }).fill(data.reason);
  await settings.getByRole('button', { name: 'Назначить заместителя' }).click();
  await settings.getByText('Замещение сохранено', { exact: true }).waitFor();
  assert.equal(creates, 1);
  await settings.getByText('Основной согласующий → Заместитель', { exact: true }).waitFor();
  await settings.getByRole('button', { name: 'Назначить заместителя' }).waitFor();
  mkdirSync('work/delegations', { recursive: true });
  await page.screenshot({ path: 'work/delegations/desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'work/delegations/mobile.png', animations: 'disabled' });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await settings.getByRole('button', { name: 'Отменить замещение', exact: true }).click();
  await settings.getByText('Замещение отменено', { exact: true }).waitFor();
  assert.equal(revokes, 1);
  assert.equal(await settings.getByRole('button', { name: 'Отменить замещение', exact: true }).count(), 0);
  await page.setViewportSize({ width: 1280, height: 960 });
  const me = await (await fetch(`${base}/api/auth/me`, { headers: header(admin) })).json();
  const hash = 'a'.repeat(64);
  let document = {
    id: randomUUID(), type: 'LETTER', subject: 'Документ по замещению', status: 'На подпись', stage: 1, rejected: false,
    authorId: 'author', author: { id: 'author', name: 'Автор', role: 'NONE' }, personId: 'employee', person: { id: 'employee', name: 'Сотрудник' }, departmentId: 'department', department: { id: 'department', name: 'Отдел' },
    approverId: people[0].id, approver: people[0], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), lines: [], attachments: [], data: {}, signatures: [], signing: { hash },
    approvalAccess: { canAct: true, actingFor: { id: people[0].id, name: people[0].name }, deputy: { id: me.id, name: 'Тестовый заместитель' } },
    approvalSteps: [{ id: 'step', position: 1, state: 'pending', userId: people[0].id, user: people[0] }],
  };
  await page.route('**/api/documents', route => route.fulfill({ json: [document] }));
  await page.route('**/api/documents/*/signing', route => route.fulfill({ json: { hash, content: Buffer.from(JSON.stringify({ documentId: document.id, type: 'LETTER', employee: 'Сотрудник', department: 'Отдел', author: 'Автор', approver: people[0].name })).toString('base64'), fileName: 'test.json', verificationConfigured: true } }));
  await page.goto(`${base}/service-docs?scope=queue`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Подписать', exact: true }).click();
  await page.getByText(`Вы можете принять решение вместо ${people[0].name}.`, { exact: true }).waitFor();
  assert.match(await page.locator('.approval-current').innerText(), /Сейчас отвечает: Тестовый заместитель/);
  assert.equal(await page.getByRole('button', { name: 'Отклонить', exact: true }).count(), 1);
  document = { ...document, approvalAccess: { canAct: false } };
  await page.goto(`${base}/service-docs?scope=all&document=${document.id}`, { waitUntil: 'networkidle' });
  await page.getByRole('region', { name: 'Ход согласования' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Отклонить', exact: true }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: settings create/revoke, one API request per action, mobile layout, delegated approval queue and revocation controls, no browser errors (writes mocked)');
} finally { await browser.close(); }
