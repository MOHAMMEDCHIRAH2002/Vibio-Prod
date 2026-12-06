// Requires commerce-integration.cjs with VIBIO_QA_KEEP_ALIVE=1 and a local frontend
// using NEXTAUTH_SECRET=isolated-browser-qa-secret. Writes only the disposable QA schema.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(
  path.join(
    process.env.TEMP,
    'vibio-performance-tools/node_modules/playwright',
  ),
);
const { encode } = require('../web/node_modules/next-auth/jwt');
const qa = JSON.parse(
  fs.readFileSync(path.join(process.env.TEMP, 'vibio-commerce-qa.json')),
);
const base = process.env.VIBIO_QA_WEB_URL || 'http://localhost:3010';
for (const url of [base, qa.api])
  if (!['localhost', '127.0.0.1'].includes(new URL(url).hostname))
    throw Error('Local QA only');
const fr = require('../web/lib/i18n/locales/fr.json');
const ar = require('../web/lib/i18n/locales/ar.json');
const results = { checks: [], layouts: [], productionDataModified: false };
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const token = await encode({
      secret: 'isolated-browser-qa-secret',
      token: {
        id: qa.adminId,
        role: 'ADMIN',
        name: 'QA Admin',
        accessToken: qa.adminToken,
        accessTokenExpires: Date.now() + 3600000,
      },
      maxAge: 3600,
    });
    await context.addCookies([
      {
        name: 'next-auth.session-token',
        value: token,
        url: base,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ]);
    await context.addInitScript(() => {
      if (!localStorage.getItem('vibio-lang'))
        localStorage.setItem('vibio-lang', 'fr');
      if (!localStorage.getItem('vibio-admin-lang'))
        localStorage.setItem('vibio-admin-lang', 'fr');
      localStorage.setItem(
        'vibio-cookie-consent',
        JSON.stringify({
          version: 1,
          necessary: true,
          analytics: false,
          marketing: false,
          timestamp: new Date().toISOString(),
        }),
      );
    });
    await context.route('**/api/**', async (route) => {
      try {
        const url = new URL(route.request().url());
        if (url.port !== '3001') return route.continue();
        if (url.pathname.startsWith('/api/cart'))
          return route.fulfill({ json: { items: [], subtotal: 0 } });
        if (url.pathname.startsWith('/api/wishlist'))
          return route.fulfill({ json: [] });
        const content = url.pathname.includes('/content/homepage');
        const headers = {
          ...route.request().headers(),
          origin: 'http://localhost:3000',
        };
        if (!content) delete headers.authorization;
        const response = await route.fetch({
          url: content ? qa.api + url.pathname : url.toString(),
          headers,
          maxRetries: 2,
        });
        return route.fulfill({
          response,
          headers: {
            ...response.headers(),
            'access-control-allow-origin': base,
            'access-control-allow-credentials': 'true',
          },
        });
      } catch (error) {
        // Rapid viewport/route changes cancel pending requests; don't let a
        // cancelled proxy handler crash the Node test runner outside its checks.
        await route.abort().catch(() => {});
      }
    });
    const page = await context.newPage();
    const errors = [];
    let phase = 'admin-fr';
    page.on('pageerror', (error) =>
      errors.push({ phase, message: error.message }),
    );
    await page.goto(base + '/admin/content');
    await page
      .getByRole('button', { name: fr.homepageAdmin.save, exact: true })
      .waitFor();
    const sections = page.locator('form section');
    assert.equal(await sections.count(), 3);
    // Enable all existing QA sections, and set real translated headings through the UI.
    for (let i = 0; i < 3; i++)
      await sections.nth(i).locator('input[type=checkbox]').first().check();
    await sections
      .nth(0)
      .locator('fieldset')
      .first()
      .getByLabel(fr.homepageAdmin.title, { exact: true })
      .fill('QA announcement saved in admin');
    await sections
      .nth(1)
      .getByLabel(fr.homepageAdmin.title, { exact: true })
      .first()
      .fill(fr.catalogueDesign.selections);
    await sections
      .nth(1)
      .getByLabel(fr.homepageAdmin.title_ar, { exact: true })
      .first()
      .fill(ar.catalogueDesign.selections);
    await sections
      .nth(2)
      .getByLabel(fr.homepageAdmin.title, { exact: true })
      .first()
      .fill(fr.catalogueDesign.rituals);
    await sections
      .nth(2)
      .getByLabel(fr.homepageAdmin.title_ar, { exact: true })
      .first()
      .fill(ar.catalogueDesign.rituals);
    const saved = page.waitForResponse(
      (response) =>
        response.url().includes('/admin/content/homepage') &&
        response.request().method() === 'PUT',
    );
    await page
      .getByRole('button', { name: fr.homepageAdmin.save, exact: true })
      .click();
    assert.equal((await saved).status(), 200);
    await page.reload();
    await page
      .locator('input[value="QA announcement saved in admin"]')
      .waitFor();
    results.checks.push(
      'Admin form saves to the isolated database and survives reload',
    );
    const out = path.join(process.env.TEMP, 'vibio-homepage-check');
    fs.mkdirSync(out, { recursive: true });
    for (const lang of ['fr', 'ar']) {
      await page.evaluate(
        (value) => localStorage.setItem('vibio-lang', value),
        lang,
      );
      for (const width of [1440, 1024, 768, 390, 375]) {
        phase = `${lang}-${width}`;
        await page.setViewportSize({ width, height: 900 });
        await page.goto(base + '/');
        await page
          .getByRole('heading', {
            name:
              lang === 'fr'
                ? fr.catalogueDesign.selections
                : ar.catalogueDesign.selections,
            exact: true,
          })
          .waitFor();
        await page
          .getByRole('heading', {
            name:
              lang === 'fr'
                ? fr.catalogueDesign.rituals
                : ar.catalogueDesign.rituals,
            exact: true,
          })
          .waitFor();
        assert.ok(await page.locator('.home-announcement').isVisible());
        assert.equal(await page.locator('nav + aside').count(), 0);
        assert.equal(
          await page.locator('footer a[href*="instagram"] img').count(),
          1,
        );
        const layout = await page.evaluate(() => ({
          width: innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          dir: document.documentElement.dir,
        }));
        assert.ok(
          layout.scrollWidth <= layout.width + 1,
          JSON.stringify(layout),
        );
        assert.equal(layout.dir, lang === 'ar' ? 'rtl' : 'ltr');
        results.layouts.push({ lang, ...layout });
        if ([1440, 375].includes(width))
          await page.screenshot({
            path: path.join(out, `home-${lang}-${width}.png`),
            fullPage: true,
          });
      }
    }
    // Toggle banner and rituals off through the same admin UI.
    phase = 'admin-return-from-ar';
    await page.goto(base + '/admin/content');
    await page
      .getByRole('button', { name: fr.homepageAdmin.save, exact: true })
      .waitFor();
    await page
      .locator('form section')
      .nth(0)
      .locator('input[type=checkbox]')
      .first()
      .uncheck();
    await page
      .locator('form section')
      .nth(2)
      .locator('input[type=checkbox]')
      .first()
      .uncheck();
    const toggled = page.waitForResponse(
      (response) =>
        response.url().includes('/admin/content/homepage') &&
        response.request().method() === 'PUT',
    );
    await page
      .getByRole('button', { name: fr.homepageAdmin.save, exact: true })
      .click();
    assert.equal((await toggled).status(), 200);
    phase = 'ar-disabled-sections';
    await page.goto(base + '/');
    await page
      .getByRole('heading', {
        name: ar.catalogueDesign.selections,
        exact: true,
      })
      .waitFor();
    await page.locator('.home-announcement').waitFor({ state: 'detached' });
    await page.locator('#rituals-title').waitFor({ state: 'detached' });
    results.checks.push(
      'Announcement and ritual toggles hide the actual storefront sections; selections remain visible',
    );
    // An independent dev-mode trace identifies an existing HeroSection French ->
    // Arabic text mismatch on reload. Record it rather than hiding it or changing
    // unrelated Hero/i18n architecture in this content-management task.
    const knownWarning = (error) =>
      error.phase.includes('ar') &&
      /Minified React error #(425|422);/.test(error.message);
    results.existingHydrationWarnings = errors.filter(knownWarning);
    assert.deepEqual(
      errors.filter((error) => !knownWarning(error)),
      [],
    );
    results.checks.push(
      'French/Arabic layouts checked at 1440, 1024, 768, 390 and 375px without overflow; QR remains in footer. Existing Arabic Hero hydration warnings recorded separately.',
    );
    fs.writeFileSync(
      path.join(__dirname, 'results/homepage-content-browser.json'),
      JSON.stringify(results, null, 2),
    );
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
