import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'hr@azia.local', password: '', demo: true }) });
assert(response.ok);
const session = await response.json();
const actualUser = await (await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${session.access_token}` } })).json();
const personId = randomUUID(), departmentId = randomUUID(), orderId = randomUUID();
const department = { id: departmentId, name: 'Сервисный отдел', organizationId: randomUUID(), organization: { name: 'Тестовая организация' } };
const person = { id: personId, name: 'Новый коллега из загрузки', iin: '990101123456', position: 'Инженер', hireRequired: true, departmentId, department, portal: false };
const channel = { id: 'company-news', name: 'Новости компании', type: 'GLOBAL', isNews: true, allowedRoles: [], publisherIds: [], memberIds: [], members: [], messages: [], canPublish: false, updatedAt: new Date().toISOString() };
const birthday = '2026-11-26';
let user = actualUser, saved = null, createPayload = null, welcomeSeen = false, showWelcome = false, birthdaySeen = false;
const unexpectedWrites = [], errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
mkdirSync('outputs/employee-admission', { recursive: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.addInitScript(token => localStorage.setItem('token', token), session.access_token);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: user });
    if (path === '/api/documents/hire-candidates') return route.fulfill({ json: [{ ...person, documents: [] }] });
    if (path === `/api/documents/hire-profile/${personId}`) return route.fulfill({ json: { birthDate: '1999-01-01', phone: '+77001112233' } });
    if (path === '/api/people') return route.fulfill({ json: [person] });
    if (path === '/api/departments') return route.fulfill({ json: [department] });
    if (path === '/api/documents') {
      if (request.method() === 'POST') {
        createPayload = request.postDataJSON();
        saved = { ...createPayload, id: orderId, personId, person: { ...person, name: createPayload.newEmployee.name }, department, authorId: user.id, author: user, status: 'Черновик', stage: 0, rejected: false, signatures: [], approvalSteps: [], lines: [], attachments: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        return route.fulfill({ json: saved });
      }
      return route.fulfill({ json: saved ? [saved] : [] });
    }
    if (path === `/api/documents/${orderId}`) return route.fulfill({ json: saved });
    if (path === '/api/community/channels') return route.fulfill({ json: [channel] });
    if (path === '/api/community/channels/company-news/messages') return route.fulfill({ json: [] });
    if (path === '/api/community/newcomers') return route.fulfill({ json: [] });
    if (path === '/api/community/birthdays') {
      errors.push('Community requested the public birthday list');
      return route.fulfill({ status: 404 });
    }
    if (path === '/api/community/employee-events') return route.fulfill({ json: { welcome: showWelcome && !welcomeSeen, birthday: showWelcome && !birthdaySeen ? birthday : null } });
    if (path === `/api/community/employee-events/birthday/${birthday}/seen` && request.method() === 'POST') { birthdaySeen = true; return route.fulfill({ json: { ok: true } }); }
    if (path === '/api/community/employee-events/welcome/seen' && request.method() === 'POST') { welcomeSeen = true; return route.fulfill({ json: { ok: true } }); }
    if (!['GET', 'HEAD'].includes(request.method())) { unexpectedWrites.push(`${request.method()} ${path}`); return route.abort(); }
    return route.continue();
  });
  await page.goto(`${base}/service-docs?type=HR_CHANGE`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Оформить приём', exact: true }).click();
  await page.getByLabel('Сотрудник', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Сотрудник', { exact: true }).inputValue(), personId);
  await page.waitForFunction(() => document.querySelector('#hr-birthDate')?.value === '1999-01-01');
  assert.equal(await page.getByLabel('Должность · РУС', { exact: true }).inputValue(), person.position);
  await page.getByRole('button', { name: 'Отмена', exact: true }).click();
  await page.getByRole('button', { name: 'Создать приказ', exact: true }).click();
  await page.getByLabel('Оформление сотрудника', { exact: true }).selectOption('new');
  await page.getByLabel('ФИО нового сотрудника', { exact: true }).fill('Тестовый Новый Сотрудник');
  await page.getByLabel('ИИН', { exact: true }).fill('990101123457');
  await page.getByLabel('Подразделение', { exact: true }).selectOption(departmentId);
  await page.getByLabel('Дата приёма', { exact: true }).fill('2026-11-26');
  await page.getByLabel('Дата рождения', { exact: true }).fill('1999-01-01');
  await page.getByLabel('Должность · РУС', { exact: true }).fill('Инженер');
  await page.screenshot({ path: 'outputs/employee-admission/hire-desktop.png' });
  for (const width of [390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.screenshot({ path: 'outputs/employee-admission/hire-mobile.png' });
  await page.getByRole('button', { name: 'Сохранить черновик', exact: true }).click();
  await page.waitForFunction(() => new URL(location.href).searchParams.has('document'));
  assert.equal(createPayload.newEmployee.name, 'Тестовый Новый Сотрудник');
  assert.equal(createPayload.newEmployee.birthDate, '1999-01-01');
  assert.equal(createPayload.data.employeeProfile.birthDate, '1999-01-01');
  assert.equal(createPayload.departmentId, departmentId);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/community`, { waitUntil: 'networkidle' });
  await page.locator('.cm-channel').first().waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Дни рождения сегодня', exact: true }).count(), 0);
  await page.screenshot({ path: 'outputs/employee-admission/community-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.cm-channel').first().click();
  await page.getByRole('button', { name: 'Информация о чате', exact: true }).click();
  assert(await page.getByRole('dialog').getByRole('heading', { name: 'Новые сотрудники', exact: true }).isVisible());
  assert.equal(await page.getByRole('dialog').getByRole('heading', { name: 'Дни рождения сегодня', exact: true }).count(), 0);
  assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({ path: 'outputs/employee-admission/community-mobile.png' });
  showWelcome = true;
  user = { ...actualUser, isDemo: false, personId, mustChangePassword: false };
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('dialog').getByRole('heading', { name: '🎉 С днём рождения!', exact: true }).waitFor();
  assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.getByRole('button', { name: 'Спасибо!', exact: true }).click();
  assert.equal(birthdaySeen, true);
  await page.getByRole('dialog').getByRole('heading', { name: 'Добро пожаловать в группу компаний «Азия-Сервис»!', exact: true }).waitFor();
  assert(await page.getByRole('dialog').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({ path: 'outputs/employee-admission/welcome-mobile.png' });
  await page.getByRole('button', { name: 'Начать работу', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(welcomeSeen, true);
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.deepEqual(unexpectedWrites, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, checks: ['import queue prefill', 'new employee fields in draft payload', 'hire editor 390/768/1440px', 'no public birthdays on desktop or mobile', 'birthday and welcome displayed, acknowledged and absent after reload'], actualEmployeeWrites: 0 }, null, 2));
} finally { await browser.close(); }
