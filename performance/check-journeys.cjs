const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { chromium } = require(path.join(process.env.TEMP, 'vibio-performance-tools/node_modules/playwright'));
const french = require('../web/lib/i18n/locales/fr.json');

async function main() {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const results = [], errors = [];
  const sessionId = 'performance-audit-' + randomUUID();
  let stage = 'initial load';
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.addInitScript(id => localStorage.setItem('sessionId', id), sessionId);
    page.on('pageerror', e => { const error = { stage, url: page.url(), message: e.message }; errors.push(error); console.log('PAGE ERROR', error); });
    async function check(name, run) {
      stage = name;
      try { await run(); results.push({ name, passed: true }); }
      catch (e) { results.push({ name, passed: false, error: e.message }); }
      console.log(results.at(-1));
    }
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Tout refuser', exact: true }).click();
    await check('Homepage catalog and category previews render', async () => {
      await page.getByText('Moroccan Mint Green Tea', { exact: true }).filter({ visible: true }).first().waitFor();
      await page.locator('main a[href^="/shop/"]:visible').first().waitFor();
    });
    await check('Below-fold reveal and scroll-progress animations remain active', async () => {
      const heading = page.getByRole('heading', { name: french.brandStory.title, exact: true });
      await heading.scrollIntoViewIfNeeded();
      const reveal = await heading.locator('..').elementHandle();
      await page.waitForFunction(element => getComputedStyle(element).opacity === '1', reveal);
      await page.waitForFunction(() => {
        const transform = getComputedStyle(document.querySelector('.scroll-progress')).transform;
        const scale = Number(transform.match(/matrix(?:3d)?\(([^,]+)/)?.[1]);
        return scale > 0 && scale < 1;
      });
    });
    await check('Lazy cart opens, closes with exit animation, and reopens', async () => {
      for (let i = 0; i < 2; i++) {
        await page.getByRole('button', { name: 'Ouvrir le panier', exact: true }).click();
        await page.locator('aside').waitFor();
        await page.locator('aside button').first().click();
        await page.locator('aside').waitFor({ state: 'hidden' });
      }
    });
    await check('Lazy search opens, queries products, and closes', async () => {
      await page.locator('nav button').filter({ hasText: 'Trouvez votre rituel' }).click();
      const input = page.locator('div.fixed input[placeholder]').first();
      const searchResponse = page.waitForResponse(response => response.url().includes('/api/products?search=Tea') && response.status() === 200);
      await input.fill('Tea');
      await searchResponse;
      await page.locator('a[href^="/products/"]:visible').last().waitFor();
      await page.keyboard.press('Escape');
      await input.waitFor({ state: 'hidden' });
    });
    await check('Arabic/French switching preserves direction and product content', async () => {
      await page.locator('nav button[lang="ar"]').click();
      await page.waitForFunction(() => document.documentElement.dir === 'rtl');
      await page.locator('main a[href^="/products/"]:visible').first().waitFor();
      await page.locator('nav button[lang="fr"]').click();
      await page.waitForFunction(() => document.documentElement.dir === 'ltr');
    });
    await check('Shop and product detail render after navigation', async () => {
      await page.locator('main a[href="/shop"]:visible').first().click();
      await page.waitForURL('**/shop', { waitUntil: 'domcontentloaded' });
      await page.locator('main a[href^="/products/"]:visible').first().locator('h3').click();
      await page.waitForURL('**/products/**', { waitUntil: 'domcontentloaded' });
      await page.locator('main h1').waitFor();
    });
    await check('Checkout and admin retain authentication redirects', async () => {
      for (const route of ['/checkout', '/admin']) {
        await page.goto('http://localhost:3000' + route, { waitUntil: 'domcontentloaded' });
        assert.equal(new URL(page.url()).pathname, '/login');
        assert.equal(new URL(page.url()).searchParams.get('callbackUrl'), route);
      }
    });
    await check('Registration remains stable when session loading finishes', async () => {
      const previousErrors = errors.length;
      await page.goto('http://localhost:3000/register', { waitUntil: 'domcontentloaded' });
      await page.locator('input[type="email"]').waitFor();
      assert.equal(errors.length, previousErrors, JSON.stringify(errors));
    });
    const dir = path.join(__dirname, 'results'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'journeys.json'), JSON.stringify({ results, errors, note: 'No orders, registrations, notifications, or authenticated-user mutations submitted.' }, null, 2));
    if (results.some(r => !r.passed) || errors.length) process.exitCode = 1;
    await page.request.delete('http://localhost:3001/api/cart', { headers: { 'x-session-id': sessionId } });
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
