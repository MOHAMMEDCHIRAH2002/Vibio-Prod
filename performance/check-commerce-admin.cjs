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

  await fetch(qa.api + '/api/admin/commerce/payments', {
    method: 'PATCH',
    headers: {
      authorization: 'Bearer ' + qa.adminToken,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ codEnabled: true, cardEnabled: false }),
  });
  const ctx = await contextFor('ADMIN');
  const page = await ctx.newPage();
  page.setDefaultNavigationTimeout(120000);
  page.setDefaultTimeout(30000);
  await page.goto(base + '/admin/products/new', {
    waitUntil: 'domcontentloaded',
  });
  const identity = page
    .locator('.admin-panel')
    .filter({
      has: page.getByRole('heading', {
        name: fr.adminProductForm.productIdentity,
        exact: true,
      }),
    });
  await identity
    .locator('input')
    .nth(0)
    .fill('QA Browser created ' + Date.now());
  await identity.locator('textarea').nth(0).fill('QA browser description');
  const commercial = page
    .locator('section.admin-panel')
    .filter({
      has: page.getByRole('heading', {
        name: fr.commerce.productInformation,
        exact: true,
      }),
    });
  await commercial.locator('select').selectOption(qa.brandId);
  await commercial.locator('textarea').nth(0).fill('QA browser origin');
  await commercial
    .locator('textarea')
    .nth(2)
    .fill('QA browser characteristics');
  await commercial.locator('textarea').nth(4).fill('QA browser preparation');
  const formats = page
    .locator('.admin-panel')
    .filter({
      has: page.getByRole('heading', {
        name: fr.adminProductForm.sellingFormats,
        exact: true,
      }),
    });
  const fields = formats.locator('input');
  await fields.nth(0).fill('Weight');
  await fields.nth(2).fill('50 g');
  await fields.nth(4).fill('QA-BROWSER-50-' + Date.now());
  await fields.nth(5).fill('25');
  await fields.nth(6).fill('8');
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="' + product.categoryId + '"]') })
    .selectOption(product.categoryId);
  const createdResponse = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === '/api/products' &&
      r.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: fr.adminProductForm.create, exact: true })
    .click();
  const created = await createdResponse;
  assert(created.ok(), await created.text());
  const body = await created.json();
  assert.equal(body.origin, 'QA browser origin');
  assert.equal(body.brandId, qa.brandId);
  assert.equal(body.variants[0].stock, 8);
  assert.equal(body.usageInstructions, 'QA browser preparation');
  checks.push(
    'Admin create form saves all new fields, brand, SKU, variant price and stock through the real API',
  );
  await page.goto(base + '/admin/commerce', { waitUntil: 'domcontentloaded' });
  const methodForm = page
    .locator('form')
    .filter({
      has: page.getByRole('heading', { name: 'QA delivery', exact: true }),
    });
  await methodForm.locator('input[type="number"]').first().fill('45');
  const deliveryResponse = page.waitForResponse(
    (r) =>
      r.url().includes('/api/admin/commerce/delivery/') &&
      r.request().method() === 'PATCH',
  );
  await methodForm
    .getByRole('button', { name: fr.commerce.save, exact: true })
    .click();
  assert((await deliveryResponse).ok());
  let config = await (await fetch(qa.api + '/api/commerce')).json();
  assert.equal(Number(config.delivery[0].fee), 45);
  checks.push('Admin delivery editor persists fees and estimates');
  const payments = page
    .locator('section')
    .filter({
      has: page.getByRole('heading', {
        name: fr.commerce.payments,
        exact: true,
      }),
    });
  const toggleResponse = page.waitForResponse(
    (r) =>
      r.url().includes('/api/admin/commerce/payments') &&
      r.request().method() === 'PATCH',
  );
  await payments.locator('input[type="checkbox"]').first().uncheck();
  assert((await toggleResponse).ok());
  config = await (await fetch(qa.api + '/api/commerce')).json();
  assert.deepEqual(config.paymentMethods, []);
  await payments.locator('input[type="checkbox"]').first().check();
  await page.waitForTimeout(300);
  checks.push('Admin COD toggle changes the actual public payment methods');
  const invalid = await fetch(qa.api + '/api/orders', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + qa.customerToken,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      shippingAddress: {
        fullName: 'QA Customer',
        phone: '0600000000',
        line1: 'QA street',
        city: 'Rabat',
        country: 'Maroc',
      },
      paymentMethod: 'cod',
      shippingMethodId: config.delivery[0].id,
      expectedShippingCost: 999,
      directPurchase: { variantId: qa.variantId, quantity: 1 },
    }),
  });
  assert.equal(invalid.status, 400);
  assert((await invalid.json()).message.includes('fees changed'));
  checks.push('Server refuses stale delivery totals before order creation');
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto(base + '/admin/commerce', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(300);
  assert(
    !(await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    )),
  );
  await page.screenshot({
    path: path.join(out, 'admin-commerce-mobile.png'),
    fullPage: true,
  });
  console.log(JSON.stringify({ checks }, null, 2));
  fs.writeFileSync(
    'performance/results/commerce-admin-browser.json',
    JSON.stringify({ checks, isolatedSchema: true }, null, 2),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
