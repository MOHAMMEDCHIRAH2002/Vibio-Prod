const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.TEMP, 'vibio-performance-tools/node_modules/playwright'));
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const stylesheets = [];
    page.on('request', request => { if (request.resourceType() === 'stylesheet') stylesheets.push(request.url()); });
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    await page.locator('nav button[lang="ar"]').click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    const result = await page.evaluate(async () => {
      const family = getComputedStyle(document.body).fontFamily;
      await document.fonts.ready;
      return { family, loadedFamilies: [...document.fonts].filter(font => font.status === 'loaded').map(font => font.family) };
    });
    result.googleStylesheets = stylesheets.filter(url => url.includes('fonts.googleapis.com'));
    assert.match(result.family, /Tajawal/);
    assert.ok(result.loadedFamilies.some(family => family.includes('Tajawal')));
    assert.equal(result.googleStylesheets.length, 0);
    fs.writeFileSync(path.join(__dirname, 'results', 'font-check.json'), JSON.stringify(result, null, 2));
    console.log('Arabic Tajawal loaded locally; zero runtime Google Fonts stylesheets.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
