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
  id: 'document-progress-fixture', type: 'LEAVE', number: 'ТЕСТ-1', subject: 'Заявление на отпуск', status: 'На подпись', stage: 2, rejected: false,
  comment: 'Прошу предоставить отпуск с 10 по 12 января 2030 года.',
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
  const hash = 'test-snapshot';
  await page.route('**/api/documents/*/signing', route => route.fulfill({ json: {
    hash, verificationConfigured: true, content: Buffer.from(JSON.stringify({
      documentId: document.id, type: document.type, subject: document.subject,
      employee: document.person.name, author: document.author.name, comment: document.comment,
      data: { kind: 'отпуск', organizationName: 'Учебная организация', recipientName: 'Тестовый директор' },
    })).toString('base64'),
  } }));
  const open = async () => {
    await page.goto(`${base}/service-docs?scope=mine&document=${document.id}`, { waitUntil: 'networkidle' });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('article', { name: 'Печатный вид заявления' }).waitFor();
    assert.equal(await dialog.locator('details').count(), 0);
    assert.doesNotMatch(await dialog.innerText(), /Маршрут согласования|История согласования|Версия для подписи|ezSigner/);
    return dialog;
  };
  fixture = { ...document, authorId: 'other', approvalAccess: { canAct: true }, signing: { hash },
    attachments: [{ id: 'attachment', path: '/uploads/test.png', originalName: 'Снимок экрана.png' }] };
  const dialog = await open();
  assert.equal(await dialog.locator('.document-detail-heading .status').innerText(), 'На подпись');
  const attachment = dialog.getByRole('link', { name: 'Снимок экрана.png' });
  assert.equal(await attachment.getAttribute('href'), '/uploads/test.png');
  await attachment.focus();
  assert(await attachment.evaluate(element => element === window.document.activeElement));
  assert(await dialog.getByRole('button', { name: 'Подписать заявление' }).isEnabled());
  mkdirSync('work/document-progress', { recursive: true });
  await page.screenshot({ path: 'work/document-progress/desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'work/document-progress/mobile.png', animations: 'disabled' });
  assert(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1));

  const reason = 'Уточните бюджет <script>window.bad = 1</script>';
  fixture = { ...fixture, status: 'Отклонено', rejected: true, approvalAccess: { canAct: false }, signatures: [...document.signatures, { action: 'Отклонено', user: 'Второй согласующий', date: date(0), step: 2, reason }] };
  await open();
  await dialog.getByText(reason, { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.bad), undefined);
  assert.equal(await dialog.getByRole('button', { name: 'Подписать заявление' }).count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: compact card, status, attachments, assigned signer action, returned reason, desktop and mobile');
} finally { await browser.close(); }
