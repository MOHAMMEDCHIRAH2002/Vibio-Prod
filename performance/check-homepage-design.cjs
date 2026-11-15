// Run against the native storefront. Newsletter is intercepted: no email is sent.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.TEMP, 'vibio-performance-tools/node_modules/playwright'));
const fr = require('../web/lib/i18n/locales/fr.json');

async function main() {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const output = path.join(__dirname, '../design/homepage');
  fs.mkdirSync(output, { recursive: true });
  const errors = [], results = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(60000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded', timeout: 120000 });
    const refuse = page.getByRole('button', { name: 'Tout refuser', exact: true });
    await refuse.waitFor({ state: 'visible' });
    await refuse.click();
    await page.locator('.home-product-card').first().waitFor();
    assert.equal(await page.locator('h1').count(), 1);
    const selectors = ['.home-announcement', '.home-navbar', '.home-hero', '.home-services', '.home-univers', '.home-favorites', '.home-experience', '.home-boutique', '.home-newsletter', 'footer'];
    const tops = await page.evaluate(selectors => selectors.map(selector => document.querySelector(selector)?.getBoundingClientRect().top + scrollY), selectors);
    assert.ok(tops.every(Number.isFinite));
    assert.ok(tops.every((top, i) => i === 0 || top >= tops[i - 1]), 'Section order');
    assert.equal(await page.locator('.home-product-card').count(), 4);
    assert.ok(await page.locator('.home-universe-card').count() > 0);
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, `Overflow at ${width}px: ${overflow}`);
      const cta = page.locator(width < 1024 ? '.home-whatsapp-mobile' : '.home-whatsapp');
      assert.ok(await cta.isVisible(), `WhatsApp visible at ${width}px`);
      assert.match(await cta.getAttribute('href'), /^https:\/\/wa\.me\/\d+/);
      // Detect overlapping primary navbar controls, including at tablet widths.
      const header = await page.locator('nav').evaluate(nav => {
        const logo = nav.querySelector('a[href="/"]').getBoundingClientRect();
        const controls = [...nav.querySelectorAll('button, a')].filter(e => e.getBoundingClientRect().height && getComputedStyle(e).visibility !== 'hidden');
        return controls.filter(e => !e.closest('a[href="/"]')).map(e => {
          const r = e.getBoundingClientRect();
          return { text: e.getAttribute('aria-label') || e.textContent, overlap: r.left < logo.right - 2 && r.right > logo.left + 2 && r.top < logo.bottom - 2 && r.bottom > logo.top + 2 };
        }).filter(e => e.overlap);
      });
      assert.deepEqual(header, [], `Navbar controls overlap logo at ${width}px`);
      if (width < 768) {
        const separated = await page.evaluate(() => document.querySelector('.home-hero-copy').getBoundingClientRect().bottom <= document.querySelector('.home-hero-image').getBoundingClientRect().top + 1);
        assert.ok(separated, `Mobile hero copy and image overlap at ${width}px`);
      }
      results.push({ width, overflow, whatsapp: true });
      if ([1440, 768, 390].includes(width)) {
        for (let y = 0; y < await page.evaluate(() => document.documentElement.scrollHeight); y += 700) {
          await page.evaluate(y => scrollTo(0, y), y);
          await page.waitForTimeout(140);
        }
        await page.evaluate(() => scrollTo(0, 0));
        await page.waitForTimeout(700);
        await page.screenshot({ path: path.join(output, `${width}-top.png`) });
        await page.screenshot({ path: path.join(output, `${width}.png`), fullPage: true });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('nav button[lang="ar"]').click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    await page.waitForTimeout(500);
    assert.equal(await page.getByRole('heading', { name: 'عوالمنا', exact: true }).count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: path.join(output, 'rtl.png'), fullPage: true });
    await page.locator('nav button[lang="fr"]').click();
    await page.waitForFunction(() => document.documentElement.dir === 'ltr');
    // Exercise the existing single/multiple-variant quick-add behavior.
    const products = await (await fetch('http://localhost:3001/api/products/featured?limit=4')).json();
    const multiIndex = products.findIndex(product => product.variants.length > 1);
    if (multiIndex >= 0) {
      await page.locator('.home-product-card').nth(multiIndex).getByRole('button', { name: fr.shop.choose, exact: true }).click();
      await page.waitForURL('**/products/**');
      await page.locator('main h1').waitFor();
      await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
      await page.locator('.home-product-card').first().waitFor();
    }
    let newsletter;
    await page.route('**/api/submissions/newsletter', async route => {
      newsletter = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true}' });
    });
    await page.locator('#home-newsletter-email').fill('ui-check@example.com');
    await page.locator('.home-newsletter button[type="submit"]').click();
    await page.getByRole('heading', { name: fr.newsletter.successTitle, exact: true }).waitFor();
    assert.equal(newsletter.email, 'ui-check@example.com');
    assert.equal(newsletter.website, '');
    for (const src of ['/HeroStatic.png', '/ShopSectionIMage.png']) {
      assert.equal((await page.request.get('http://localhost:3000' + src)).status(), 200);
    }
    await page.goto('http://localhost:3000/shop', { waitUntil: 'domcontentloaded' });
    assert.equal(await page.locator('.premium-home').count(), 0, 'Theme confined to homepage');
    assert.equal(await page.locator('.home-product-card').count(), 0, 'Shop keeps default cards');
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, 'checks.json'), JSON.stringify({ results, sections: selectors, arabic: true, assets: true, newsletter: 'mocked request and success UI passed; no email sent', quickAddMultiVariant: multiIndex >= 0, outsideHomepage: true, errors }, null, 2));
    console.log('Homepage layout, assets, interactions, RTL and newsletter checks passed.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
