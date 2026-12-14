import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:3001/api';
async function login(email) {
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: '', demo: true }) });
  assert.equal(response.status, 201);
  return (await response.json()).access_token;
}
const admin = await login('admin@azia.local');
const employee = await login('employee@azia.local');
const headers = { Authorization: `Bearer ${admin}` };
const get = (path, token = admin) => fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
for (const path of ['/people/page', '/audit/page']) {
  const first = await (await get(`${path}?limit=10&page=1`)).json();
  const second = await (await get(`${path}?limit=10&page=2`)).json();
  assert(first.items.length <= 10);
  assert.equal(first.total, second.total);
  assert(!second.items.some(item => first.items.some(previous => previous.id === item.id)));
  assert.equal((await get(`${path}?limit=101`)).status, 400);
  assert.equal((await get(`${path}?page=0`)).status, 400);
}
assert.equal((await get('/audit/page', employee)).status, 403);
const allowedIds = new Set((await (await get('/people?compact=true', employee)).json()).map(person => person.id));
const scoped = await (await get('/people/page', employee)).json();
assert(scoped.items.every(person => allowedIds.has(person.id) && person.iin === null));
const compressed = await fetch(`${base}/people/page`, { headers: { ...headers, 'Accept-Encoding': 'gzip' } });
assert.equal(compressed.headers.get('content-encoding'), 'gzip');
assert.equal(compressed.headers.get('cache-control'), 'private, no-store');
console.log('PASS: pagination, input validation, access scope, gzip, private cache headers');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const context = await browser.newContext();
  await context.addInitScript(token => localStorage.setItem('token', token), admin);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/people/page?**', async route => {
    await new Promise(resolve => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto('http://localhost:5174/people', { waitUntil: 'domcontentloaded' });
  await page.getByRole('status', { name: 'Загрузка данных', exact: true }).first().waitFor();
  const input = page.getByRole('searchbox', { name: 'Найти сотрудника по ФИО, ИИН или должности' });
  await input.waitFor({ state: 'visible' });
  await page.waitForLoadState('networkidle');
  await page.unroute('**/api/people/page?**');
  const searches = [];
  page.on('request', request => { if (request.url().includes('/people/page?') && new URL(request.url()).searchParams.get('search')) searches.push(request.url()); });
  await input.pressSequentially('testzz', { delay: 40 });
  assert.equal(searches.length, 0);
  await page.waitForResponse(response => response.url().includes('search=testzz'));
  assert.equal(searches.length, 1);
  await input.clear();
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Следующая страница сотрудников' }).click();
  await page.waitForResponse(response => response.url().includes('/people/page?page=2'));
  assert.deepEqual(errors, []);
  console.log('PASS: visible skeleton, one search after typing stops, page navigation, no browser errors');

  const employeeContext = await browser.newContext();
  await employeeContext.addInitScript(token => localStorage.setItem('token', token), employee);
  const user = await (await get('/auth/me', employee)).json();
  const task = { id: 'performance-fixture', title: 'Тест отката интерфейса', status: 'В работе', priority: 'Обычный', owners: '', text: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), assignments: [{ id: 'assignment', personId: user.personId, status: 'Назначено', person: { id: user.personId, name: 'Тест' } }] };
  const taskPage = await employeeContext.newPage();
  await taskPage.route('**/api/global-tasks**', async route => {
    if (route.request().method() === 'PATCH') {
      await new Promise(resolve => setTimeout(resolve, 700));
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Тестовая ошибка' }) });
    }
    return route.fulfill({ json: route.request().url().includes('/performance-fixture') ? task : [task] });
  });
  await taskPage.goto('http://localhost:5174/tasks?task=performance-fixture', { waitUntil: 'networkidle' });
  await taskPage.getByRole('button', { name: 'Начать', exact: true }).click();
  await taskPage.getByRole('button', { name: 'Сохраняем…', exact: true }).waitFor();
  assert.equal(await taskPage.getByRole('button', { name: 'Начать', exact: true }).count(), 0);
  await taskPage.getByText('Тестовая ошибка', { exact: true }).waitFor();
  await taskPage.getByRole('button', { name: 'Начать', exact: true }).waitFor();
  console.log('PASS: optimistic status update and rollback on failure (mock requests, database unchanged)');
} finally { await browser.close(); }

// Only exercise the worker when CSV imports are explicitly disabled.
const director = await login('director@azia.local');
const integration = await (await get('/integrations/HIKCENTRAL', director)).json();
if (!integration.config?.csvWatcher?.enabled) {
  const response = await fetch(`${base}/integrations/HIKCENTRAL/csv-jobs`, { method: 'POST', headers: { Authorization: `Bearer ${director}` } });
  assert.equal(response.status, 201);
  const { jobId } = await response.json();
  assert(jobId);
  let state;
  for (let attempt = 0; attempt < 20; attempt++) {
    const job = await (await get(`/integrations/csv-jobs/${jobId}`, director)).json();
    state = job.state;
    if (state === 'completed' || state === 'failed') break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert.equal(state, 'completed');
  console.log('PASS: durable CSV queue accepts a job and worker completes it (imports disabled)');
} else console.log('SKIP: queue smoke test because live CSV imports are enabled');
