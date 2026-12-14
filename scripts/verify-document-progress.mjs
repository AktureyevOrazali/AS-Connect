import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'employee@azia.local', password: '', demo: true }) });
assert.equal(login.status, 201);
const session = await login.json();
const user = await (await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${session.access_token}` } })).json();
const now = Date.now();
const date = offset => new Date(now + offset).toISOString();
const document = {
  id: 'document-progress-fixture', type: 'LETTER', number: 'ТЕСТ-1', subject: 'Проверка истории согласования', status: 'На подпись', stage: 2, rejected: false,
  authorId: 'author', author: { id: 'author', name: 'Тестовый автор', role: 'NONE', email: 'test@local' }, personId: user.personId, person: { id: user.personId, name: 'Сотрудник' }, departmentId: 'department', department: { id: 'department', name: 'Отдел' },
  approverId: 'second', approver: { id: 'second', name: 'Второй согласующий', role: 'DIRECTOR' }, createdAt: date(-86400000), updatedAt: date(0), data: {}, lines: [], attachments: [], signing: null,
  approvalSteps: [
    { id: 'step1', userId: 'first', position: 1, state: 'signed', user: { name: 'Первый согласующий', role: 'MANAGER' }, startedAt: date(-300000), signedAt: date(-120000) },
    { id: 'step2', userId: 'second', position: 2, state: 'pending', user: { name: 'Второй согласующий', role: 'DIRECTOR' }, startedAt: date(-120000), dueAt: date(-60000) },
  ],
  signatures: [
    { action: 'Отправлено на подпись', user: 'Тестовый автор', date: date(-600000), approver: 'Первый согласующий' },
    { action: 'Отклонено', user: 'Первый согласующий', date: date(-500000), reason: 'Исправьте сумму' },
    { action: 'Отправлено на подпись', user: 'Тестовый автор', date: date(-300000), route: [{ name: 'Первый согласующий' }, { name: 'Второй согласующий' }] },
    { action: 'Подписано ЭЦП', user: 'Первый согласующий', date: date(-120000), step: 1 },
  ],
};
let fixture = document;
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 960 }, timezoneId: 'UTC' });
  await context.addInitScript(token => localStorage.setItem('token', token), session.access_token);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/documents', route => route.fulfill({ json: [fixture] }));
  const open = async () => {
    await page.goto(`${base}/service-docs?scope=mine&document=${document.id}`, { waitUntil: 'networkidle' });
    await page.getByRole('region', { name: 'Ход согласования' }).waitFor();
  };
  await open();
  const progress = page.getByRole('region', { name: 'Ход согласования' });
  assert.match(await progress.innerText(), /Сейчас отвечает: Второй согласующий.*этап 2 из 2/);
  assert.match(await progress.innerText(), /Срок просрочен/);
  assert.equal(await progress.locator('[aria-current="step"]').count(), 1);
  await progress.locator('summary').click();
  await progress.getByText('Повторно отправлен на согласование', { exact: true }).waitFor();
  assert.match(await progress.innerText(), /Маршрут: Первый согласующий → Второй согласующий/);
  assert.match(await progress.innerText(), /Первый согласующий: Первый согласующий/);
  assert.match(await progress.innerText(), /Причина: Исправьте сумму/);
  mkdirSync('work/document-progress', { recursive: true });
  await page.screenshot({ path: 'work/document-progress/desktop.png', animations: 'disabled' });
  console.log('PASS: current owner, active step, overdue deadline, historical routes and resubmission cycles');

  const reason = 'Уточните бюджет <script>window.bad = 1</script>';
  fixture = { ...document, status: 'Отклонено', rejected: true, approvalSteps: document.approvalSteps.map(step => step.id === 'step2' ? { ...step, state: 'rejected' } : step), signatures: [...document.signatures, { action: 'Отклонено', user: 'Второй согласующий', date: date(0), step: 2, reason }] };
  await open();
  assert.match(await progress.innerText(), /Сейчас отвечает: Тестовый автор/);
  assert.equal(await progress.locator('[aria-current="step"]').count(), 0);
  assert.equal(await progress.locator('.approval-return p').innerText(), reason);
  assert.equal(await page.evaluate(() => window.bad), undefined);
  assert.equal(await progress.locator('details').getAttribute('open'), '');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'work/document-progress/mobile.png', animations: 'disabled' });
  const dialogFits = await page.getByRole('dialog').evaluate(element => element.scrollWidth <= element.clientWidth + 1);
  assert(dialogFits);
  console.log('PASS: returned responsibility, visible rejection reason, escaped text and mobile layout');

  fixture = { ...document, status: 'Подписан', approvalSteps: document.approvalSteps.map(step => ({ ...step, state: 'signed' })) };
  await open();
  assert.match(await progress.innerText(), /Согласование завершено/);
  assert.doesNotMatch(await progress.innerText(), /Сейчас отвечает|Срок просрочен/);
  assert.deepEqual(errors, []);
  console.log('PASS: completed state and no browser errors; all document responses mocked, database unchanged');
} finally { await browser.close(); }
