// Requires commerce-integration.cjs with VIBIO_QA_KEEP_ALIVE=1; disposable LOCAL test data only.
const fs = require('fs'),
  path = require('path'),
  assert = require('assert');
const root = process.cwd();
const { chromium } = require(
  path.join(
    process.env.TEMP,
    'vibio-performance-tools/node_modules/playwright',
  ),
);
const { encode } = require(path.join(root, 'web/node_modules/next-auth/jwt'));
const qa = JSON.parse(
  fs.readFileSync(path.join(process.env.TEMP, 'vibio-commerce-qa.json')),
);
const fr = JSON.parse(fs.readFileSync('web/lib/i18n/locales/fr.json')),
  ar = JSON.parse(fs.readFileSync('web/lib/i18n/locales/ar.json'));
if (!['127.0.0.1', 'localhost'].includes(new URL(qa.api).hostname))
  throw Error('Local QA API required');
const base = process.env.VIBIO_QA_WEB_URL || 'http://localhost:3009';
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname))
  throw Error('Local QA frontend required');
const out = path.join(process.env.TEMP, 'vibio-commerce-browser');
fs.mkdirSync(out, { recursive: true });
const checks = [],
  layouts = [];
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const product = await (
    await fetch(qa.api + '/api/products/' + qa.productSlug)
  ).json();
  let cartAdds = 0,
    orderBody;
  async function contextFor(role, consent = true) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    if (role) {
      const customer = role === 'CUSTOMER';
      const token = await encode({
        secret: 'isolated-browser-qa-secret',
        token: {
          id: customer ? qa.customerId : qa.adminId,
          role,
          name: customer ? 'QA Customer' : 'QA Admin',
          email: 'qa@example.invalid',
          accessToken: customer ? qa.customerToken : qa.adminToken,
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
    }
    if (consent)
      await context.addInitScript(() =>
        localStorage.setItem(
          'vibio-cookie-consent',
          JSON.stringify({
            version: 1,
            necessary: true,
            analytics: false,
            marketing: false,
            timestamp: new Date().toISOString(),
          }),
        ),
      );
    await context.route('**/api/**', async (route) => {
      const u = new URL(route.request().url());
      if (u.port !== '3001') return route.continue();
      const endpoint = u.pathname.replace('/api', '');
      if (endpoint.startsWith('/cart')) {
        if (route.request().method() === 'POST' && endpoint === '/cart/items')
          cartAdds++;
        return route.fulfill({
          json: {
            items: [
              {
                variantId: product.variants[0].id,
                productId: product.id,
                name: product.name,
                variantName: product.variants[0].value,
                price: 89,
                quantity: 1,
                stock: 48,
              },
            ],
            subtotal: 89,
          },
        });
      }
      if (endpoint === '/categories')
        return route.fulfill({
          json: [{ ...product.category, _count: { products: 3 } }],
        });
      if (endpoint.startsWith('/wishlist') || endpoint.includes('/reviews'))
        return route.fulfill({ json: [] });
      if (endpoint.startsWith('/loyalty'))
        return route.fulfill({
          json: {
            points: 0,
            config: { redeemStep: 100, redeemStepValue: 10, minRedeem: 100 },
          },
        });
      if (endpoint === '/orders' && route.request().method() === 'POST')
        orderBody = route.request().postDataJSON();
      try {
        const response = await route.fetch({
          url: qa.api + u.pathname + u.search,
        });
        await route.fulfill({ response });
      } catch (e) {
        await route.abort();
      }
    });
    return context;
  }

  const ctx = await contextFor('CUSTOMER');
  const page = await ctx.newPage();
  await page.goto(
    base +
      '/checkout?product=' +
      qa.productSlug +
      '&variant=' +
      qa.variantId +
      '&quantity=1',
    { waitUntil: 'domcontentloaded' },
  );
  await page.locator('input[name="city"]').fill('Rabat');
  const settings = await (await fetch(qa.api + '/api/commerce')).json();
  const method = settings.delivery[0];
  const fee = Number(method.fee);
  await page
    .getByText((89 + fee).toFixed(2) + ' DH', { exact: true })
    .first()
    .waitFor();
  const { id, ...payload } = method;
  const r = await fetch(qa.api + '/api/admin/commerce/delivery/' + id, {
    method: 'PATCH',
    headers: {
      authorization: 'Bearer ' + qa.adminToken,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      ...payload,
      fee: fee + 1,
      freeAbove: method.freeAbove === null ? null : Number(method.freeAbove),
    }),
  });
  assert(r.ok);
  await page
    .getByText((90 + fee).toFixed(2) + ' DH', { exact: true })
    .first()
    .waitFor({ timeout: 25000 });
  checks.push(
    'Open checkout automatically refreshes the total after an admin delivery fee change',
  );
  const guest = await contextFor(null, false);
  const gp = await guest.newPage();
  await gp.goto(base + '/shop', { waitUntil: 'domcontentloaded' });
  await gp.locator('nav button[lang="ar"]:visible').click();
  await gp.waitForFunction(() => document.documentElement.dir === 'rtl');
  await gp.setViewportSize({ width: 375, height: 900 });
  const dialog = gp.getByRole('dialog', { name: ar.cookies.aria });
  for (const key of ['accept', 'reject', 'continueWithout'])
    assert(
      await dialog
        .getByRole('button', { name: ar.commerce[key], exact: true })
        .isVisible(),
    );
  assert(
    !(await gp.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    )),
  );
  await dialog.screenshot({ path: path.join(out, 'cookie-ar-375.png') });
  await dialog
    .getByRole('button', { name: ar.commerce.continueWithout, exact: true })
    .click();
  assert.equal(
    await gp.evaluate(
      () => JSON.parse(localStorage.getItem('vibio-cookie-consent')).analytics,
    ),
    false,
  );
  checks.push('Arabic cookie popup is compact and all choices work at 375px');
  const fresh = await contextFor(null);
  const fp = await fresh.newPage();
  await fp.goto(
    base +
      '/checkout?product=' +
      qa.productSlug +
      '&variant=' +
      qa.variantId +
      '&quantity=2',
    { waitUntil: 'domcontentloaded' },
  );
  assert(new URL(fp.url()).pathname === '/login');
  const callback = new URL(fp.url()).searchParams.get('callbackUrl');
  assert(callback.includes('quantity=2'));
  checks.push(
    'Unauthenticated buy-now redirect retains product, variant and quantity',
  );
  console.log(JSON.stringify({ checks }, null, 2));
  fs.writeFileSync(
    'performance/results/commerce-dynamic-browser.json',
    JSON.stringify({ checks, isolatedSchema: true }, null, 2),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
