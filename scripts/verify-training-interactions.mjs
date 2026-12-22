import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:5184';
const { password } = JSON.parse(await readFile(new URL('../work/training/access.json', import.meta.url), 'utf8'));
const verified = JSON.parse(await readFile(new URL('../work/training/last-verification.json', import.meta.url), 'utf8'));
const creds = { email: 'training-employee', password };
async function call(path, { token, method = 'GET', data, status } = {}) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(data),
  });
  const payload = await response.text();
  const body = payload ? JSON.parse(payload) : null;
  assert.ok(status ? response.status === status : response.ok, path + ': ' + response.status + ' ' + JSON.stringify(body));
  return body;
}
const employee = await call('/auth/login', { method: 'POST', data: creds });
assert.equal((await call('/auth/me', { token: employee.access_token })).testWorkflow, true);
const manager = await call('/auth/test-workflow-role', { token: employee.access_token, method: 'POST', data: { role: 'MANAGER' } });
const branch = await call('/auth/test-workflow-role', { token: employee.access_token, method: 'POST', data: { role: 'BRANCH_DIRECTOR' } });
const scopedEvents = session => call('/timesheet/access-events', { token: session.access_token });
const [team, division] = await Promise.all([scopedEvents(manager), scopedEvents(branch)]);
assert.ok(team.stored && team.events.length >= 4);
assert.ok(team.events.some(event => event.detail === 'Вход'));
assert.ok(!team.events.some(event => event.personName === branch.user.name));
assert.ok(division.events.some(event => event.personName === branch.user.name));
await call('/timesheet/access-events', { token: employee.access_token, status: 403 });
console.log('PASS: saved access events visible within the manager and branch scopes; employee request denied.');

const calendar = '/operations/calendar-events';
const employeeToken = employee.access_token;
const day = '2028-02-29';
const title = 'Проверка календаря ' + randomUUID().slice(0, 8);
let event;
try {
  event = await call(calendar, { token: employeeToken, method: 'POST', data: { title, day, startMinute: 540, endMinute: 570 } });
  const stored = await call(calendar + '?month=2028-02', { token: employeeToken });
  assert.ok(JSON.stringify(stored).includes(event.id));
  const other = await call(calendar + '?month=2028-02', { token: manager.access_token });
  assert.ok(!JSON.stringify(other).includes(event.id));
  const update = { title, day, startMinute: 570, endMinute: 600, revision: event.revision };
  event = (await call(calendar + '/' + event.id, { token: employeeToken, method: 'PATCH', data: update })).event;
  await call(calendar + '/' + event.id, { token: employeeToken, method: 'PATCH', data: update, status: 409 });
} finally {
  if (event) await call(calendar + '/' + event.id + '?revision=' + event.revision, { token: employeeToken, method: 'DELETE' });
}
console.log('PASS: calendar create/edit/delete, leap date, stale revision and personal isolation.');

const branchToken = branch.access_token;
const protocol = {
  number: title,
  date: '2027-03-09',
  place: 'Учебный кабинет',
  subject: title,
  departmentId: branch.user.departmentId,
  chairId: branch.user.id,
  secretaryId: manager.user.id,
  participants: [manager.user.id],
  agenda: [{ title: 'Проверить протокол', status: 'В работе' }],
};
let meeting;
try {
  await call('/meetings', { token: manager.access_token, method: 'POST', data: protocol, status: 403 });
  meeting = await call('/meetings', { token: branchToken, method: 'POST', data: protocol });
  const path = '/meetings/' + meeting.id;
  assert.ok(!(await call('/meetings', { token: manager.access_token })).some(row => row.id === meeting.id));
  await call(path, { token: manager.access_token, status: 404 });
  await call(path, { token: manager.access_token, method: 'PATCH', data: { subject: 'Чужой отдел' }, status: 404 });
  assert.equal((await call(path + '/approve', { token: branchToken, method: 'POST' })).status, 'Утверждено');
  assert.equal((await call(path + '/tasks/0/toggle', { token: branchToken, method: 'POST' })).agenda[0].status, 'Выполнено');
  assert.equal((await call(path + '/cancel', { token: branchToken, method: 'POST' })).status, 'Отменено');
} finally {
  if (meeting) await call('/meetings/' + meeting.id, { token: branchToken, method: 'DELETE' });
}
console.log('PASS: meeting create, approval, agenda completion and cancellation; access to another unit denied.');

const browser = await chromium.launch({ channel: 'msedge' });
try {
  for (const [width, reducedMotion] of [[1440, 'no-preference'], [768, 'no-preference'], [390, 'no-preference'], [320, 'reduce']]) {
    const context = await browser.newContext({ viewport: { width, height: width === 320 ? 680 : 900 }, isMobile: width < 400, hasTouch: width < 400, reducedMotion, colorScheme: width < 400 ? 'dark' : 'light' });
    if (width !== 320) await context.addInitScript(token => localStorage.setItem('token', token), employeeToken);
    await context.addInitScript(() => {
      window.portalAnimations = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (keyframes, options) {
        const animation = animate.call(this, keyframes, options);
        if (animation.id === 'portal-page-enter') window.portalAnimations.push(location.pathname);
        return animation;
      };
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8500);
    const deepLink = base + '/service-docs?document=' + verified.statement;
    if (width === 320) {
      await page.goto(deepLink);
      await page.waitForURL(base + '/login');
      await page.getByLabel('Логин или email').fill(creds.email);
      await page.getByLabel('Пароль', { exact: true }).fill(password);
      await page.getByRole('button', { name: 'Войти', exact: true }).click();
      await page.waitForURL(deepLink);
      await page.getByRole('dialog').waitFor();
    }
    await page.goto(base + '/service-docs');
    const mobile = width <= 760;
    const bottomNav = page.getByRole('navigation', { name: 'Быстрая навигация' });
    if (mobile) {
      const scope = page.getByRole('combobox', { name: 'Список документов' });
      await scope.waitFor();
      assert.equal(await scope.getByRole('option').count(), 4);
      assert.ok(await scope.evaluate(el => {
        const bounds = el.getBoundingClientRect();
        return bounds.left >= 0 && bounds.right <= innerWidth;
      }));
    } else {
      await page.getByRole('group', { name: 'Списки документов' }).waitFor();
    }
    const create = page.getByRole('button', { name: 'Создать', exact: true });
    const control = await create.evaluate(el => {
      const style = getComputedStyle(el);
      return { height: el.getBoundingClientRect().height, radius: style.borderRadius };
    });
    assert.ok(control.height >= 44);
    assert.equal(control.radius, '12px');
    await create.click();
    await page.getByRole('dialog', { name: 'Новый документ' }).waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog', { name: 'Новый документ' }).waitFor({ state: 'hidden' });
    assert.equal(await create.evaluate(el => document.activeElement === el), true);
    if (mobile) {
      await bottomNav.getByRole('link', { name: 'Задачи', exact: true }).click();
    } else {
      const workspace = page.locator('button[aria-controls="portal-pages-workspace"]');
      if (await workspace.getAttribute('aria-expanded') === 'false') await workspace.click();
      await page.locator('#portal-pages-workspace').getByRole('link', { name: 'Мои задачи', exact: true }).click();
    }
    await page.waitForURL(base + '/tasks');
    const search = page.getByRole('searchbox', { name: 'Найти задачу' });
    await search.fill('Учебная проверка');
    const clear = page.getByRole('button', { name: 'Очистить поиск' });
    assert.equal(await clear.evaluate(el => getComputedStyle(el).animationName), reducedMotion === 'reduce' ? 'none' : 'search-clear-in');
    await clear.click();
    await search.press('Escape');
    assert.equal(await search.inputValue(), '');
    if (reducedMotion === 'reduce') {
      assert.deepEqual(await page.evaluate(() => window.portalAnimations), []);
    } else {
      await page.waitForFunction(() => window.portalAnimations.includes('/tasks'));
    }
    if (mobile) {
      const menu = page.getByRole('button', { name: 'Открыть меню', exact: true });
      await menu.click();
      await page.getByRole('button', { name: 'Закрыть меню', exact: true }).first().waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('.mobile-nav-open'));
      assert.equal(await menu.evaluate(el => document.activeElement === el), true);
    }
    assert.deepEqual(errors, []);
    console.log('PASS: ' + width + ' px, dialog focus, deep link or document tabs, route and search motion (' + reducedMotion + ').');
    await context.close();
  }
  const slow = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await slow.addInitScript(token => localStorage.setItem('token', token), manager.access_token);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let requested;
  const requestStarted = new Promise(resolve => { requested = resolve; });
  await slow.route(/\/src\/pages\/Tasks\.tsx(?:\?|$)/, async route => {
    requested();
    await gate;
    await route.continue();
  });
  try {
    await slow.goto(base + '/service-docs');
    const register = slow.getByRole('region', { name: 'Реестр документов' });
    await register.waitFor();
    const topbar = slow.locator('.portal-topbar');
    const dock = slow.getByRole('navigation', { name: 'Быстрая навигация' });
    const start = await topbar.boundingBox();
    const dockStart = await dock.boundingBox();
    await dock.getByRole('link', { name: 'Задачи', exact: true }).click();
    await Promise.race([requestStarted, slow.waitForTimeout(10000).then(() => { throw new Error('Expected a fresh route chunk request'); })]);
    assert.equal(await register.isVisible(), true);
    assert.deepEqual(await topbar.boundingBox(), start);
    release();
    await slow.getByRole('searchbox', { name: 'Найти задачу' }).waitFor();
    assert.equal(await register.isVisible(), false);
    assert.deepEqual(await topbar.boundingBox(), start);
    assert.deepEqual(await dock.boundingBox(), dockStart);
    await slow.goto(base + '/people');
    await dock.waitFor();
    assert.deepEqual(await dock.boundingBox(), dockStart);
    console.log('PASS: slow navigation keeps the previous page and preserves topbar geometry.');
  } finally {
    release();
    await slow.context().close();
  }
} finally {
  await browser.close();
}
