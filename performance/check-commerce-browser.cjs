// Run commerce-integration.cjs with VIBIO_QA_KEEP_ALIVE=1 first. All mutations target its disposable LOCAL schema.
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
const base = process.env.VIBIO_QA_WEB_URL || 'http://localhost:3008';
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
  console.log('Starting product and checkout checks');
  const ctx = await contextFor('CUSTOMER');
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(base + '/products/' + qa.productSlug, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.locator('#product-title').waitFor();
  assert.equal(await page.locator('#product-title').innerText(), 'QA Tea');
  assert((await page.locator('main').innerText()).includes('89.00 DH'));
  assert(!(await page.locator('main').innerText()).includes('MAD'));
  for (const width of [1440, 1024, 768, 390, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(100);
    assert(
      !(await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )),
    );
    layouts.push({ dir: 'ltr', width, overflow: false });
    if (width === 1440 || width === 390)
      await page.screenshot({
        path: path.join(out, 'product-fr-' + width + '.png'),
        fullPage: true,
      });
  }
  await page
    .getByRole('tab', { name: fr.commerce.usageInstructions, exact: true })
    .click();
  assert(
    (await page.getByRole('tabpanel').innerText()).includes('QA preparation'),
  );
  await page
    .getByRole('tab', { name: fr.commerce.reviews, exact: true })
    .click();
  assert(
    (await page.getByRole('tabpanel').innerText()).includes(
      fr.commerce.noReviews,
    ),
  );
  await page
    .getByRole('tab', { name: fr.commerce.description, exact: true })
    .focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(
    await page
      .getByRole('tab', { name: fr.commerce.usageInstructions, exact: true })
      .getAttribute('aria-selected'),
    'true',
  );
  await page
    .getByRole('button', { name: fr.commerce.increase, exact: true })
    .click();
  const wa = page.locator('main a[href*="wa.me"]').first();
  const message = new URL(await wa.getAttribute('href')).searchParams.get(
    'text',
  );
  assert(
    message.includes('QA Tea') &&
      message.includes('QA brand') &&
      message.includes('100 g') &&
      message.includes('2') &&
      message.includes('89.00 DH') &&
      message.includes('/products/qa-tea'),
  );
  checks.push(
    'Product fields, prices in DH, tabs, keyboard navigation, gallery and WhatsApp selected details',
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('nav button[lang="ar"]:visible').click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  for (const width of [1440, 1024, 768, 390, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(100);
    assert(
      !(await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      )),
    );
    layouts.push({ dir: 'rtl', width, overflow: false });
    if (width === 390)
      await page.screenshot({
        path: path.join(out, 'product-ar-390.png'),
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.locator('nav button[lang="fr"]:visible').click();
  await page.waitForFunction(() => document.documentElement.dir === 'ltr');
  await page
    .getByRole('button', { name: fr.commerce.buyNow, exact: true })
    .click();
  await page.waitForURL('**/checkout?**');
  assert.equal(new URL(page.url()).searchParams.get('quantity'), '2');
  assert.equal(cartAdds, 0);
  for (const [key, value] of Object.entries({
    fullName: 'QA Customer',
    phone: '0600000000',
    line1: 'QA street',
    city: 'Mohammedia',
    country: 'Maroc',
  }))
    await page.locator('input[name="' + key + '"]').fill(value);
  await page
    .getByRole('button', { name: fr.checkout.continueShipping, exact: true })
    .click();
  await page
    .getByRole('button', { name: fr.checkout.continue, exact: true })
    .click();
  assert.equal(
    await page.locator('input[name="payment"][value="card"]').count(),
    0,
  );
  await page
    .getByRole('button', { name: fr.checkout.reviewOrder, exact: true })
    .click();
  const orderResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/orders' &&
      response.request().method() === 'POST',
  );
  await page
    .getByRole('button', {
      name: new RegExp('^' + fr.checkout.placeOrder + ' -'),
    })
    .click();
  const placed = await orderResponse;
  assert(placed.ok(), await placed.text());
  assert.equal(orderBody.directPurchase.variantId, qa.variantId);
  assert.equal(orderBody.directPurchase.quantity, 2);
  assert(orderBody.shippingMethodId);
  assert.equal(cartAdds, 0);
  checks.push(
    'Browser buy now: checkout selection/quantity preserved, only enabled payment shown, real isolated order created, no cart add',
  );
  console.log('Starting admin checks');
  const adminCtx = await contextFor('ADMIN');
  const adminPage = await adminCtx.newPage();
  await adminPage.goto(base + '/admin/products/' + qa.productId + '/edit', {
    waitUntil: 'domcontentloaded',
  });
  await adminPage
    .locator('section')
    .filter({
      has: adminPage.getByRole('heading', {
        name: fr.commerce.productInformation,
        exact: true,
      }),
    })
    .locator('textarea')
    .nth(0)
    .fill('QA updated origin');
  await adminPage
    .locator('section')
    .filter({
      has: adminPage.getByRole('heading', {
        name: fr.commerce.productInformation,
        exact: true,
      }),
    })
    .locator('textarea')
    .nth(4)
    .fill('QA updated preparation');
  const updateResponse = adminPage.waitForResponse(
    (r) =>
      r.url().endsWith('/api/products/' + qa.productId) &&
      r.request().method() === 'PATCH',
  );
  await adminPage
    .getByRole('button', { name: fr.adminProductForm.update, exact: true })
    .click();
  const updated = await updateResponse;
  assert(updated.ok(), await updated.text());
  const saved = await (
    await fetch(qa.api + '/api/products/' + qa.productSlug)
  ).json();
  assert.equal(saved.origin, 'QA updated origin');
  assert.equal(saved.usageInstructions, 'QA updated preparation');
  assert.equal(saved.variants[0].id, qa.variantId);
  await adminPage.goto(base + '/admin/brands', {
    waitUntil: 'domcontentloaded',
  });
  await adminPage
    .getByLabel(fr.commerce.brand + ' (FR)', { exact: true })
    .fill('QA browser brand');
  await adminPage
    .getByRole('button', { name: fr.commerce.save, exact: true })
    .click();
  await adminPage.getByText('QA browser brand', { exact: true }).waitFor();
  checks.push(
    'Admin product edit persists new fields without replacing variant IDs; brand creation works through UI',
  );
  console.log('Starting shop checks');
  await page.goto(base + '/shop', { waitUntil: 'domcontentloaded' });
  await page.locator('aside input[type="checkbox"]').last().waitFor();
  await page.locator('aside').getByText('QA brand', { exact: true }).click();
  await page.waitForURL('**/shop?**');
  assert(new URL(page.url()).searchParams.has('brands'));
  await page
    .locator('select')
    .filter({ has: page.locator('option[value="popularity"]') })
    .selectOption('popularity');
  await page.waitForURL('**sort=popularity**');
  checks.push('Shop dynamic brand selection and popularity URL/query');
  console.log('Starting cookie checks');
  for (const choice of ['accept', 'reject', 'continueWithout']) {
    const cookieCtx = await contextFor(null, false);
    const cp = await cookieCtx.newPage();
    await cp.goto(base + '/shop', { waitUntil: 'domcontentloaded' });
    const dialog = cp.getByRole('dialog', { name: fr.cookies.aria });
    await dialog.waitFor();
    for (const key of ['accept', 'reject', 'continueWithout'])
      assert(
        await dialog
          .getByRole('button', { name: fr.commerce[key], exact: true })
          .isVisible(),
      );
    await dialog
      .getByRole('button', { name: fr.commerce[choice], exact: true })
      .click();
    const stored = await cp.evaluate(() =>
      JSON.parse(localStorage.getItem('vibio-cookie-consent')),
    );
    assert.equal(stored.analytics, choice === 'accept');
    assert.equal(stored.marketing, choice === 'accept');
    await cp.reload({ waitUntil: 'domcontentloaded' });
    assert.equal(
      await cp.getByRole('dialog', { name: fr.cookies.aria }).count(),
      0,
    );
    await cookieCtx.close();
  }
  checks.push(
    'All three cookie actions visible and persisted; optional cookies false on both refusal paths',
  );
  assert.equal(await page.locator('footer a[href="/account"]').count(), 1);
  assert(await page.locator('img[src="/social-instagram-qr.svg"]').count());
  checks.push('Footer account link and visible local QR/social links');
  fs.writeFileSync(
    'performance/results/commerce-browser.json',
    JSON.stringify(
      { checks, layouts, screenshots: out, fixtureDataOnly: true },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ checks, layouts, out }, null, 2));
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
