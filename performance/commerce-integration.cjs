// Creates and drops ONLY its own randomly named schema on a LOCAL PostgreSQL server.
// Existing schemas, products, orders and settings are never modified.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const req = createRequire(path.join(root, 'api/package.json'));
req('dotenv').config({ path: path.join(root, 'api/.env') });
const sourceUrl = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '[::1]'].includes(sourceUrl.hostname))
  throw Error('Refusing non-local database');
const schema = 'vibio_qa_' + randomUUID().replaceAll('-', '');
sourceUrl.searchParams.set('schema', schema);
req('ts-node').register({
  transpileOnly: true,
  project: path.join(root, 'api/tsconfig.json'),
});
const { PrismaClient } = req('@prisma/client');
const { CommerceService } = require('../api/src/commerce/commerce.service');
const { ProductsService } = require('../api/src/products/products.service');
const { OrdersService } = require('../api/src/orders/orders.service');
const {
  CommerceController,
} = require('../api/src/commerce/commerce.controller');
const {
  ProductsController,
} = require('../api/src/products/products.controller');
const { OrdersController } = require('../api/src/orders/orders.controller');
const { ContentController } = require('../api/src/content/content.module');
const { PrismaService } = require('../api/src/common/prisma/prisma.service');
const { JwtStrategy } = require('../api/src/auth/strategies/jwt.strategy');
const { UploadService } = require('../api/src/upload/upload.service');
const { CACHE_MANAGER } = req('@nestjs/cache-manager');
const { ConfigService } = req('@nestjs/config');
const { ValidationPipe } = req('@nestjs/common');
const { Test } = req('@nestjs/testing');
const { JwtService } = req('@nestjs/jwt');
const checks = [];
const cache = {
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
};
const admin = new PrismaClient();
const prisma = new PrismaClient({
  datasources: { db: { url: sourceUrl.toString() } },
});
let app;
async function main() {
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  execFileSync(
    process.execPath,
    [
      req.resolve('prisma/build/index.js'),
      'migrate',
      'deploy',
      '--schema',
      path.join(root, 'api/prisma/schema.prisma'),
    ],
    {
      cwd: path.join(root, 'api'),
      env: { ...process.env, DATABASE_URL: sourceUrl.toString() },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 90000,
    },
  );
  checks.push('All migrations apply in a new isolated schema');
  const commerce = new CommerceService(prisma);
  const products = new ProductsService(prisma, cache);
  const category = await prisma.category.create({
    data: { name: 'QA category', slug: 'qa-category' },
  });
  const brand = await commerce.saveBrand({
    name: 'QA brand',
    name_ar: 'QA brand AR',
  });
  const secondBrand = await commerce.saveBrand({ name: 'QA other brand' });
  await assert.rejects(() => commerce.saveBrand({ name: 'qa BRAND' }));
  const p1 = await products.create({
    name: 'QA Tea',
    slug: 'qa-tea',
    categoryId: category.id,
    description: 'QA product description',
    basePrice: 89,
    brandId: brand.id,
    origin: 'Morocco',
    origin_ar: 'QA origin AR',
    characteristics: 'QA specifications',
    usageInstructions: 'QA preparation',
    images: ['/cat1.png'],
    variants: [
      {
        name: 'Weight',
        value: '100 g',
        price: 89,
        stock: 50,
        sku: 'QA-TEA-100',
      },
    ],
  });
  const p2 = await products.create({
    name: 'QA Coffee',
    slug: 'qa-coffee',
    categoryId: category.id,
    description: 'QA coffee',
    basePrice: 129,
    brandId: secondBrand.id,
    images: ['/cat2.png'],
    variants: [{ name: 'Weight', value: '250 g', price: 129, stock: 50 }],
  });
  const p3 = await products.create({
    name: 'QA Unsold',
    slug: 'qa-unsold',
    categoryId: category.id,
    description: 'QA unsold',
    basePrice: 50,
    brandId: brand.id,
    variants: [{ name: 'Size', value: '50 g', price: 50, stock: 50 }],
  });
  await products.update(p1.id, {
    relatedProductIds: [p2.id],
    usageInstructions_ar: 'QA preparation AR',
  });
  const detail = await products.findBySlug(p1.slug);
  assert.equal(detail.brand.name, brand.name);
  assert.equal(detail.origin, 'Morocco');
  assert.equal(detail.usageInstructions_ar, 'QA preparation AR');
  assert.equal(detail.relatedProducts[0].id, p2.id);
  assert.equal((await products.findById(p1.id)).variants[0].stock, 50);
  await assert.rejects(() =>
    products.update(p1.id, { relatedProductIds: [p1.id] }),
  );
  await assert.rejects(() => products.update(p1.id, { brandId: 'missing' }));
  await assert.rejects(() => commerce.deleteBrand(brand.id));
  const disposable = await commerce.saveBrand({ name: 'QA disposable' });
  await commerce.saveBrand({ name: 'QA renamed' }, disposable.id);
  await commerce.deleteBrand(disposable.id);
  checks.push(
    'Product create/edit persists bilingual fields, brands and related products; safe deletion and invalid associations rejected',
  );
  const method = (await commerce.settings()).delivery[0];
  await commerce.saveDelivery(
    {
      name: 'QA delivery',
      name_ar: 'QA delivery AR',
      enabled: true,
      fee: 40,
      minDays: 1,
      maxDays: 3,
      freeAbove: 500,
      zones: [{ name: 'Local', cities: ['Mohammedia'], fee: 20 }],
    },
    method.id,
  );
  assert.equal((await commerce.quote(method.id, 100, ' MOHAMMEDIA ')).fee, 20);
  assert.equal((await commerce.quote(method.id, 100, 'Rabat')).fee, 40);
  assert.equal((await commerce.quote(method.id, 500, 'Rabat')).fee, 0);
  const disabled = await commerce.saveDelivery({
    name: 'Disabled',
    enabled: false,
    fee: 1,
    minDays: 1,
    maxDays: 1,
    freeAbove: null,
    zones: [],
  });
  assert(
    !(await commerce.settings()).delivery.some(
      (value) => value.id === disabled.id,
    ),
  );
  await assert.rejects(() => commerce.quote(disabled.id, 100));
  await assert.rejects(() =>
    commerce.saveDelivery({
      name: 'bad',
      enabled: true,
      fee: 1,
      minDays: 4,
      maxDays: 1,
      zones: [],
    }),
  );
  await assert.rejects(() => commerce.savePayments({ codEnabled: false, cardEnabled: true }));
  await commerce.savePayments({ codEnabled: false, cardEnabled: false });
  await assert.rejects(() => commerce.assertPayment('cod'));
  await assert.rejects(() => commerce.assertPayment('card'));
  assert.deepEqual((await commerce.settings()).paymentMethods, []);
  await commerce.savePayments({ codEnabled: true, cardEnabled: false });
  checks.push(
    'Delivery zones, free threshold, disabled methods and provider-gated payments enforced',
  );
  const customer = await prisma.user.create({
    data: {
      email: 'qa@example.invalid',
      name: 'QA Customer',
      role: 'CUSTOMER',
    },
  });
  const owner = await prisma.user.create({
    data: { email: 'qa-admin@example.invalid', role: 'ADMIN' },
  });
  let cartReads = 0,
    cartClears = 0;
  const cart = {
    getCart: async () => {
      cartReads++;
      return {
        items: [{ variantId: p2.variants[0].id, quantity: 1, price: 129 }],
        subtotal: 129,
      };
    },
    clearCart: async () => {
      cartClears++;
    },
  };
  const notifications = new Proxy({}, { get: () => async () => {} });
  const orders = new OrdersService(
    prisma,
    cart,
    notifications,
    {},
    { quote: () => ({ points: 0, discount: 0 }) },
    { get: () => 'created' },
    { invalidate: async () => {} },
    commerce,
  );
  const address = {
    fullName: 'QA Customer',
    phone: '0600000000',
    line1: 'QA street',
    city: 'Mohammedia',
    country: 'Maroc',
  };
  const orderData = {
    shippingAddress: address,
    paymentMethod: 'cod',
    shippingMethodId: method.id,
    directPurchase: { variantId: p1.variants[0].id, quantity: 2 },
    idempotencyKey: 'qa-direct-order',
  };
  const order = await orders.createFromCart(
    customer.id,
    customer.id,
    orderData,
  );
  assert.equal(Number(order.subtotal), 178);
  assert.equal(Number(order.shippingCost), 20);
  assert.equal(Number(order.total), 198);
  assert.equal(order.items[0].variantId, p1.variants[0].id);
  assert.equal(order.items[0].quantity, 2);
  assert.equal(cartReads, 0);
  assert.equal(cartClears, 0);
  assert.equal(
    (await prisma.variant.findUnique({ where: { id: p1.variants[0].id } }))
      .stock,
    48,
  );
  assert.equal(
    (await orders.createFromCart(customer.id, customer.id, orderData)).id,
    order.id,
  );
  await assert.rejects(() =>
    orders.createFromCart(owner.id, owner.id, orderData),
  );
  await assert.rejects(() =>
    orders.createFromCart(customer.id, customer.id, {
      ...orderData,
      idempotencyKey: 'qa-stock-error',
      directPurchase: { variantId: p1.variants[0].id, quantity: 999 },
    }),
  );
  await assert.rejects(() =>
    orders.createFromCart(customer.id, customer.id, {
      ...orderData,
      idempotencyKey: 'qa-delivery-changed',
      expectedShippingCost: 999,
    }),
  );
  const normal = await orders.createFromCart(customer.id, customer.id, {
    shippingAddress: address,
    paymentMethod: 'cod',
    shippingMethodId: method.id,
    idempotencyKey: 'qa-normal-order',
  });
  assert.equal(normal.items[0].productId, p2.id);
  assert.equal(cartClears, 1);
  checks.push(
    'Buy now charges live selected variant/quantity, preserves cart, claims stock atomically and is idempotent; normal cart checkout still works',
  );
  for (const [product, quantity, status, paymentStatus] of [
    [p1, 4, 'DELIVERED', 'PENDING'],
    [p2, 3, 'CONFIRMED', 'PAID'],
    [p3, 999, 'CANCELLED', 'PAID'],
    [p3, 999, 'REFUNDED', 'REFUNDED'],
    [p3, 999, 'DELIVERED', 'FAILED'],
  ]) {
    await prisma.order.create({
      data: {
        userId: customer.id,
        orderNumber: randomUUID(),
        shippingAddress: address,
        subtotal: 1,
        shippingCost: 0,
        total: 1,
        status,
        paymentStatus,
        items: {
          create: [
            {
              productId: product.id,
              variantId: product.variants[0].id,
              name: product.name,
              price: product.basePrice,
              quantity,
            },
          ],
        },
      },
    });
  }
  const popular = await products.findAll({ sort: 'popularity', limit: 3 });
  assert.deepEqual(
    popular.products.map((product) => product.id),
    [p1.id, p2.id, p3.id],
  );
  assert.equal(
    (await products.findAll({ sort: 'popularity', limit: 1, page: 2 }))
      .products[0].id,
    p2.id,
  );
  assert.equal(
    (await products.findAll({ sort: 'popularity', limit: 1, page: 3 }))
      .products[0].id,
    p3.id,
  );
  const filtered = await products.findAll({
    brands: [brand.id, secondBrand.id],
    category: category.slug,
    minPrice: 80,
    maxPrice: 100,
    sort: 'popularity',
    search: 'Tea',
  });
  assert.deepEqual(
    filtered.products.map((product) => product.id),
    [p1.id],
  );
  checks.push(
    'Popularity uses paid/delivered units, excludes cancelled/refunded/failed orders and composes with filters and pagination',
  );
  const module = await Test.createTestingModule({
    controllers: [CommerceController, ProductsController, OrdersController, ContentController],
    providers: [
      { provide: CommerceService, useValue: commerce },
      { provide: ProductsService, useValue: products },
      { provide: OrdersService, useValue: orders },
      { provide: PrismaService, useValue: prisma },
      { provide: CACHE_MANAGER, useValue: cache },
      { provide: UploadService, useValue: {} },
      { provide: ConfigService, useValue: { get: () => 'isolated-qa-secret' } },
      JwtStrategy,
    ],
  }).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({ origin: true, credentials: true });
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const jwt = new JwtService({ secret: 'isolated-qa-secret' });
  const token = jwt.sign({ sub: owner.id });
  assert.equal((await fetch(base + '/api/admin/commerce')).status, 401);
  assert.equal(
    (
      await fetch(base + '/api/admin/commerce', {
        headers: { authorization: 'Bearer ' + jwt.sign({ sub: customer.id }) },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(base + '/api/admin/commerce', {
        headers: { authorization: 'Bearer ' + token },
      })
    ).status,
    200,
  );
  const invalid = await fetch(base + '/api/admin/commerce/delivery', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + token,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      name: 'Bad',
      enabled: true,
      fee: -5,
      minDays: 1,
      maxDays: 2,
      zones: [],
    }),
  });
  assert.equal(invalid.status, 400);
  assert.equal(
    (
      await fetch(
        base + '/api/products?brands=' + brand.id + '&sort=popularity',
      )
    ).status,
    200,
  );
  checks.push(
    'Real HTTP guards reject guests and customers; admin allowed; invalid delivery fee rejected by ValidationPipe',
  );
  const contentItem = { enabled: true, title: 'QA selection', title_ar: 'QA Arabic', href: '/shop', image: '/cat1.png' };
  const contentSection = (n) => ({ enabled: true, title: 'QA heading', title_ar: 'QA Arabic', items: Array.from({ length: n }, () => ({ ...contentItem })) });
  const homepage = { announcement: contentSection(3), selections: contentSection(3), rituals: contentSection(4) };
  const contentRequest = (body, accessToken = token) => fetch(base + '/api/admin/content/homepage', { method: 'PUT', headers: { 'content-type': 'application/json', ...(accessToken ? { authorization: 'Bearer ' + accessToken } : {}) }, body: JSON.stringify(body) });
  assert.equal((await contentRequest(homepage, '')).status, 401);
  assert.equal((await contentRequest(homepage, jwt.sign({ sub: customer.id }))).status, 403);
  assert.equal((await contentRequest({})).status, 400);
  const unsafe = structuredClone(homepage); unsafe.selections.items[0].href = 'javascript:alert(1)';
  assert.equal((await contentRequest(unsafe)).status, 400);
  assert.equal((await contentRequest(homepage)).status, 200);
  assert.deepEqual(await (await fetch(base + '/api/content/homepage')).json(), homepage);
  homepage.announcement.enabled = false; homepage.rituals.enabled = false;
  homepage.selections.items[0].title = 'Edited selection';
  assert.equal((await contentRequest(homepage)).status, 200);
  assert.deepEqual(await (await fetch(base + '/api/content/homepage')).json(), homepage);
  checks.push('Homepage content persists bilingual text, links, images and activation flags; admin guards and unsafe/missing-field validation verified over HTTP');
  const { CartService } = require('../api/src/cart/cart.service');
  const unavailableCart = new CartService({}, { get: () => 'redis://127.0.0.1:1' });
  const started = Date.now();
  try { await assert.rejects(() => unavailableCart.getCart('qa-unavailable'), error => error.getStatus() === 503); }
  finally { unavailableCart.onModuleDestroy(); }
  assert.ok(Date.now() - started < 4000, 'Unavailable Redis must not cause frontend timeouts');
  checks.push('Redis outage returns a controlled 503 within 4 seconds instead of hanging');
  const result = { schemaIsolation: true, checks, publicDataModified: false };
  fs.writeFileSync(
    path.join(__dirname, 'results/commerce-validation.json'),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result, null, 2));
  if (process.env.VIBIO_QA_KEEP_ALIVE === '1') {
    const info = {
      api: base,
      adminToken: token,
      customerToken: jwt.sign({ sub: customer.id }),
      productSlug: p1.slug,
      variantId: p1.variants[0].id,
      productId: p1.id,
      brandId: brand.id,
      customerId: customer.id,
      adminId: owner.id,
    };
    fs.writeFileSync(
      path.join(require('os').tmpdir(), 'vibio-commerce-qa.json'),
      JSON.stringify(info),
    );
    console.log('Isolated QA API ready');
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1800000);
      const stop = setInterval(() => {
        if (
          fs.existsSync(
            path.join(require('os').tmpdir(), 'vibio-commerce-qa-stop'),
          )
        ) {
          clearInterval(stop);
          clearTimeout(timer);
          resolve();
        }
      }, 500);
    });
  }
}
main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
    if (!/^vibio_qa_[a-f0-9]{32}$/.test(schema))
      throw Error('Unsafe cleanup target');
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
  });
