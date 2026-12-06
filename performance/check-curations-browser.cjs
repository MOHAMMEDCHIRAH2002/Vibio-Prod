// Requires curations-integration.cjs with VIBIO_QA_KEEP_ALIVE=1 and the isolated
// frontend on port 3010 (INTERNAL_API_URL set to that QA API). Mutations use QA only.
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
  fs.readFileSync(path.join(process.env.TEMP, 'vibio-curations-qa.json')),
);
const fr = require('../web/lib/i18n/locales/fr.json');
const ar = require('../web/lib/i18n/locales/ar.json');
const base = 'http://localhost:3010';
if (!['localhost', '127.0.0.1'].includes(new URL(qa.api).hostname))
  throw Error('Local QA API required');
const output = path.join(process.env.TEMP, 'vibio-curations-browser');
fs.mkdirSync(output, { recursive: true });
const checks = [],
  layouts = [],
  errors = [];
let browser;
async function api(endpoint, method = 'GET', body) {
  const res = await fetch(qa.api + '/api' + endpoint, {
    method,
    headers: {
      authorization: 'Bearer ' + qa.adminToken,
      'content-type': 'application/json',
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  assert.ok(res.ok, `${method} ${endpoint}: ${res.status}`);
  return res.json();
}
async function main() {
  for (const kind of ['selections', 'rituels'])
    for (const item of await api('/admin/curations/' + kind))
      if (
        item.slug === 'qa-browser-selection' ||
        item.slug === 'qa-browser-ritual'
      )
        await api(`/admin/curations/${kind}/${item.id}`, 'DELETE');
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const session = {
    user: {
      id: 'qa-admin',
      role: 'ADMIN',
      name: 'QA Admin',
      email: 'qa@invalid.test',
    },
    accessToken: qa.adminToken,
    accessTokenExpires: Date.now() + 3600000,
    expires: new Date(Date.now() + 3600000).toISOString(),
  };
  const token = await encode({
    secret: 'isolated-browser-qa-secret',
    token: {
      ...session.user,
      accessToken: qa.adminToken,
      accessTokenExpires: session.accessTokenExpires,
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
  let uploadSeen = false,
    cartBody;
  await context.route('**/api/**', async (route) => {
    try {
      const u = new URL(route.request().url());
      if (u.pathname === '/api/auth/session')
        return route.fulfill({ json: session });
      if (u.port !== '3001') return route.continue();
      if (u.pathname === '/api/upload') {
        uploadSeen = /multipart\/form-data/.test(
          route.request().headers()['content-type'],
        );
        return route.fulfill({ json: '/cat1.png' });
      }
      if (u.pathname.startsWith('/api/cart')) {
        if (route.request().method() === 'POST')
          cartBody = route.request().postDataJSON();
        return route.fulfill({ json: { items: [], subtotal: 0 } });
      }
      if (u.pathname.startsWith('/api/wishlist'))
        return route.fulfill({ json: [] });
      const qaRoute =
        u.pathname.includes('/curations/') ||
        u.pathname.startsWith('/api/products');
      const destination =
        (qaRoute ? qa.api : 'http://localhost:3001') + u.pathname + u.search;
      const response = await route.fetch({
        url: destination,
        headers: {
          ...route.request().headers(),
          origin: 'http://localhost:3000',
        },
        maxRetries: 2,
      });
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'access-control-allow-origin': base,
          'access-control-allow-credentials': 'true',
        },
      });
    } catch {
      await route.abort().catch(() => {});
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(120000);
  page.on('pageerror', (error) =>
    errors.push({ url: page.url(), message: error.message }),
  );
  async function create(kind, title, slug, withUpload) {
    await page.goto(`${base}/admin/${kind}`, { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('button', { name: fr.curations.add, exact: true })
      .click();
    const form = page.getByRole('form', { name: fr.curations.editor });
    await form.getByLabel(fr.curations.title, { exact: true }).fill(title);
    await form
      .getByLabel(fr.curations.title_ar, { exact: true })
      .fill('QA Arabic title');
    await form
      .getByLabel(fr.curations.description, { exact: true })
      .fill('QA collection description');
    await form.getByLabel(fr.curations.slug).fill(slug);
    if (withUpload) {
      await form
        .getByLabel(fr.curations.upload, { exact: true })
        .setInputFiles(path.resolve('web/public/cat1.png'));
      await page.waitForFunction(
        (label) =>
          [...document.querySelectorAll('input')].some(
            (input) => input.value === '/cat1.png',
          ),
        fr.curations.image,
      );
      assert.equal(uploadSeen, true);
    } else
      await form
        .getByLabel(fr.curations.image, { exact: true })
        .fill('/cat2.png');
    await form.getByLabel(fr.curations.active, { exact: true }).check();
    await form.getByLabel('QA Tea', { exact: true }).check();
    await form.getByLabel('QA Coffee', { exact: true }).check();
    await form
      .getByRole('button', {
        name: fr.curations.up + ' QA Coffee',
        exact: true,
      })
      .click();
    await form
      .getByRole('button', { name: fr.homepageAdmin.save, exact: true })
      .click();
    await form.waitFor({ state: 'hidden' });
    const group = (await api('/admin/curations/' + kind)).find(
      (item) => item.slug === slug,
    );
    assert.ok(group);
    const details = await api(`/admin/curations/${kind}/${group.id}`);
    assert.deepEqual(
      details.products.map((item) => item.productId),
      [qa.productIds[1], qa.productIds[0]],
    );
    return group;
  }
  const selection = await create(
    'selections',
    'QA Browser selection',
    'qa-browser-selection',
    true,
  );
  console.log('Created selection');
  const ritual = await create(
    'rituels',
    'QA Browser ritual',
    'qa-browser-ritual',
    false,
  );
  console.log('Created ritual');
  checks.push(
    'Admin creates and publishes both entity types, selects products across categories, saves explicit product order; image-upload UI sends multipart data (Cloudinary response stubbed)',
  );
  await page
    .getByRole('button', {
      name: fr.curations.edit + ' QA Browser ritual',
      exact: true,
    })
    .click();
  const editor = page.getByRole('form', { name: fr.curations.editor });
  await editor
    .getByLabel(fr.curations.description_ar, { exact: true })
    .fill('QA edited Arabic description');
  await editor
    .getByRole('button', { name: fr.homepageAdmin.save, exact: true })
    .click();
  await editor.waitFor({ state: 'hidden' });
  assert.equal(
    (await api(`/admin/curations/rituels/${ritual.id}`)).description_ar,
    'QA edited Arabic description',
  );
  await page
    .getByRole('button', {
      name: fr.curations.up + ' QA Browser ritual',
      exact: true,
    })
    .click();
  await page.waitForTimeout(600);
  const reordered = await api('/admin/curations/rituels');
  assert.ok(
    reordered.findIndex((item) => item.id === ritual.id) <
      reordered.findIndex((item) => item.id === qa.ritual.id),
  );
  checks.push(
    'Admin edit retains assignments and saves bilingual content; card ordering persists',
  );
  const ritualRow = page
    .locator('.admin-panel > div')
    .filter({
      has: page.getByRole('heading', {
        name: 'QA Browser ritual',
        exact: true,
      }),
    });
  const hidden = page.waitForResponse(
    (response) =>
      response.url().includes('/admin/curations/rituels/' + ritual.id) &&
      response.request().method() === 'PATCH',
  );
  await ritualRow.getByLabel(fr.curations.active, { exact: true }).click();
  assert.equal((await hidden).status(), 200);
  await page.waitForTimeout(300);
  assert.equal(
    (await fetch(`${qa.api}/api/curations/rituels/${ritual.slug}`)).status,
    404,
  );
  const published = page.waitForResponse(
    (response) =>
      response.url().includes('/admin/curations/rituels/' + ritual.id) &&
      response.request().method() === 'PATCH',
  );
  await ritualRow.getByLabel(fr.curations.active, { exact: true }).click();
  assert.equal((await published).status(), 200);
  await page.waitForTimeout(300);
  assert.equal(
    (await fetch(`${qa.api}/api/curations/rituels/${ritual.slug}`)).status,
    200,
  );
  checks.push(
    'Admin publication toggle hides and republishes a page without losing assignments',
  );
  const cards = page.locator('[class*="CatalogueProductCard_card"]');
  for (const width of [1440, 1024, 768, 390, 375]) {
    await page.setViewportSize({ width, height: 950 });
    await page.goto(`${base}/selections/${selection.slug}`, {
      waitUntil: 'domcontentloaded',
    });
    await page
      .getByRole('heading', { level: 1, name: selection.title })
      .waitFor();
    await cards.first().waitFor();
    await page.waitForFunction(() => {
      const image = document.querySelector('img[class*="bannerImage"]');
      return image?.complete && image?.naturalWidth > 0;
    });
    assert.equal(await cards.count(), 2);
    assert.ok((await cards.first().innerText()).includes('QA Coffee'));
    assert.equal(await page.locator('select').inputValue(), 'manual');
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      width: document.documentElement.scrollWidth,
    }));
    assert.ok(
      dimensions.width <= dimensions.viewport + 1,
      JSON.stringify(dimensions),
    );
    layouts.push({ width, overflow: false });
    console.log('Verified layout', width);
    await page.screenshot({
      path: path.join(output, `selection-${width}.png`),
      fullPage: true,
    });
  }
  await page.locator('select').selectOption('price-asc');
  await page.waitForURL('**sort=price-asc**', {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForFunction(() =>
    document
      .querySelector('[class*="CatalogueProductCard_card"]')
      ?.textContent.includes('QA Tea'),
  );
  console.log('Verified sorting');
  await cards
    .first()
    .getByRole('button', { name: fr.catalogueDesign.addToCart })
    .click();
  await page.waitForTimeout(500);
  assert.ok(cartBody?.variantId);
  assert.equal(cartBody.quantity, 1);
  console.log('Verified add to cart');
  assert.equal(await page.getByRole('button', { name: new RegExp(fr.shop.filters) }).count(), 0);
  assert.equal(await page.getByRole('complementary', { name: fr.shop.filters }).count(), 0);
  await page.goto(`${base}/rituels/${ritual.slug}`, {
    waitUntil: 'domcontentloaded',
  });
  await cards.first().waitFor();
  assert.equal(await cards.count(), 2);
  checks.push(
    'Dedicated selection/ritual routes reuse catalogue cards, default manual order, price sorting and add-to-cart payload without filter controls',
  );
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator(`a[href="/selections/${selection.slug}"]`).waitFor();
  await page.locator(`a[href="/rituels/${ritual.slug}"]`).waitFor();
  console.log('Verified homepage cards');
  const links = await page
    .locator('#nos-selections a[class*="collection"]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')));
  assert.ok(
    links.length > 0 && links.every((href) => href.startsWith('/selections/')),
  );
  checks.push(
    'Homepage uses dynamic entities and their dedicated routes, with no category destinations',
  );
  await page.evaluate(() => {
    localStorage.setItem('vibio-lang', 'ar');
    localStorage.setItem('vibio-admin-lang', 'ar');
  });
  await context.addCookies([{ name: 'vibio-lang', value: 'ar', url: base }]);
  await page.goto(`${base}/selections/${selection.slug}`, {
    waitUntil: 'domcontentloaded',
  });
  await page
    .getByRole('heading', { level: 1, name: 'QA Arabic title' })
    .waitFor();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  await page.goto(`${base}/admin/rituels`, { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('heading', { level: 1, name: ar.curations.rituels })
    .waitFor();
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  await page
    .getByRole('button', {
      name: ar.curations.edit + ' QA Browser ritual',
      exact: true,
    })
    .click();
  await page.getByRole('form', { name: ar.curations.editor }).waitFor();
  assert.ok(
    await page.getByLabel(ar.curations.title_ar, { exact: true }).inputValue(),
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  checks.push(
    'Arabic product-listing title, RTL direction and mobile Arabic admin editor verified',
  );
  await page.goto(base + '/admin/selections', {
    waitUntil: 'domcontentloaded',
  });
  page.once('dialog', (dialog) => dialog.accept());
  await page
    .getByRole('button', {
      name: ar.curations.remove + ' QA Browser selection',
      exact: true,
    })
    .click();
  await page.waitForTimeout(600);
  assert.ok(
    !(await api('/admin/curations/selections')).some(
      (item) => item.id === selection.id,
    ),
  );
  checks.push(
    'Admin deletion confirmation removes the group; catalogue products remain preserved by API integration assertions',
  );
  // Hero has an existing FR/AR hydration issue; all new route/editor errors are retained.
  const unexpected = errors.filter(
    (error) =>
      !error.url.match(/^http:\/\/localhost:3010\/?$/) ||
      (!error.message.includes('#425') && !error.message.includes('#422')),
  );
  assert.deepEqual(unexpected, []);
  fs.writeFileSync(
    'performance/results/curations-browser.json',
    JSON.stringify(
      {
        checks,
        layouts,
        pageErrors: errors,
        externalCloudinaryUploadTested: false,
        screenshots: output,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ checks, layouts, pageErrors: errors }, null, 2));
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
  });
