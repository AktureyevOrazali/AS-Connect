import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(new URL('../backend/package.json', import.meta.url))('playwright');
const base = 'http://localhost:5174';
const login = await fetch(`${base}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'employee@azia.local', password: '', demo: true }),
});
assert.equal(login.status, 201);
const { access_token: token } = await login.json();
const profile = await fetch(`${base}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
assert.equal(profile.status, 200);
const user = await profile.json();
const browser = await chromium.launch({ channel: 'msedge', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(value => localStorage.setItem('token', value), token);
  const events = [
    { id: 'event-1', day: '2030-01-02', startMinute: 720, endMinute: 780, title: 'Подготовка' },
    { id: 'event-2', day: '2030-01-02', startMinute: 780, endMinute: 840, title: 'Встреча команды', predecessorId: 'event-1' },
    { id: 'event-overlap', day: '2030-01-02', startMinute: 735, endMinute: 765, title: 'Звонок' },
  ].map(event => ({ predecessorId: null, revision: 1, ...event }));
  await page.route('**/api/operations/calendar-events**', route => route.fulfill({ json: events }));
  await page.route('**/api/auth/me', route => route.fulfill({
    json: { ...user, role: 'HR', permissions: [...user.permissions, 'people:manage'], personId: 'calendar-test-person' },
  }));
  await page.route('**/api/operations/my-calendar?**', route => route.fulfill({ json: {
    people: [], calendar: [],
    plans: [{ date: '2030-01-02', isWorking: true, workStart: '09:00', workEnd: '18:00' }],
    absences: [{ date: '2030-01-03', kind: 'Отпуск' }],
    tasks: [{ id: 'task-1', title: 'Подготовить отчёт', status: 'В работе', dueDate: '2030-01-02' }],
  } }));
  await page.goto(`${base}/my-calendar?month=2030-01`);
  const entry = page.getByRole('button', { name: /Открыть событие «Встреча команды»/ });
  await entry.waitFor();
  const weekGrid = page.locator('.calendar-week-scroll');
  const fillsPage = () => weekGrid.evaluate(el => {
    const pageBottom = el.closest('.section-page-content').getBoundingClientRect().bottom;
    return Math.abs(pageBottom - el.getBoundingClientRect().bottom) <= 12;
  });
  assert(await fillsPage());
  const toolbar = page.locator('.calendar-toolbar');
  const switcher = page.getByRole('group', { name: 'Вид календаря' });
  const switcherBox = () => switcher.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  });
  const desktopSwitcher = await switcherBox();
  assert.equal(await toolbar.count(), 1);
  assert.equal(await toolbar.getByRole('button', { name: 'Событие', exact: true }).count(), 0);
  const actionRows = await toolbar.evaluate(el => [...el.children].map(child => Math.round(child.getBoundingClientRect().top)));
  assert(Math.abs(actionRows[0] - actionRows[1]) < 5);
  const prepBox = await page.locator('[data-event-id="event-1"]').boundingBox();
  const overlapBox = await page.locator('[data-event-id="event-overlap"]').boundingBox();
  const meetingBox = await entry.boundingBox();
  assert(prepBox && overlapBox && meetingBox);
  assert(prepBox.x + prepBox.width <= overlapBox.x && overlapBox.width < meetingBox.width);
  mkdirSync('work/calendar-toolbar', { recursive: true });
  await page.screenshot({ path: 'work/calendar-toolbar/desktop.png', animations: 'disabled' });
  const details = page.getByRole('dialog', { name: 'Встреча команды' });
  const checkDetails = async () => {
    await details.getByText('13:00–14:00', { exact: true }).waitFor();
    await details.getByText('После «Подготовка»', { exact: true }).waitFor();
    await details.getByText('60 мин', { exact: true }).waitFor();
  };
  await entry.click();
  await checkDetails();
  await page.screenshot({ path: 'work/calendar-toolbar/details.png', animations: 'disabled' });
  await details.getByRole('button', { name: 'Закрыть' }).click();
  await entry.focus();
  await entry.press('Enter');
  await checkDetails();
  await details.getByRole('button', { name: 'Редактировать' }).click();
  const editor = page.getByRole('dialog', { name: 'Изменить событие' });
  assert.equal(await editor.getByLabel('Название').inputValue(), 'Встреча команды');
  await editor.getByRole('button', { name: 'Отмена' }).click();
  await page.getByRole('button', { name: 'Повестка' }).click();
  assert.deepEqual(await switcherBox(), desktopSwitcher);
  assert(await switcher.getByRole('button', { name: 'Повестка' }).evaluate(el => el === document.activeElement));
  await page.getByRole('button', { name: /Встреча команды/ }).click();
  await checkDetails();
  await details.getByRole('button', { name: 'Закрыть' }).click();
  await page.getByRole('button', { name: 'Месяц', exact: true }).click();
  assert.deepEqual(await switcherBox(), desktopSwitcher);
  const monthGrid = page.getByRole('region', { name: 'Мой план на месяц' });
  await monthGrid.getByText('09:00–18:00', { exact: true }).waitFor();
  await monthGrid.getByText('Отпуск', { exact: true }).waitFor();
  assert.equal(await monthGrid.getByText('Подготовить отчёт').count(), 0);
  assert.equal(await page.getByRole('link', { name: 'Открыть мои задачи', exact: true }).count(), 0);
  assert.equal(await monthGrid.locator('.month-calendar-weekday').count(), 7);
  assert.equal(await monthGrid.locator('.month-calendar-day').count(), 35);
  const cellSizes = grid => grid.locator('.month-calendar-day').evaluateAll(cells => cells.map(cell => {
    const { width, height } = cell.getBoundingClientRect();
    return [width, height];
  }));
  const personalSizes = await cellSizes(monthGrid);
  assert.equal(new Set(personalSizes.map(([, height]) => height)).size, 1);
  await page.getByRole('button', { name: 'Следующий месяц' }).click();
  assert.equal(await page.getByLabel('Месяц календаря').inputValue(), '2030-02');
  await page.getByRole('button', { name: 'Предыдущий месяц' }).click();
  await monthGrid.getByRole('button', { name: /13:00 Встреча команды/ }).waitFor();
  await page.screenshot({ path: 'work/calendar-toolbar/month-desktop.png', animations: 'disabled' });
  await page.getByRole('button', { name: /13:00 Встреча команды/ }).click();
  await checkDetails();
  await details.getByRole('button', { name: 'Закрыть' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await monthGrid.locator('.month-calendar-day:visible').count(), 31);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.screenshot({ path: 'work/calendar-toolbar/month-mobile.png', animations: 'disabled' });
  const mobileSwitcher = await switcherBox();
  await switcher.getByRole('button', { name: 'Неделя' }).press('Enter');
  assert.deepEqual(await switcherBox(), mobileSwitcher);
  await entry.waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  assert(await fillsPage());
  await page.screenshot({ path: 'work/calendar-toolbar/mobile.png', animations: 'disabled' });

  await page.setViewportSize({ width: 1440, height: 900 });
  const expectedChanges = [[840, 900], [840, 930]];
  await page.route('**/api/operations/calendar-events/event-2', async route => {
    const { day, startMinute, endMinute } = route.request().postDataJSON();
    assert.equal(route.request().method(), 'PATCH');
    assert.equal(day, '2030-01-03');
    assert.deepEqual([startMinute, endMinute], expectedChanges.shift());
    events[1] = { ...events[1], day, startMinute, endMinute, revision: events[1].revision + 1 };
    await route.fulfill({ json: { event: events[1], shifted: [] } });
  });
  await entry.scrollIntoViewIfNeeded();
  const box = await entry.boundingBox();
  assert(box);
  const dayWidth = await entry.locator('xpath=ancestor::*[@data-calendar-day]').evaluate(el => el.getBoundingClientRect().width);
  await page.mouse.move(box.x + 15, box.y + 15);
  await page.mouse.down();
  await page.mouse.move(box.x + 15 + dayWidth, box.y + 71, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('status').getByText('Событие обновлено', { exact: true }).waitFor();
  assert.equal(await details.count(), 0);
  const resize = page.locator('[data-event-id="event-2"] .calendar-week-resize');
  await resize.hover();
  const handle = await resize.boundingBox();
  assert(handle);
  const resized = page.waitForResponse(response => response.url().endsWith('/calendar-events/event-2') && response.request().method() === 'PATCH');
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 + 28, { steps: 5 });
  await page.mouse.up();
  assert((await resized).ok());
  await page.getByRole('button', { name: /Открыть событие «Встреча команды», 14:00–15:30/ }).waitFor();
  console.log('PASS: event overlap, details in all views, cross-day drag and duration resize');

  await page.route('**/api/documents?type=TRIP', route => route.fulfill({ json: [{
    id: 'trip-1', type: 'TRIP', destination: 'Алматы', subject: 'Встреча с партнёром',
    personId: 'traveler', person: { name: 'Тестовый сотрудник' }, departmentId: 'department',
    startDate: '2030-01-08', endDate: '2030-01-10', createdAt: '2029-12-20',
    status: 'Черновик', amount: 15000, comment: 'Тестовая командировка',
    data: { employees: [{ personId: 'second-traveler', name: 'Второй участник' }] },
    lines: [], attachments: [],
  }] }));
  await page.getByRole('combobox', { name: 'Календарь', exact: true }).selectOption('trips');
  const tripToolbar = page.locator('.trip-toolbar');
  const tripMonth = tripToolbar.getByRole('group', { name: 'Перейти к месяцу' });
  const tripGrid = page.getByRole('region', { name: /Календарь командировок, прокручивается/ });
  const tripEntry = tripGrid.getByRole('button', { name: /Алматы/ }).first();
  await tripEntry.waitFor();
  await tripMonth.getByRole('button', { name: 'Следующий месяц' }).click();
  assert.equal(await tripToolbar.getByLabel('Месяц графика командировок').inputValue(), '2030-02');
  await tripMonth.getByRole('button', { name: 'Сегодня', exact: true }).click();
  assert(await tripMonth.getByRole('button', { name: 'Сегодня', exact: true }).isDisabled());
  await tripToolbar.getByLabel('Месяц графика командировок').fill('2030-01');
  await tripToolbar.getByLabel('Месяц графика командировок').blur();
  await tripEntry.waitFor();
  assert.deepEqual(await cellSizes(tripGrid), personalSizes);
  const rows = await tripToolbar.evaluate(el => [...el.children].map(child => {
    const box = child.getBoundingClientRect();
    return box.top + box.height / 2;
  }));
  assert(Math.abs(rows[0] - rows[1]) < 5);
  await page.screenshot({ path: 'work/calendar-toolbar/trips-desktop.png', animations: 'disabled' });
  await tripEntry.press('Enter');
  const tripDetails = page.getByRole('dialog', { name: 'Алматы', exact: true });
  await tripDetails.getByText('08.01.2030 — 10.01.2030', { exact: true }).waitFor();
  await tripDetails.getByText('Второй участник', { exact: true }).waitFor();
  await tripDetails.getByText('Встреча с партнёром', { exact: true }).waitFor();
  await page.screenshot({ path: 'work/calendar-toolbar/trip-details.png', animations: 'disabled' });
  await tripDetails.getByRole('button', { name: 'Открыть документ' }).click();
  await page.getByRole('dialog', { name: /Командировка №/ }).waitFor();
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();

  await tripToolbar.getByRole('button', { name: 'Фильтры командировок' }).click();
  const filters = page.getByRole('dialog', { name: 'Фильтры командировок' });
  await filters.getByRole('searchbox', { name: 'Поиск командировок' }).fill('нет совпадения');
  await filters.getByRole('button', { name: 'Готово' }).click();
  await page.getByText('В этом месяце командировок по выбранным фильтрам нет.').waitFor();
  await tripToolbar.getByRole('button', { name: /Фильтры командировок/ }).click();
  await filters.getByRole('button', { name: 'Сбросить' }).click();
  await filters.getByRole('button', { name: 'Готово' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const agendaEntry = page.getByRole('button', { name: /Алматы/ });
  await agendaEntry.waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  const mobileRows = await tripToolbar.evaluate(el => [...el.children].map(child => {
    const box = child.getBoundingClientRect();
    return box.top + box.height / 2;
  }));
  assert(Math.abs(mobileRows[0] - mobileRows[2]) < 5);
  await page.screenshot({ path: 'work/calendar-toolbar/trips-mobile.png', animations: 'disabled' });
  await agendaEntry.click();
  await tripDetails.getByRole('button', { name: 'Открыть документ' }).waitFor();
  console.log('PASS: trip toolbar, summary from desktop and mobile, full document and filters');
  await tripDetails.getByRole('button', { name: 'Закрыть' }).click();

  const department = { id: 'department', name: 'Тестовый отдел' };
  await page.route('**/api/vacations', route => route.fulfill({ json: [
    { id: 'plan', personId: 'employee-1', person: { id: 'employee-1', name: 'Тестовый сотрудник' }, departmentId: department.id, department, startDate: '2029-12-31', endDate: '2030-01-03', status: 'Запланирован' },
    { id: 'confirmed', personId: 'employee-2', person: { id: 'employee-2', name: 'Второй сотрудник' }, departmentId: department.id, department, startDate: '2030-01-02', endDate: '2030-01-04', status: 'Подтверждён', readOnly: true, orderId: 'test-order' },
  ] }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('combobox', { name: 'Календарь', exact: true }).selectOption('vacations');
  const vacationGrid = page.getByRole('region', { name: 'Календарь отпусков' });
  const planned = vacationGrid.getByRole('button', { name: 'Тестовый сотрудник', exact: true });
  await planned.first().waitFor();
  assert.equal(await planned.count(), 4);
  assert.deepEqual(await cellSizes(vacationGrid), personalSizes);
  await page.getByRole('button', { name: 'Остатки', exact: true }).waitFor();
  await page.screenshot({ path: 'work/calendar-toolbar/vacations-desktop.png', animations: 'disabled' });
  await planned.first().press('Enter');
  const vacationDetails = page.getByRole('dialog', { name: 'Отпуск', exact: true });
  await vacationDetails.getByText('4 календ. дн.', { exact: true }).waitFor();
  await page.screenshot({ path: 'work/calendar-toolbar/vacation-details.png', animations: 'disabled' });
  await vacationDetails.getByRole('button', { name: 'Редактировать' }).click();
  const vacationEditor = page.getByRole('dialog', { name: 'План отпуска' });
  await vacationEditor.getByRole('button', { name: 'Отмена' }).click();
  await vacationGrid.getByRole('button', { name: 'Второй сотрудник', exact: true }).first().click();
  assert.equal(await vacationDetails.getByRole('link', { name: 'Открыть приказ' }).getAttribute('href'), '/service-docs?document=test-order');
  assert.equal(await vacationDetails.getByRole('button', { name: 'Редактировать' }).count(), 0);
  await vacationDetails.getByRole('button', { name: 'Закрыть' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const vacationAgenda = page.getByRole('region', { name: 'Отпуска выбранного месяца' });
  await vacationAgenda.getByRole('button', { name: /Второй сотрудник/ }).waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await page.screenshot({ path: 'work/calendar-toolbar/vacations-mobile.png', animations: 'disabled' });
  await vacationAgenda.getByRole('button', { name: /Второй сотрудник/ }).click();
  await vacationDetails.getByRole('link', { name: 'Открыть приказ' }).waitFor();
  console.log('PASS: exact cell sizes across all three grids, vacations spanning months, edit vs order, mobile agenda');

  const newEvents = [];
  await page.route('**/api/operations/calendar-events**', async route => {
    if (route.request().method() === 'POST') {
      const created = { id: 'first-event', revision: 1, ...route.request().postDataJSON() };
      newEvents.push(created);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    await route.fulfill({ json: newEvents });
  });
  await page.setViewportSize({ width: 1920, height: 948 });
  await page.goto(`${base}/my-calendar`);
  const timeGrid = page.getByRole('region', { name: 'Шкала времени в часовом поясе портала' });
  const todayButton = page.getByRole('button', { name: 'Сегодня', exact: true });
  const days = page.getByRole('group', { name: 'Дни недели' });
  const centeredDates = () => days.locator('.calendar-week-day').evaluateAll(headers => headers.every(header => {
    const cell = header.getBoundingClientRect();
    const number = header.querySelector('time strong').getBoundingClientRect();
    const add = header.querySelector('button').getBoundingClientRect();
    return Math.abs((cell.left + cell.right) / 2 - (number.left + number.right) / 2) <= 1
      && number.right <= add.left && add.right <= cell.right;
  }));
  await timeGrid.waitFor();
  assert.equal(await timeGrid.locator('.calendar-week-event').count(), 0);
  assert.equal(await days.getByRole('button').count(), 7);
  assert(await todayButton.isDisabled());
  assert.equal(await days.locator('[aria-current="date"]').count(), 1);
  assert(await centeredDates(), 'Every date should be centered in its desktop column');
  await page.screenshot({ path: 'work/calendar-toolbar/empty-desktop.png', animations: 'disabled' });
  await page.getByRole('button', { name: 'Следующая неделя' }).click();
  await timeGrid.waitFor();
  assert(await todayButton.isEnabled());
  assert.equal(await days.locator('[aria-current="date"]').count(), 0);
  await todayButton.click();
  assert(await todayButton.isDisabled());
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  assert(await centeredDates(), 'Mobile date numbers should stay clear of the add buttons');
  await page.screenshot({ path: 'work/calendar-toolbar/empty-mobile.png', animations: 'disabled' });
  const dayButton = days.getByRole('button').last();
  const pickedDay = await days.locator('time').last().getAttribute('datetime');
  await dayButton.press('Enter');
  const firstEvent = page.getByRole('dialog', { name: 'Новое событие' });
  assert.equal(await firstEvent.getByLabel('Дата', { exact: true }).inputValue(), pickedDay);
  await firstEvent.getByLabel('Название').fill('Первое событие');
  await firstEvent.getByRole('button', { name: 'Сохранить' }).click();
  await page.getByRole('button', { name: /Открыть событие «Первое событие»/ }).waitFor();
  assert.equal(await timeGrid.locator('.calendar-week-event').count(), 1);
  await page.setViewportSize({ width: 1920, height: 948 });
  assert(await page.locator('.calendar-week-scroll').evaluate(region =>
    Math.abs(region.querySelector('.calendar-week-timeline').getBoundingClientRect().width - region.clientWidth) <= 1));
  await page.screenshot({ path: 'work/calendar-toolbar/week-with-event.png', animations: 'disabled' });
  const track = timeGrid.locator('.calendar-week-track').first();
  const slot = await track.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + (10 * 60 + 37) * rect.height / 1440 };
  });
  await page.mouse.click(slot.x, slot.y);
  await firstEvent.waitFor();
  assert.equal(await firstEvent.getByLabel('Начало').inputValue(), '10:30');
  console.log('PASS: stable week grid on desktop and mobile, Today navigation, keyboard creation and slot selection');
} finally {
  await browser.close();
}
