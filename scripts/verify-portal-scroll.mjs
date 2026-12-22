import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = 'http://localhost:5174';
const login = await fetch(`${base}/api/auth/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'director@azia.local', password: '', demo: true }),
});
assert.equal(login.status, 201);
const session = await login.json();
const routes = [...readFileSync(new URL('../frontend/src/router/pages.ts', import.meta.url), 'utf8').matchAll(/^  '(\/[^']*)':/gm)].map(match => match[1]);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
mkdirSync('work/portal-scroll', { recursive: true });
try {
  const context = await browser.newContext();
  await context.addInitScript(token => {
    localStorage.setItem('token', token);
    localStorage.setItem('as-connect-nav-collapsed', 'false');
  }, session.access_token);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const viewport of [{ width: 1920, height: 944 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
      await page.locator('.section-page-content').waitFor();
      const result = await page.evaluate(async () => {
        const topbar = document.querySelector('.portal-topbar');
        const section = document.querySelector('.section-page-content');
        const nav = document.querySelector('.section-navigation');
        const before = topbar.getBoundingClientRect().top;
        window.scrollTo({ top: 1000, left: 1000, behavior: 'instant' });
        await new Promise(requestAnimationFrame);
        const rootMoved = window.scrollY !== 0 || window.scrollX !== 0;
        const sentinel = document.createElement('div');
        sentinel.style.cssText = 'height:2000px;flex-shrink:0';
        section.append(sentinel);
        section.scrollTo({ top: 1000, behavior: 'instant' });
        const innerMoved = section.scrollTop > 0;
        sentinel.remove();
        section.scrollTo({ top: 0, behavior: 'instant' });
        return {
          rootMoved, innerMoved, headerFixed: topbar.getBoundingClientRect().top === before && before === 0,
          sectionReachesBottom: Math.abs(section.getBoundingClientRect().bottom - innerHeight) <= 1 && section.clientHeight > 0,
          navVisible: !nav || nav.getBoundingClientRect().top >= 0,
          rootRail: [...document.querySelectorAll('.overlay-scrollbar:not([hidden])')].some(rail => rail.getAttribute('aria-controls') === document.documentElement.id),
        };
      });
      assert.deepEqual(result, { rootMoved: false, innerMoved: true, headerFixed: true, sectionReachesBottom: true, navVisible: true, rootRail: false }, `${viewport.width}px ${route}`);
      const dock = page.locator('.bencho-dock');
      assert.equal(await dock.count(), route === '/community' ? 1 : 0, `Quick access on ${route}`);
      if (route === '/' && viewport.width >= 1100) {
        const charts = page.locator('.personal-workspace > .bencho-workload');
        await charts.waitFor();
        assert(await charts.evaluate(el => el === el.parentElement.lastElementChild && getComputedStyle(el).position !== 'fixed'));
      }
      if (route === '/community') {
        assert.equal(await page.locator('.cm-sidebar-footer .bencho-dock').count(), 1);
        if (viewport.width < 761) await page.locator('.cm-channel').first().click();
        const chat = page.locator('.cm-message-scroll');
        await chat.waitFor({ state: 'visible' });
        const chatScrolls = await chat.evaluate(element => {
          const spacer = document.createElement('div');
          spacer.style.height = '3000px';
          element.append(spacer);
          element.scrollTo({ top: 1000, behavior: 'instant' });
          const moved = element.scrollTop > 0;
          spacer.remove();
          return moved;
        });
        assert(chatScrolls, 'Chat history must remain scrollable');
        await page.mouse.move(viewport.width - 40, 120);
        await page.mouse.wheel(0, 1200);
        assert.equal(await page.evaluate(() => window.scrollY), 0);
        await page.screenshot({ path: `work/portal-scroll/community-${viewport.width}.png` });
      }
    }
    console.log(`PASS: ${routes.length} routes at ${viewport.width}×${viewport.height}; fixed shell, inner scroll, chat history.`);
  }
  // A route change resets the actual page region rather than the locked window.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/about`, { waitUntil: 'networkidle' });
  await page.locator('.section-page-content').evaluate(el => el.scrollTo({ top: 500, behavior: 'instant' }));
  await page.getByTitle('AS-Connect — Главная', { exact: true }).click();
  await page.waitForURL(`${base}/`);
  await page.waitForFunction(() => document.querySelector('.section-page-content')?.scrollTop === 0);
  // Authentication remains a regular document, including on short screens.
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 420 } });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(`${base}/login`, { waitUntil: 'networkidle' });
  assert.equal(await guestPage.locator('.portal-app').count(), 0);
  assert.notEqual(await guestPage.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'clip');
  await guestContext.close();
  assert.deepEqual(errors, []);
  console.log('PASS: route scroll reset, login overflow unaffected, no browser errors. No business data changed.');
} finally {
  await browser.close();
}
