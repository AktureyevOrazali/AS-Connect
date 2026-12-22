import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../backend/package.json', import.meta.url))('playwright');
const base = 'http://localhost:5174';
const login = await fetch(`${base}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'employee@azia.local', password: '', demo: true }),
});
assert.equal(login.status, 201);
const { user, access_token: token } = await login.json();
const common = {
  authorId: user.id,
  person: { name: 'Тестовый сотрудник' },
  departmentId: 'department',
  department: { name: 'Тестовый отдел' },
  createdAt: '2026-12-17T10:00:00Z',
  lines: [],
  attachments: [],
};

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript(value => localStorage.setItem('token', value), token);
  await page.route('**/api/documents', route => route.fulfill({ json: [
    { ...common, id: 'leave', type: 'LEAVE', subject: 'Заявление на отпуск', status: 'На подпись автора', approvalAccess: { canAct: true } },
    { ...common, id: 'letter', type: 'LETTER', subject: 'Письмо о закупке', status: 'Подписан' },
  ] }));
  await page.goto(`${base}/service-docs`);
  const toolbar = page.getByRole('group', { name: 'Списки документов' });
  const register = page.getByRole('region', { name: 'Реестр документов' });
  const table = register.getByRole('region', { name: 'Список документов' });
  await table.getByText('Письмо о закупке').waitFor();
  assert.equal(await page.getByText('Все документы', { exact: true }).count(), 0);
  assert.equal(await toolbar.getByRole('button').count(), 4);
  assert.equal(await toolbar.locator('.document-queue-count').count(), 1);
  assert.equal(await toolbar.locator('.document-queue-count').innerText(), '1');
  assert.equal(await register.locator('.document-tabs').count(), 0);
  await register.getByRole('button', { name: 'Создать', exact: true }).click();
  const chooser = page.getByRole('dialog', { name: 'Новый документ' });
  await chooser.getByLabel('Тип документа').waitFor();
  await chooser.getByRole('button', { name: 'Отмена' }).click();

  const type = register.getByLabel('Вид документа', { exact: true });
  await type.selectOption('LETTER');
  await table.getByText('Заявление на отпуск').waitFor({ state: 'hidden' });
  await toolbar.getByRole('button', { name: /Требуют действий/ }).click();
  await register.getByText('Документы не найдены').waitFor();
  assert.equal(await type.inputValue(), 'LETTER');
  await type.selectOption('LEAVE');
  await table.getByText('Заявление на отпуск').waitFor();
  assert.equal(new URL(page.url()).searchParams.get('scope'), 'queue');
  assert.equal(new URL(page.url()).searchParams.get('type'), 'LEAVE');

  mkdirSync('work/document-register', { recursive: true });
  await page.screenshot({ path: 'work/document-register/desktop.png', animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await toolbar.waitFor({ state: 'hidden' });
  const scope = register.getByRole('combobox', { name: 'Список документов' });
  assert.equal(await scope.inputValue(), 'queue');
  assert.equal(await scope.getByRole('option').count(), 4);
  const filters = register.getByRole('button', { name: /Фильтры документов/ });
  await filters.click();
  const dialog = page.getByRole('dialog', { name: 'Фильтры документов' });
  assert.equal(await dialog.getByLabel('Вид документа').inputValue(), 'LEAVE');
  await page.waitForFunction(() => {
    const sheet = document.querySelector('.ui-dialog.filter-dialog');
    const bounds = sheet?.getBoundingClientRect();
    return bounds && Math.abs(bounds.bottom - innerHeight) < 1 && Math.abs(bounds.width - innerWidth) < 1;
  });
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await filters.evaluate(el => el === document.activeElement), true);
  const bottomNav = page.getByRole('navigation', { name: 'Быстрая навигация' });
  assert.equal(await bottomNav.getByRole('link', { name: 'Документы', current: 'page' }).count(), 1);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.screenshot({ path: 'work/document-register/mobile.png', animations: 'disabled' });
  console.log('PASS: document scopes, queue count, combined filters, create chooser, mobile filter dialog and bottom navigation');
} finally {
  await browser.close();
}
