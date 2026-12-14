import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = process.env.PORTAL_URL || 'http://localhost:5174';
const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@azia.local', password: '', demo: true }) });
if (!login.ok) throw new Error(`Demo login: ${login.status}`);
const session = await login.json();
const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const context = await browser.newContext();
await context.addInitScript(token => localStorage.setItem('token', token), session.access_token);
const page = await context.newPage();
const results = [];
try {
  for (const path of ['/','/people','/audit','/community']) {
    const requests = [];
    const listener = request => { if (request.url().includes('/api/')) requests.push(new URL(request.url()).pathname + new URL(request.url()).search); };
    page.on('request', listener);
    const start = performance.now();
    await page.goto(base + path, { waitUntil: 'networkidle' });
    const readyMs = Math.round(performance.now() - start);
    const metrics = await page.evaluate(() => ({ transferBytes: performance.getEntriesByType('resource').reduce((sum, entry) => sum + entry.transferSize, 0), domNodes: document.getElementsByTagName('*').length, largestResources: performance.getEntriesByType('resource').sort((a,b) => b.transferSize - a.transferSize).slice(0,5).map(entry => ({ url: new URL(entry.name).pathname, bytes: entry.transferSize })) }));
    page.off('request', listener);
    results.push({ path, readyMs, ...metrics, apiRequests: requests.length, duplicates: requests.filter((url, index) => requests.indexOf(url) !== index), requests });
  }
} finally { await browser.close(); }
mkdirSync('work/performance', { recursive: true });
const output = `work/performance/${process.argv[2] || 'latest'}.json`;
writeFileSync(output, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.map(({ requests, ...result }) => result), null, 2));
