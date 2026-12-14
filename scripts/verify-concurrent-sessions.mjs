import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
require('dotenv').config({ path: ['backend/.env.local', 'backend/.env'], quiet: true });
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const { chromium } = require('playwright');
const db = new PrismaClient();
const base = process.env.SESSION_TEST_URL || 'http://localhost:5174';
const runId = randomUUID();
const users = Array.from({ length: 100 }, (_, i) => ({
  id: randomUUID(), email: `session-check-${runId}-${i}@test.invalid`,
  login: `session-check-${runId}-${i}`, name: `Проверка сессий ${i}`, role: 'NONE',
}));
const tasks = users.map(user => ({ id: randomUUID(), creatorId: user.id, selfAssigned: true,
  title: `Проверка изоляции ${runId}`, text: 'Временные данные проверки', owners: '', priority: 'Обычный' }));
const password = randomBytes(24).toString('base64url');
const report = { startedAt: new Date().toISOString(), base, userCount: users.length, checks: [], loads: [] };
let browser;
const check = message => { report.checks.push(message); console.log(`PASS: ${message}`); };
async function request(path, token, options = {}) {
  const response = await fetch(`${base}/api${path}`, {
    ...options, signal: AbortSignal.timeout(30_000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers },
  });
  const body = await response.json();
  return { status: response.status, body, cache: response.headers.get('cache-control') };
}
async function login(index, suppliedPassword = password) {
  return request('/auth/login', null, { method: 'POST', body: JSON.stringify({ email: users[index].login, password: suppliedPassword }) });
}
const me = async (token, index) => {
  const result = await request('/auth/me', token);
  assert.equal(result.status, 200); assert.equal(result.body.id, users[index].id);
  assert.equal(result.cache, 'private, no-store');
};
try {
  assert.equal((await request('/health')).status, 200);
  const hash = await bcrypt.hash(password, 10);
  await db.user.createMany({ data: users.map(user => ({ ...user, password: hash })) });
  await db.globalTask.createMany({ data: tasks });
  const startLogin = performance.now();
  const sessions = await Promise.all(users.map((_, i) => login(i)));
  sessions.forEach((s, i) => { assert.equal(s.status, 201); assert.equal(s.body.user.id, users[i].id); });
  report.loginBurstMs = Math.round(performance.now() - startLogin);
  check('100 concurrent password logins preserve individual identities');
  const tokens = sessions.map(s => s.body.access_token);
  assert.equal((await request('/auth/me')).status, 401);
  assert.equal((await request('/auth/me', `${tokens[0]}broken`)).status, 401);
  assert.equal((await login(0, 'wrong-password')).status, 401);
  await me(tokens[0], 0);
  const otherDevice = await login(0);
  assert.equal(otherDevice.status, 201);
  await me(tokens[0], 0); await me(otherDevice.body.access_token, 0);
  check('Second-device login and failed login leave existing sessions valid; missing/invalid tokens rejected');
  assert.equal((await request(`/global-tasks/${tasks[1].id}`, tokens[0])).status, 404);
  assert.equal((await request('/users', tokens[0])).status, 403);
  check('Another user’s private task and user administration are inaccessible');

  for (const concurrency of [10, 50, 100]) {
    const timings = [], failures = [], statuses = {};
    const started = performance.now();
    await Promise.all(Array.from({ length: concurrency }, async (_, index) => {
      for (let step = 0; step < 15; step++) {
        const path = ['/auth/me', '/global-tasks?scope=mine', '/operations/attention', '/documents', `/global-tasks/${tasks[index].id}`][step % 5];
        const begin = performance.now();
        try {
          const result = await request(path, tokens[index]);
          statuses[result.status] = (statuses[result.status] || 0) + 1;
          assert.equal(result.status, 200, path);
          if (path === '/auth/me') assert.equal(result.body.id, users[index].id);
          if (path === '/global-tasks?scope=mine') assert.deepEqual(result.body.map(t => t.id), [tasks[index].id]);
          if (path === '/documents') assert.deepEqual(result.body, []);
          if (path.startsWith('/global-tasks/')) assert.equal(result.body.creatorId, users[index].id);
        } catch (error) { failures.push({ path, message: error.message }); }
        timings.push(performance.now() - begin);
      }
    }));
    timings.sort((a, b) => a - b);
    const duration = performance.now() - started;
    const result = { concurrency, requests: timings.length, durationMs: Math.round(duration),
      requestsPerSecond: +(timings.length / duration * 1000).toFixed(1),
      p50Ms: Math.round(timings[Math.floor(timings.length * .5)]),
      p95Ms: Math.round(timings[Math.floor(timings.length * .95)]),
      maxMs: Math.round(timings.at(-1)), statuses, failures };
    report.loads.push(result); console.log(JSON.stringify(result));
    assert.equal(failures.length, 0, `Load at concurrency ${concurrency}`);
  }

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const errors = [];
  const devices = [
    { viewport: { width: 1440, height: 1000 } },
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    { viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true },
  ];
  const contexts = await Promise.all(devices.map(d => browser.newContext(d)));
  const pages = await Promise.all(contexts.map(async (context, i) => {
    const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${base}/login`);
    await page.locator('#loginEmail').fill(users[i].login);
    await page.locator('#loginPassword').fill(password);
    await page.getByRole('button', { name: 'Войти', exact: true }).click();
    await page.waitForURL(`${base}/`);
    await page.goto(`${base}/profile`);
    await page.getByRole('heading', { name: users[i].name, exact: true }).waitFor();
    return page;
  }));
  await pages[0].reload();
  await pages[0].getByRole('heading', { name: users[0].name, exact: true }).waitFor();
  check('Independent desktop, phone and tablet contexts: real login form, correct profile, reload persistence');

  const sibling = await contexts[0].newPage();
  await sibling.goto(`${base}/profile`);
  await sibling.getByRole('heading', { name: users[0].name, exact: true }).waitFor();
  await sibling.evaluate(token => localStorage.setItem('token', token), tokens[3]);
  await pages[0].getByRole('heading', { name: users[3].name, exact: true }).waitFor();
  await sibling.reload();
  await sibling.getByRole('heading', { name: users[3].name, exact: true }).waitFor();
  await sibling.evaluate(async () => (await import('/src/store/auth.ts')).useAuthStore.getState().logout());
  await pages[0].waitForURL('**/login');
  await pages[1].getByRole('heading', { name: users[1].name, exact: true }).waitFor();
  await me(tokens[0], 0);
  check('Shared-browser tabs synchronize account change and logout; separate device remains signed in');
  assert.deepEqual(errors, []);
  mkdirSync('outputs/session-check', { recursive: true });
  for (let i = 1; i < pages.length; i++) await pages[i].screenshot({ path: `outputs/session-check/device-${i}.png`, fullPage: true });

  const changed = await request('/auth/change-password', tokens[0], { method: 'POST', body: JSON.stringify({ currentPassword: password, newPassword: `${password}-new` }) });
  assert.equal(changed.status, 201);
  assert.equal((await request('/auth/me', tokens[0])).status, 401);
  assert.equal((await request('/auth/me', otherDevice.body.access_token)).status, 401);
  await me(changed.body.access_token, 0); await me(tokens[1], 1);
  check('Password change revokes old sessions for that account only');
  report.success = true;
} catch (error) {
  report.success = false; report.error = error.stack; process.exitCode = 1; console.error(error);
} finally {
  await browser?.close();
  await db.globalTask.deleteMany({ where: { id: { in: tasks.map(t => t.id) } } });
  await db.user.deleteMany({ where: { id: { in: users.map(u => u.id) } } });
  report.cleanup = { usersRemaining: await db.user.count({ where: { id: { in: users.map(u => u.id) } } }),
    tasksRemaining: await db.globalTask.count({ where: { id: { in: tasks.map(t => t.id) } } }) };
  await db.$disconnect();
  report.finishedAt = new Date().toISOString();
  mkdirSync('outputs/session-check', { recursive: true });
  writeFileSync('outputs/session-check/report.json', JSON.stringify(report, null, 2));
}
