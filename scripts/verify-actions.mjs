import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'employee@azia.local', password: '', demo: true }) });
assert.equal(login.status, 201);
const session = await login.json();
const headers = { Authorization: `Bearer ${session.access_token}` };
const response = await fetch(`${base}/api/operations/attention`, { headers });
assert.equal(response.status, 200);
const queue = await response.json();
assert.equal(new Set(queue.items.map(item => item.id)).size, queue.items.length);
assert(queue.items.every(item => item.actionLabel));
assert(queue.items.every(item => !['attendance', 'signature'].includes(item.kind)));
console.log('PASS: employee action API returns unique actionable items with role restrictions');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(token => localStorage.setItem('token', token), session.access_token);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Qyzylorda' }).format(new Date());
  const baseItem = { priority: 1, date: today, detail: 'Проверочная запись', dueKind: 'day', overdue: false, dueToday: false };
  const items = [
    { ...baseItem, id: 'late', kind: 'task', title: 'Просроченная задача', dueAt: '2026-01-01', overdue: true, actionLabel: 'Продолжить задачу', href: '/tasks?task=late' },
    { ...baseItem, id: 'today', kind: 'task', title: 'Задача на сегодня', dueAt: today, dueToday: true, actionLabel: 'Начать задачу', href: '/tasks?task=today' },
    ...Array.from({ length: 33 }, (_, index) => ({ ...baseItem, id: `undated-${index}`, kind: 'returned', title: `Возвращённая заявка ${index + 1}`, actionLabel: 'Исправить документ', href: `/service-docs?document=undated-${index}` })),
  ];
  await page.route('**/api/operations/attention', route => route.fulfill({ json: { items, checkedAt: new Date().toISOString() } }));
  await page.goto(`${base}/attention`, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { name: 'Требует моего действия' }).waitFor();
  assert.equal(await page.locator('.attention-action').count(), 30);
  await page.getByRole('button', { name: 'Следующая страница', exact: true }).click();
  assert.equal(await page.locator('.attention-action').count(), 5);
  await page.getByRole('button', { name: /^Просрочено/ }).click();
  assert.equal(await page.locator('.attention-action').count(), 1);
  assert.equal(await page.locator('.attention-action').getAttribute('href'), '/tasks?task=late');
  await page.getByRole('button', { name: /^Сегодня/ }).click();
  await page.getByRole('heading', { name: 'Задача на сегодня' }).waitFor();
  await page.getByRole('button', { name: /^Без срока/ }).click();
  await page.getByRole('combobox', { name: 'Раздел очереди' }).selectOption('task');
  await page.getByText('По выбранным фильтрам действий нет', { exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Раздел очереди' }).selectOption('');
  await page.getByRole('button', { name: /^Все / }).click();
  const search = page.getByRole('textbox', { name: 'Поиск действия' });
  await search.fill('не существующая запись');
  await page.getByText('По выбранным фильтрам действий нет', { exact: true }).waitFor();
  await search.clear();
  mkdirSync('work/actions', { recursive: true });
  await page.screenshot({ path: 'work/actions/desktop.png', fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /^Просрочено/ }).click();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.screenshot({ path: 'work/actions/mobile.png', fullPage: true, animations: 'disabled' });
  assert.deepEqual(errors, []);
  console.log('PASS: deadlines, category/search filters, pagination, action links, mobile width and browser errors');
} finally { await browser.close(); }
