const puppeteer = require('puppeteer-core');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    defaultViewport: null
  });
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Mobile Safari/537.36');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });

  await page.goto('http://localhost:8080/mobile.html?cleared=v25', { waitUntil: 'networkidle2', timeout: 30000 });

  // wait for login screen
  await page.waitForSelector('#mLoginScreen', { timeout: 10000 });

  await page.type('#mLoginName', 'Багдулат', { delay: 10 });
  await page.type('#mLoginPassword', '123', { delay: 10 });
  await page.click('#mLoginBtn');

  // wait for app to appear
  await page.waitForFunction(() => {
    const app = document.getElementById('mobileApp');
    return app && !app.classList.contains('hidden');
  }, { timeout: 15000 });

  await page.evaluate(() => new Promise(r => setTimeout(r, 1500)));
  await page.screenshot({ path: 'mobile-home.png', fullPage: true });

  // switch to docs
  const docsBtn = await page.$('.m-nav-item[data-page="docs"]');
  if (docsBtn) await docsBtn.click();
  await page.evaluate(() => new Promise(r => setTimeout(r, 800)));
  await page.screenshot({ path: 'mobile-docs.png', fullPage: true });

  // switch to create
  const createBtn = await page.$('.m-nav-item[data-page="create"]');
  if (createBtn) await createBtn.click();
  await page.evaluate(() => new Promise(r => setTimeout(r, 800)));
  await page.screenshot({ path: 'mobile-create.png', fullPage: true });

  console.log('Mobile screenshots saved: mobile-home.png, mobile-docs.png, mobile-create.png');

  const errors = await page.evaluate(() => {
    return (window.__renderErrors || []).slice(0, 5);
  });
  console.log('Render errors:', errors.length ? errors : 'none');

  await browser.close();
})();
