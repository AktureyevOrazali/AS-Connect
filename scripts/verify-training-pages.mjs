import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { canAccessPath, canSeeVacationBalances, portalSections } from '../frontend/src/router/sections.ts';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const base = 'http://127.0.0.1:5184';
const database = new URL(process.env.DATABASE_URL ?? 'about:blank');
assert.equal(process.env.AZIA_TRAINING_STAND, 'true');
assert.equal(database.host + database.pathname, '127.0.0.1:55439/azia_training');
const { PrismaClient } = require('@prisma/client');
const { chromium } = require('playwright');
const bcrypt = require('bcrypt');
const db = new PrismaClient();
const email = 'training-ui-review@test.invalid';
const password = randomBytes(18).toString('base64url');
const report = process.argv.includes('--after') ? 'after' : 'before';
const captureScreens = process.argv.includes('--screenshots');
const target = process.argv.find(argument => argument.startsWith('--route='))?.slice('--route='.length);
const output = new URL('../work/training/page-audit/', import.meta.url);
const fixture = async file => JSON.parse(await readFile(new URL('../work/training/' + file, import.meta.url), 'utf8'));
async function api(path, data, token) {
  const response = await fetch(base + '/api' + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(data),
  });
  assert.ok(response.ok, path + ': ' + response.status);
  return response.json();
}

const routes = [...new Set([
  ...portalSections.flatMap(({ pages }) => pages.map(({ path }) => path)),
  '/change-password', '/documents/new', '/my-calendar?view=agenda',
  '/trip-calendar', '/vacations', '/vacations?view=balances',
  '/service-docs?scope=queue', '/service-docs?scope=drafts',
  '/letters', '/advances', '/leaves', '/trips', '/hr',
  '/timesheet?view=detail', '/timesheet?view=breaks', '/timesheet?view=live',
])];
const samples = new Set(['/', '/tasks', '/service-docs', '/my-calendar', '/people', '/community', '/timesheet', '/reports', '/finance', '/login']);
const findings = [];
const captures = new Set();
let browser, reviewer;
try {
  await mkdir(output, { recursive: true });
  assert.equal(await db.organization.count({ where: { id: { not: process.env.TEST_WORKFLOW_ORGANIZATION_ID } } }), 0);
  const { password: employeePassword } = await fixture('access.json');
  const verified = await fixture('last-verification.json');
  const employee = await api('/auth/login', { email: 'training-employee', password: employeePassword });
  const roles = await Promise.all(['MANAGER', 'HR', 'ACCOUNTING', 'BRANCH_DIRECTOR'].map(role => api('/auth/test-workflow-role', { role }, employee.access_token)));
  const passwordHash = await bcrypt.hash(password, 12);
  reviewer = await db.user.upsert({
    where: { email },
    create: { email, name: 'Учебная проверка администрирования', password: passwordHash, role: 'DIRECTOR' },
    update: { password: passwordHash, isActive: true, credentialVersion: { increment: 1 } },
    select: { id: true },
  });
  const director = await api('/auth/login', { email, password });
  const { verificationToken } = await api('/documents/' + verified.order + '/signing', undefined, employee.access_token);
  assert.ok(verificationToken);
  const tasks = [];
  for (const session of [employee, ...roles, director, null]) {
    const role = session?.user.role ?? 'PUBLIC';
    const allowed = session ? routes.filter(path => canAccessPath(path.split('?')[0], session.user.permissions) && (!path.includes('balances') || canSeeVacationBalances(role)))
      : ['/login', '/register', '/verify-document/' + verified.order + '#' + verificationToken, '/verify-document/' + verified.order];
    if (role === 'NONE') allowed.push('/service-docs?document=' + verified.statement, '/my-advance-reports?document=' + verified.advance);
    if (role === 'HR') allowed.push('/service-docs?document=' + verified.order);
    if (role === 'ACCOUNTING') allowed.push('/advance-ledger?document=' + verified.advance);
    for (const [index, [width, theme]] of [[1440, 'light'], [390, 'dark'], [390, 'light'], [1440, 'dark']].entries()) {
      const paths = index < 2 || ['DIRECTOR', 'PUBLIC'].includes(role) ? allowed : allowed.filter(path => samples.has(path));
      const selected = target ? paths.filter(path => path === target) : paths;
      if (selected.length) tasks.push({ session, role, paths: selected, width, theme });
    }
  }
  assert.ok(tasks.length, 'No matching training routes');
  browser = await chromium.launch({ channel: 'msedge' });
  const results = [];
  async function scan({ session, role, width, theme, paths }) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, isMobile: width === 390, hasTouch: width === 390, colorScheme: theme, reducedMotion: theme === 'dark' ? 'reduce' : 'no-preference' });
    await context.addInitScript(({ token, theme }) => {
      if (token) localStorage.setItem('token', token);
      localStorage.setItem('azia-theme', theme);
    }, { token: session?.access_token, theme });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    let errors = [];
    page.on('pageerror', error => errors.push('JS: ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('same key')) errors.push(message.text());
    });
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.origin === base && url.pathname.startsWith('/api/') && response.status() >= 400) errors.push(String(response.status()) + ' ' + url.pathname);
    });
    for (const path of paths) {
      errors = [];
      const safePath = path.split('#')[0];
      const row = { role, width, theme, path: safePath, verified: path.includes('#') || undefined };
      try {
        await page.goto(base + path, { waitUntil: 'domcontentloaded' });
        if (session) await page.locator('.section-page-content').waitFor();
        await page.waitForLoadState('networkidle', { timeout: 2100 }).catch(() => {});
        Object.assign(row, await page.evaluate(() => {
          const scope = document.querySelector('.section-page-content') || document.querySelector('main') || document.body;
          const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
          const controls = [...(dialog || scope).querySelectorAll('button,a.btn,input,select,textarea,summary')].filter(el => {
            const box = el.getBoundingClientRect();
            if (!box.width || !box.height || box.top >= innerHeight || box.bottom <= 0 || getComputedStyle(el).visibility !== 'visible') return false;
            if (el.closest('table,.my-calendar-grid,.trip-calendar-scroll')) return false;
            for (let parent = el.parentElement; parent && parent !== scope; parent = parent.parentElement) {
              if (parent.scrollWidth > parent.clientWidth + 2 && ['scroll', 'auto'].includes(getComputedStyle(parent).overflowX)) return false;
            }
            return box.left < -2 || box.right > innerWidth + 2;
          }).map(el => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 70));
          return {
            heading: (dialog || scope).querySelector('h1,h2')?.textContent?.trim() || '',
            overflow: document.documentElement.scrollWidth - innerWidth,
            areaOverflow: scope.scrollWidth - Math.ceil(scope.getBoundingClientRect().width),
            denied: !!scope.querySelector('h1')?.textContent.includes('Раздел недоступен'),
            appliedTheme: document.documentElement.dataset.theme,
            controls,
          };
        }));
        const label = [report, width, theme, safePath === '/' ? 'home' : safePath.replace(/[^a-z0-9]+/gi, '-').slice(0, 80)].join('-');
        if (captureScreens && !captures.has(label) && (samples.has(safePath) || row.overflow > 2 || row.controls.length)) {
          captures.add(label);
          await page.screenshot({ path: fileURLToPath(new URL(label + '.jpg', output)), type: 'jpeg', quality: 72, timeout: 3600 }).catch(() => {});
        }
      } catch (error) {
        errors.push(error.message);
      }
      row.errors = [...new Set(errors)];
      if (row.overflow > 2 || row.areaOverflow > 4 || row.controls?.length || row.denied || row.errors.length || row.appliedTheme !== theme) findings.push(row);
      results.push(row);
    }
    await context.close();
    console.log(role, width, theme, 'checked:', paths.length);
  }
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (tasks.length) await scan(tasks.shift());
  }));
  const suffix = target ? '-' + target.replace(/[^a-z0-9]+/gi, '-').replace(/^-/, '') : '';
  await writeFile(new URL(report + suffix + '.json', output), JSON.stringify(results, null, 2));
  console.log(JSON.stringify({ combinations: results.length, routes: new Set(results.map(row => row.path)).size, findings }, null, 2));
  if (report === 'after') assert.equal(findings.length, 0, 'Page audit findings');
} finally {
  try {
    await browser?.close();
  } finally {
    try {
      if (reviewer) await db.user.update({ where: { id: reviewer.id }, data: { isActive: false, credentialVersion: { increment: 1 } } });
    } finally {
      await db.$disconnect();
    }
  }
}
