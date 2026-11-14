const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.TEMP, 'vibio-performance-tools/node_modules/playwright'));
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [], states = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    const hero = page.locator('main section').first();
    const mobile = hero.locator('[class~="lg:hidden"]');
    const desktop = hero.locator('[class~="lg:grid"]');
    for (const width of [1440, 390, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      await (width >= 1024 ? desktop : mobile).waitFor();
      await (width >= 1024 ? mobile : desktop).waitFor({ state: 'detached' });
      const state = { width, mobileBranches: await mobile.count(), desktopBranches: await desktop.count() };
      assert.equal(state.mobileBranches, width < 1024 ? 1 : 0);
      assert.equal(state.desktopBranches, width >= 1024 ? 1 : 0);
      states.push(state);
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(__dirname, 'results', 'responsive-hero.json'), JSON.stringify({ states, errors }, null, 2));
    console.log('Desktop/mobile/desktop resize passed; only the active hero tree is mounted, with no hydration errors.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
