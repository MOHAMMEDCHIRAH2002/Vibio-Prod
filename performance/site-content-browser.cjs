// Requires site-content-integration.cjs with VIBIO_QA_KEEP_ALIVE=1 and an isolated
// Next.js server on 3010 using that fixture's base as INTERNAL_API_URL.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createRequire } = require('node:module');
const req = createRequire(path.resolve(__dirname, '../web/package.json'));
const { encode } = req('next-auth/jwt');
const { chromium } = require(
  path.join(os.tmpdir(), 'vibio-performance-tools/node_modules/playwright'),
);
const qa = JSON.parse(
  fs.readFileSync(path.join(os.tmpdir(), 'vibio-content-qa.json'), 'utf8'),
);
const labels = require('../web/lib/i18n/locales/siteContentAdmin.fr.json');
const arabic = require('../web/lib/i18n/locales/ar.json');
const original = require('../web/lib/i18n/locales/fr.json');
const base = 'http://localhost:3010';
const checks = [];
let browser;
async function read() {
  return (await fetch(qa.base + '/api/content/site')).json();
}
async function save(changes) {
  const current = await read();
  const response = await fetch(qa.base + '/api/admin/content/site', {
    method: 'PUT',
    headers: {
      authorization: 'Bearer ' + qa.token,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ revision: current.revision, changes }),
  });
  assert.equal(response.status, 200);
  return response.json();
}
async function main() {
  const initial = await read();
  const keys = new Set([
    ...Object.keys(initial.translations.fr),
    ...Object.keys(initial.translations.ar),
  ]);
  const shared = new Set(
    require('../api/src/content/storefront-catalog.json')
      .filter((entry) => entry.shared)
      .map((entry) => entry.key),
  );
  if (keys.size)
    await save(
      Array.from(keys).map((key) => ({
        key,
        fr: null,
        ...(shared.has(key) ? {} : { ar: null }),
      })),
    );
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const cookie = await encode({
    secret: 'isolated-browser-qa-secret',
    maxAge: 3600,
    token: {
      id: qa.adminId,
      role: 'ADMIN',
      name: 'Content QA admin',
      email: 'qa@invalid.example',
      accessToken: qa.token,
      accessTokenExpires: Date.now() + 3600000,
    },
  });
  await context.addCookies([
    { name: 'next-auth.session-token', value: cookie, url: base },
  ]);
  await context.addInitScript(() => {
    if (!localStorage.getItem('vibio-lang'))
      localStorage.setItem('vibio-lang', 'fr');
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
  let uploadUsed = false;
  await context.route('http://localhost:3001/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/upload') {
      uploadUsed = true;
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify('/about/interieur.png'),
      });
    }
    if (url.pathname.startsWith('/api/cart'))
      return route.fulfill({
        json: { items: [], subtotal: 0, total: 0, itemCount: 0 },
      });
    if (url.pathname.startsWith('/api/wishlist'))
      return route.fulfill({ json: [] });
    const content = /\/content\/site$/.test(url.pathname);
    const response = await fetch(
      (content ? qa.base : 'http://localhost:3001') + url.pathname + url.search,
      {
        method: request.method(),
        headers: {
          'content-type':
            request.headers()['content-type'] || 'application/json',
          origin: 'http://localhost:3000',
          ...(content && request.headers().authorization
            ? { authorization: request.headers().authorization }
            : {}),
        },
        ...(request.postDataBuffer() ? { body: request.postDataBuffer() } : {}),
      },
    );
    await route.fulfill({
      status: response.status,
      contentType: response.headers.get('content-type') || 'application/json',
      body: await response.text(),
    });
  });
  const page = await context.newPage();
  const errors = [];
  let phase = 'editor';
  page.on('pageerror', (error) => {
    errors.push({ url: page.url(), phase, message: error.message });
    console.log('PAGEERROR', phase, error.message);
  });
  await page.goto(base + '/admin/content/texts', {
    waitUntil: 'domcontentloaded',
  });
  await page
    .getByRole('heading', { name: labels.heading, exact: true })
    .waitFor();
  const search = page.getByRole('textbox', {
    name: labels.search,
    exact: true,
  });
  const field = (key, lang = 'fr') => page.locator(`[id="${key}-${lang}"]`);
  await search.fill('hero.landingTitle');
  await field('hero.landingTitle').fill('QA published homepage heading');
  const arabicHeading = arabic.hero.landingTitle + ' QA';
  await field('hero.landingTitle', 'ar').fill(arabicHeading);
  await search.fill('legal.privacy.sections.collect.body');
  await field('legal.privacy.sections.collect.body').fill(
    'QA first policy paragraph\n\nQA second policy paragraph',
  );
  await search.fill('blog.title');
  await field('blog.title').fill('QA published journal heading');
  await search.fill('footer.contactLabel');
  await field('footer.contactLabel').fill('QA published footer heading');
  await search.fill('siteInfo.phone');
  await field('siteInfo.phone').fill('+212600000000');
  await search.fill('siteInfo.whatsapp');
  await field('siteInfo.whatsapp').fill('+212600000001');
  await search.fill('siteInfo.heroImage');
  const uploaded = page.waitForResponse((response) =>
    response.url().endsWith('/api/upload'),
  );
  await page
    .locator('input[type=file]')
    .setInputFiles(path.resolve(__dirname, '../web/public/icon.png'));
  await uploaded;
  await page.waitForFunction(
    () =>
      document.querySelector('[id="siteInfo.heroImage-fr"]')?.value ===
      '/about/interieur.png',
  );
  assert(uploadUsed);
  const publication = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/content/site') &&
      response.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: /^Publier/ }).click();
  assert.equal((await publication).status(), 200);
  await page.getByText(labels.saved, { exact: true }).waitFor();
  await page
    .getByRole('button', { name: 'Publier (0)', exact: true })
    .waitFor();
  assert.equal(
    await field('siteInfo.heroImage').inputValue(),
    '/about/interieur.png',
  );
  fs.mkdirSync(path.resolve(__dirname, '../.local'), { recursive: true });
  await page.screenshot({
    path: path.resolve(__dirname, '../.local/content-editor-desktop.png'),
  });
  checks.push(
    'Real admin editor searches fields, edits FR/AR and multiline policies, uploads through existing URL contract and publishes to isolated API',
  );
  const unauthorized = await fetch(base + '/api/content/revalidate', {
    method: 'POST',
  });
  assert.equal(unauthorized.status, 403);
  phase = 'homepage-fr';
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('heading', {
      name: 'QA published homepage heading',
      exact: true,
    })
    .waitFor();
  let html = '';
  // ISR serves a stale response while it regenerates; verify the server copy
  // converges as well as the immediately refreshed client copy.
  for (let attempt = 0; attempt < 30; attempt++) {
    html = await (await context.request.get(base + '/')).text();
    if (html.includes('QA published homepage heading')) break;
    await page.waitForTimeout(500);
  }
  assert(
    html.includes('QA published homepage heading'),
    'Published content must be present in server HTML',
  );
  assert.equal(
    await page.locator('[data-floating-whatsapp]').getAttribute('href'),
    'https://wa.me/212600000001',
  );
  await page
    .getByText('QA published footer heading', { exact: true })
    .waitFor();
  await page.goto(base + '/blog', { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('heading', { name: 'QA published journal heading', exact: true })
    .waitFor();
  const blogHtml = await (await context.request.get(base + '/blog')).text();
  assert(
    blogHtml.includes('QA published journal heading'),
    'Server-rendered blog copy must use saved content',
  );
  await page.goto(base + '/privacy', { waitUntil: 'domcontentloaded' });
  const policy = page.getByText('QA first policy paragraph', { exact: false });
  await policy.waitFor();
  assert.equal(
    await policy.evaluate((element) => getComputedStyle(element).whiteSpace),
    'pre-line',
  );
  checks.push(
    'Publication updates server-rendered homepage and policy text; contact/WhatsApp settings reach storefront; anonymous cache revalidation denied',
  );
  phase = 'homepage-ar';
  await page.evaluate(() => localStorage.setItem('vibio-lang', 'ar'));
  await context.addCookies([{ name: 'vibio-lang', value: 'ar', url: base }]);
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('heading', { name: arabicHeading, exact: true })
    .waitFor();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      `No overflow at ${width}`,
    );
  }
  phase = 'editor-after-ar';
  await page.goto(base + '/admin/content/texts', {
    waitUntil: 'domcontentloaded',
  });
  await page
    .getByRole('heading', { name: labels.heading, exact: true })
    .waitFor();
  await page.waitForFunction(() => document.documentElement.dir === 'ltr');
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    'Mobile editor fits viewport',
  );
  await search.fill('hero.landingTitle');
  assert.equal(
    await field('hero.landingTitle').inputValue(),
    'QA published homepage heading',
  );
  await field('hero.landingTitle')
    .locator('..')
    .getByRole('button', { name: labels.restore })
    .click();
  const reset = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/admin/content/site') &&
      response.request().method() === 'PUT',
  );
  await page.getByRole('button', { name: /^Publier/ }).click();
  assert.equal((await reset).status(), 200);
  await page.getByText(labels.saved, { exact: true }).waitFor();
  assert.equal((await read()).translations.fr['hero.landingTitle'], undefined);
  assert.equal(
    (await read()).translations.ar['hero.landingTitle'],
    arabicHeading,
  );
  await page.screenshot({
    path: path.resolve(__dirname, '../.local/content-editor-mobile.png'),
  });
  checks.push(
    'French/Arabic storefront and independent French admin language, 1440px/390px layouts, persisted values and language-specific restoration verified',
  );
  // A second browser context proves the restore reaches a new storefront visit.
  await page.evaluate(() => localStorage.setItem('vibio-lang', 'fr'));
  await context.addCookies([{ name: 'vibio-lang', value: 'fr', url: base }]);
  phase = 'restored-homepage-fr';
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('heading', { name: original.hero.landingTitle, exact: true })
    .waitFor();
  assert.equal(errors.length, 0, JSON.stringify(errors));
  const result = {
    checks,
    browser: 'Microsoft Edge / Playwright',
    widths: [1440, 390],
    pageErrors: errors,
    database: 'Disposable local schema',
    upload:
      'Existing upload response contract stubbed; external Cloudinary upload not exercised',
    productionDataModified: false,
  };
  fs.writeFileSync(
    path.resolve(__dirname, 'results/site-content-browser.json'),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result, null, 2));
  await context.close();
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
  });
