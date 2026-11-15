// Uses the existing isolated browser tooling; no application dependencies added.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(path.join(process.env.TEMP, 'vibio-performance-tools/node_modules/playwright'));
const out = path.join(process.env.TEMP, 'vibio-polish');
const results = { checks: [], pages: [], errors: [], failedImages: [] };
function check(name, condition, details) {
  results.checks.push({ name, pass: !!condition, details });
  if (!condition) console.error('FAIL', name, JSON.stringify(details));
}
async function geometry(page) {
  return page.evaluate(() => ({
    horizontal: document.documentElement.scrollWidth - innerWidth,
    scrollbar: getComputedStyle(document.documentElement, '::-webkit-scrollbar').width,
    nested: [...document.querySelectorAll('body *')].filter(e => {
      const s = getComputedStyle(e), r = e.getBoundingClientRect();
      return r.width && r.height && ['auto', 'scroll'].includes(s.overflowY) && e.scrollHeight > e.clientHeight + 2;
    }).map(e => ({ tag: e.tagName, cls: e.className, height: e.clientHeight, content: e.scrollHeight })),
  }));
}
async function settle(page) {
  await page.locator('.premium-storefront main').waitFor();
  await page.waitForTimeout(1200);
}
async function screenshot(page, name, fullPage = false) {
  if (fullPage) {
    // Reveal existing viewport animations and lazy images before capturing.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 600) {
      await page.evaluate(y => scrollTo(0, y), y);
      await page.waitForTimeout(90);
    }
    await page.waitForTimeout(1600);
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(600);
  }
  await page.screenshot({ path: path.join(out, name), fullPage });
}
async function run() {
  fs.mkdirSync(out, { recursive: true });
  const api = await fetch('http://127.0.0.1:3001/api/categories', { signal: AbortSignal.timeout(10000) });
  assert.equal(api.status, 200, 'Local API must be available for real-data browser QA');
  const realCategories = await api.json();
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  const galleryOnly = process.argv.includes('--gallery-only');
  try {
    if (galleryOnly) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      page.on('pageerror', e => results.errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400 && r.request().resourceType() === 'image') results.failedImages.push({ url: r.url(), status: r.status() }); });
      for (const width of [1440, 375]) {
        await page.setViewportSize({ width, height: width === 375 ? 844 : 1000 });
        await page.goto('http://localhost:3000/store', { waitUntil: 'networkidle' });
        const reject = page.getByRole('button', { name: 'Tout refuser', exact: true });
        if (await reject.isVisible()) await reject.click();
        const images = page.locator('img[alt^="Vibio store"]');
        assert.equal(await images.count(), 3);
        for (let i = 0; i < 3; i++) {
          const img = images.nth(i);
          await img.scrollIntoViewIfNeeded();
          await img.evaluate(e => e.decode());
          check(`boutique ${width}: image ${i + 1} loaded`, await img.evaluate(e => e.complete && e.naturalWidth > 0));
        }
        check(`boutique ${width}: no horizontal overflow`, (await geometry(page)).horizontal <= 1);
        await screenshot(page, `after-boutique-${width}.png`, true);
      }
      check('boutique: no image HTTP failures', results.failedImages.length === 0, results.failedImages);
      assert.equal(results.errors.length, 0);
      assert.equal(results.checks.filter(c => !c.pass).length, 0);
      results.completed = true;
      console.log('Gallery verification passed:', results.checks.length, 'checks');
      return;
    }
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on('pageerror', e => results.errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && r.request().resourceType() === 'image') results.failedImages.push({ url: r.url(), status: r.status() }); });
    let category;
    for (const width of [1440, 1024, 768, 390, 375]) {
      await page.setViewportSize({ width, height: width < 768 ? 844 : 1000 });
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 90000 });
      await settle(page);
      const reject = page.getByRole('button', { name: 'Tout refuser', exact: true });
      if (await reject.isVisible()) await reject.click();
      category ||= await page.locator('.home-universe-card').first().getAttribute('href');
      const menu = page.locator('button[aria-controls="storefront-desktop-menu storefront-mobile-menu"]');
      const closed = await geometry(page);
      check(`home ${width}: no horizontal overflow or nested page scroller`, closed.horizontal <= 1 && closed.nested.length === 0, closed);
      const bounds = await menu.boundingBox();
      check(`home ${width}: menu touch target`, bounds.width >= 44 && bounds.height >= 44, bounds);
      const header = await page.locator('.home-navbar').evaluate(nav => {
        const visible = e => { const r = e.getBoundingClientRect(); return r.width && r.height; };
        return [...nav.querySelectorAll('button, a')].filter(visible).map(e => ({ text: e.getAttribute('aria-label') || e.textContent.trim(), x: e.getBoundingClientRect().x, right: e.getBoundingClientRect().right, height: e.getBoundingClientRect().height }));
      });
      check(`home ${width}: header controls inside viewport`, header.every(e => e.x >= -1 && e.right <= width + 1), header);
      check(`home ${width}: visible header icon targets`, await page.locator('.home-navbar .nav-icon-btn').evaluateAll(elements => elements.every(e => {
        const r = e.getBoundingClientRect();
        return !r.width || (r.width >= 44 && r.height >= 44);
      })));
      if (width >= 1024) check(`home ${width}: search stays one line`, (await page.locator('.storefront-search-trigger').boundingBox()).height === 46);
      await screenshot(page, `after-home-${width}.png`, width === 1440 || width === 375);
      await menu.click();
      const panel = page.locator(width >= 1024 ? '#storefront-desktop-menu' : '#storefront-mobile-menu');
      await panel.waitFor({ state: 'visible' });
      await page.waitForTimeout(350);
      const panelBounds = await panel.boundingBox();
      check(`menu ${width}: panel within viewport`, panelBounds.y >= 0 && panelBounds.y + panelBounds.height <= page.viewportSize().height + 1, panelBounds);
      check(`menu ${width}: expanded state`, await menu.getAttribute('aria-expanded') === 'true');
      if (width < 1024) check(`menu ${width}: wishlist accessible`, await panel.locator('.storefront-menu-actions a[href="/wishlist"]').isVisible());
      await screenshot(page, `after-menu-${width}.png`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(350);
      check(`menu ${width}: Escape closes and restores focus`, await menu.getAttribute('aria-expanded') === 'false' && await menu.evaluate(e => e === document.activeElement));
      await menu.click();
      await page.waitForTimeout(350);
      await page.mouse.click(width - 15, page.viewportSize().height - 10);
      check(`menu ${width}: outside click closes`, await menu.getAttribute('aria-expanded') === 'false');
      await page.waitForTimeout(350);
      await menu.click();
      await page.waitForTimeout(350);
      await panel.locator('a[href="/shop"]').first().click();
      await page.waitForURL('**/shop');
      await settle(page);
      check(`menu ${width}: navigation closes`, await menu.getAttribute('aria-expanded') === 'false');
      await page.locator('main a[href^="/products/"]').first().waitFor({ timeout: 30000 });
      check(`shop ${width}: no horizontal overflow`, (await geometry(page)).horizontal <= 1);
      if (width < 1024) {
        const quick = page.locator('.storefront-product-quickadd').first();
        check(`shop ${width}: touch quick-add visible`, await quick.evaluate(e => getComputedStyle(e).opacity === '1'));
      }
      if (width === 375 || width === 1440) await screenshot(page, `after-shop-${width}.png`, true);
      results.pages.push({ route: '/shop', width, geometry: await geometry(page) });
      console.log('Completed viewport', width);
    }
    const product = await page.locator('main a[href^="/products/"]').first().getAttribute('href');
    const routes = [...new Set(['/about', '/contact', '/store', '/blog', '/privacy', '/terms', '/returns', '/wishlist', '/cart', '/shop?search=Tea', product, category].filter(Boolean))];
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: width === 375 ? 844 : 1000 });
      for (const route of routes) {
        const response = await page.goto('http://localhost:3000' + route, { waitUntil: 'networkidle', timeout: 90000 });
        if (new URL(page.url()).pathname === '/login') {
          results.pages.push({ route, width, destination: '/login', note: 'Authentication required; no credentials used' });
          console.log('Authentication required', route, width);
          continue;
        }
        await settle(page);
        const g = await geometry(page);
        check(`${route} ${width}: HTTP, shared shell, overflow`, response.status() === 200 && await page.locator('.storefront-footer').count() === 1 && g.horizontal <= 1, { status: response.status(), ...g });
        results.pages.push({ route, width, geometry: g });
        if (route === product) await screenshot(page, `after-product-${width}.png`, true);
        console.log('Completed route', route, width);
      }
    }
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    await settle(page);
    const mobileMenu = page.locator('button[aria-controls="storefront-desktop-menu storefront-mobile-menu"]');
    await mobileMenu.click();
    await page.locator('#storefront-mobile-menu button[lang="ar"]').click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
    await page.waitForTimeout(500);
    check('mobile menu: Arabic layout fits', (await geometry(page)).horizontal <= 1);
    await screenshot(page, 'after-menu-ar-375.png');
    await page.locator('#storefront-mobile-menu button[lang="fr"]').click();
    await page.waitForFunction(() => document.documentElement.dir === 'ltr');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    await page.locator('.home-navbar button[aria-label]').filter({ has: page.locator('svg.lucide-search') }).last().click();
    const input = page.locator('input[type="text"]:visible');
    await input.first().waitFor();
    await input.first().fill('Tea');
    await page.waitForTimeout(1000);
    check('mobile search: no horizontal overflow', (await geometry(page)).horizontal <= 1);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    check('mobile search: Escape restores body scrolling', await page.evaluate(() => getComputedStyle(document.body).overflow !== 'hidden'));
    await page.locator('.home-navbar button:has(svg.lucide-shopping-bag)').click();
    await page.locator('aside button:has(svg.lucide-x)').waitFor();
    check('mobile cart drawer: opens without horizontal overflow', (await geometry(page)).horizontal <= 1);
    await page.locator('aside button:has(svg.lucide-x)').click();
    await page.waitForTimeout(350);
    check('mobile cart drawer: existing close control works', await page.locator('aside').count() === 0);
    // Exercise newsletter feedback with an intercepted response; no real submission.
    let newsletterSent = false;
    await page.route('**/api/submissions/newsletter', async route => {
      newsletterSent = route.request().method() === 'POST';
      await route.fulfill({ json: { ok: true, id: null } });
    });
    await page.locator('#home-newsletter-email').fill('ui-check@example.test');
    await page.locator('.home-newsletter-form button[type="submit"]').click();
    await page.locator('.home-newsletter-success').waitFor();
    check('newsletter: existing submit and success UI (mocked, no write)', newsletterSent);
    for (const route of ['/account', '/checkout']) {
      await page.goto('http://localhost:3000' + route, { waitUntil: 'networkidle' });
      results.pages.push({ route, destination: new URL(page.url()).pathname });
    }
    // Current local categories are flat. Exercise existing submenu behavior with
    // a browser-only tree made from two real categories; never write to the API.
    if (Array.isArray(realCategories) && realCategories.length >= 2) {
      const fixture = [{ ...realCategories[0], children: [{ ...realCategories[1], children: [] }] }];
      await page.route('**/api/categories', route => route.fulfill({ json: fixture }));
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
      await settle(page);
      await mobileMenu.click();
      const toggle = page.locator('#storefront-mobile-menu button[aria-controls^="storefront-category-"]').first();
      await toggle.click();
      const child = page.locator('[id^="storefront-category-"] a').first();
      check('mobile submenu: expands (browser-only existing-category fixture)', await toggle.getAttribute('aria-expanded') === 'true' && await child.isVisible());
      await toggle.click();
      check('mobile submenu: collapses', await toggle.getAttribute('aria-expanded') === 'false' && await child.count() === 0);
      await toggle.click();
      await child.click();
      await page.waitForURL('**/shop/**');
      check('mobile submenu: child navigation closes menu', await mobileMenu.getAttribute('aria-expanded') === 'false');
    }
    await context.close();
    const reduced = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 375, height: 844 } });
    const rp = await reduced.newPage();
    await rp.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    await settle(rp);
    check('reduced motion: transitions and native scrolling', await rp.locator('.home-button').first().evaluate(e => parseFloat(getComputedStyle(e).transitionDuration) <= 0.00001) && await rp.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior === 'auto'));
    await rp.evaluate(() => scrollTo(0, 800));
    check('native document scrolling remains available', await rp.evaluate(() => scrollY > 0));
    await reduced.close();
    results.completed = true;
  } catch (error) {
    results.runError = error.message;
    throw error;
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(out, galleryOnly ? 'after-gallery.json' : 'after-ui.json'), JSON.stringify(results, null, 2));
  }
  const failures = results.checks.filter(c => !c.pass);
  console.log(JSON.stringify({ checks: results.checks.length, failures, pageErrors: results.errors, failedImageCount: results.failedImages.length, output: out }, null, 2));
  assert.equal(failures.length, 0, 'UI checks failed');
  assert.equal(results.errors.length, 0, 'Uncaught browser errors');
}
run().catch(e => { console.error(e); process.exitCode = 1; });
