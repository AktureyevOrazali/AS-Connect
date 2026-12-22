import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
mkdirSync('work/personal-dashboard', { recursive: true });
try {
  for (const role of ['director', 'deputy', 'employee', 'admin', 'hr', 'accounting', 'manager', 'branch']) {
    const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `${role}@azia.local`, password: '', demo: true }) });
    assert.equal(login.status, 201, role);
    const session = await login.json();
    assert(session.user.permissions.includes('dashboard:personal'), role);
    const headers = { Authorization: `Bearer ${session.access_token}` };
    const response = await fetch(`${base}/api/global-tasks?scope=mine`, { headers });
    assert.equal(response.status, 200);
    const actual = await response.json();
    assert(actual.every(t => (t.selfAssigned && t.creatorId === session.user.id) || (session.user.personId && t.assignments.some(a => a.personId === session.user.personId))), role);
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    await context.addInitScript(token => localStorage.setItem('token', token), session.access_token);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Мой прогресс', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Моя неделя', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Мои задачи', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Распределение задач', exact: true }).waitFor();
    if (role === 'director' || role === 'deputy') {
      const now = new Date().toISOString();
      const dto = { priority: 'Средний', text: 'Тест интерфейса без записи в БД', owners: '', status: 'Назначено', createdAt: now, updatedAt: now, dueDate: now, creator: { id: session.user.id, name: session.user.name } };
      const own = { ...dto, id: 'own-test', title: 'Моя личная задача', selfAssigned: true, creatorId: session.user.id, assignments: [] };
      const done = { ...own, id: 'done-test', title: 'Моя завершённая задача', status: 'Выполнено' };
      const foreign = { ...dto, id: 'foreign-test', title: 'Задача другого сотрудника', creatorId: session.user.id, assignments: [{ personId: 'another-person', status: 'Назначено', person: { id: 'another-person', name: 'Коллега' } }] };
      const nextTasks = [1, 2, 3].map(index => ({ ...own, id: `next-${index}`, title: `Моя задача ${index}`, dueDate: new Date(Date.parse(now) + index * 86_400_000).toISOString() }));
      let tasks = [own, done, ...nextTasks, foreign];
      await page.route('**/api/global-tasks**', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.pathname.startsWith('/api/global-tasks/board/')) {
          const columns = ['Назначено', 'В работе', 'Выполнено'].map(status => ({ id: status, title: status, status }));
          return route.fulfill({ json: { revision: 1, columns, placements: {} } });
        }
        if (request.method() === 'POST') {
          const body = request.postDataJSON();
          assert.equal(body.assignToSelf, true);
          assert.equal(body.assigneeIds, undefined);
          const created = { ...own, id: 'created-test', title: body.title };
          tasks.push(created);
          return route.fulfill({ status: 201, json: created });
        }
        const match = url.pathname.match(/\/global-tasks\/([^/]+)(\/status)?$/);
        if (match) {
          const task = tasks.find(t => t.id === match[1]);
          if (request.method() === 'PATCH') task.status = request.postDataJSON().status;
          return route.fulfill({ json: task });
        }
        // Also inject a foreign task in the personal response to verify UI isolation.
        return route.fulfill({ json: tasks });
      });
      await page.reload({ waitUntil: 'networkidle' });
      await page.getByRole('progressbar', { name: 'Выполненные задачи' }).waitFor();
      assert.equal(await page.getByRole('progressbar', { name: 'Выполненные задачи' }).getAttribute('aria-valuemax'), '5');
      assert.equal(await page.getByRole('progressbar', { name: 'Выполненные задачи' }).getAttribute('aria-valuenow'), '1');
      assert.equal(await page.getByText(foreign.title, { exact: true }).count(), 0);
      const preview = page.getByRole('region', { name: 'Список моих задач' });
      await preview.waitFor();
      assert.equal(await preview.getByRole('link').count(), 5);
      assert.equal(await preview.getByRole('progressbar').count(), 5);
      assert.match(await page.locator('.tasks-panel-compact .ui-count-badge').innerText(), /5$/);
      for (const [width, height] of [[1920, 944], [1440, 720]]) {
        await page.setViewportSize({ width, height });
        const geometry = await preview.evaluate(list => {
          list.scrollTop = 0;
          const viewport = list.getBoundingClientRect();
          const panel = list.closest('.tasks-panel').getBoundingClientRect();
          const charts = document.querySelector('.bencho-workload').getBoundingClientRect();
          const bounds = [...list.querySelectorAll('a')].map(row => row.getBoundingClientRect());
          const availableHeight = list.parentElement.clientHeight;
          return {
            fits: viewport.bottom <= panel.bottom + 1 && panel.bottom <= charts.top,
            visible: bounds.filter(row => row.bottom <= viewport.bottom + 1).length,
            capacity: Math.min(bounds.length, Math.floor((availableHeight + 1) / bounds[0].height)),
            partial: bounds.some(row => row.top < viewport.bottom - 1 && row.bottom > viewport.bottom + 1),
          };
        });
        assert.equal(geometry.visible, geometry.capacity, `Dashboard fills the available space at ${width}×${height}`);
        assert(geometry.fits && geometry.visible >= 3 && !geometry.partial, `Dashboard only shows complete rows at ${width}×${height}`);
      }
      await preview.focus();
      await page.keyboard.press('End');
      await page.waitForFunction(() => {
        const list = document.querySelector('.tasks-panel-compact .tasks-list');
        return list.scrollTop > 0 && list.lastElementChild.getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1;
      });
      assert.equal(await preview.getByText(done.title, { exact: true }).count(), 1);
      await preview.evaluate(list => { list.scrollTop = 0; });
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.screenshot({ path: `work/personal-dashboard/${role}.png`, fullPage: true });
      await page.goto(`${base}/tasks`, { waitUntil: 'networkidle' });
      await page.getByText(nextTasks[2].title, { exact: true }).waitFor();
      assert.equal(await page.getByText(foreign.title, { exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Поставленные мной', exact: true }).click();
      await page.getByText(foreign.title, { exact: true }).waitFor();
      assert.equal(await page.getByText(own.title, { exact: true }).count(), 0);
      await page.getByRole('button', { name: 'Доска', exact: true }).click();
      await page.getByRole('region', { name: 'Назначено', exact: true }).getByText(foreign.title, { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Список', exact: true }).click();
      await page.getByRole('button', { name: 'Контроль задач', exact: true }).click();
      await page.getByText(foreign.title, { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Назначенные мне', exact: true }).click();
      await page.getByRole('button', { name: 'Новая задача', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Новая задача' });
      assert(await dialog.getByRole('switch', { name: 'Назначить себе' }).isChecked());
      await dialog.getByLabel('Название', { exact: true }).fill('Создана себе в проверке');
      await dialog.getByLabel('Описание', { exact: true }).fill('Проверка интерфейса');
      await dialog.getByRole('button', { name: 'Создать', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      await page.getByText('Создана себе в проверке', { exact: true }).click();
      await page.getByRole('button', { name: 'Начать', exact: true }).click();
      await page.getByRole('button', { name: 'Завершить', exact: true }).click();
      await page.getByRole('dialog').getByText('Выполнено', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Закрыть', exact: true }).last().click();
      if (role === 'deputy') {
        await page.goto(`${base}/users`, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { name: 'Раздел недоступен' }).waitFor();
        await page.locator('.section-page-content').getByRole('link', { name: 'Моя работа', exact: true }).click();
        await page.getByRole('heading', { name: 'Мой прогресс' }).waitFor();
      }
    }
    assert.deepEqual(errors, [], role);
    await context.close();
    console.log(`PASS: ${role} personal dashboard and actual personal API scope${['director', 'deputy'].includes(role) ? ', foreign-task isolation, management tab, self-create/start/complete' : ''}`);
  }
  console.log('PASS: all 8 roles; no business data changed.');
} finally { await browser.close(); }
