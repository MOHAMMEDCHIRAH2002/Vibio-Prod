// Runs against a disposable schema on LOCAL PostgreSQL. No production data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const req = createRequire(path.join(root, 'api/package.json'));
req('dotenv').config({ path: path.join(root, 'api/.env') });
const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  throw Error('Local database required');
const schema = 'vibio_curations_qa_' + randomUUID().replaceAll('-', '');
url.searchParams.set('schema', schema);
req('ts-node').register({
  transpileOnly: true,
  project: path.join(root, 'api/tsconfig.json'),
});
const { PrismaClient } = req('@prisma/client');
const { Test } = req('@nestjs/testing');
const { ValidationPipe } = req('@nestjs/common');
const { JwtService } = req('@nestjs/jwt');
const { ConfigService } = req('@nestjs/config');
const { CACHE_MANAGER } = req('@nestjs/cache-manager');
const { CurationsService } = require('../api/src/curations/curations.service');
const {
  CurationsController,
  AdminCurationsController,
} = require('../api/src/curations/curations.module');
const { ProductsService } = require('../api/src/products/products.service');
const {
  ProductsController,
} = require('../api/src/products/products.controller');
const { PrismaService } = require('../api/src/common/prisma/prisma.service');
const { UploadService } = require('../api/src/upload/upload.service');
const { JwtStrategy } = require('../api/src/auth/strategies/jwt.strategy');
const admin = new PrismaClient();
const db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
const staging = fs.mkdtempSync(
  path.join(os.tmpdir(), 'vibio-curations-migration-'),
);
const migrationName = '20261206020000_curated_groups';
const checks = [];
let app;
function deploy(schemaPath) {
  execFileSync(
    process.execPath,
    [
      req.resolve('prisma/build/index.js'),
      'migrate',
      'deploy',
      '--schema',
      schemaPath,
    ],
    {
      cwd: path.join(root, 'api'),
      env: { ...process.env, DATABASE_URL: url.toString() },
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 90000,
    },
  );
}
async function main() {
  await admin.$executeRawUnsafe(`CREATE SCHEMA "${schema}"`);
  fs.copyFileSync(
    path.join(root, 'api/prisma/schema.prisma'),
    path.join(staging, 'schema.prisma'),
  );
  fs.cpSync(
    path.join(root, 'api/prisma/migrations'),
    path.join(staging, 'migrations'),
    {
      recursive: true,
      filter: (source) => path.basename(source) !== migrationName,
    },
  );
  deploy(path.join(staging, 'schema.prisma'));
  const c1 = await db.category.create({
    data: { name: 'QA Tea category', slug: 'qa-tea' },
  });
  const c2 = await db.category.create({
    data: { name: 'QA Other category', slug: 'qa-other' },
  });
  const brand = await db.brand.create({
    data: { name: 'QA brand' },
  });
  const makeProduct = (name, slug, categoryId, price) =>
    db.product.create({
      data: {
        name,
        slug,
        categoryId,
        description: 'QA description',
        brandId: brand.id,
        basePrice: price,
        images: ['/cat1.png'],
        variants: {
          create: {
            name: 'Weight',
            value: '100 g',
            sku: slug,
            price,
            stock: 20,
          },
        },
      },
      include: { variants: true },
    });
  const p1 = await makeProduct('QA Tea', 'qa-tea', c1.id, 89);
  const p2 = await makeProduct('QA Coffee', 'qa-coffee', c2.id, 129);
  const p3 = await makeProduct('QA Honey', 'qa-honey', c2.id, 199);
  const archived = {
    enabled: true,
    title: 'Custom section',
    title_ar: 'QA AR heading',
    items: [
      {
        title: 'Preserved custom card',
        title_ar: 'QA AR card',
        image: '/cat4.png',
        href: '/shop/qa-tea',
        enabled: true,
      },
    ],
  };
  await db.homepageContent.create({
    data: {
      id: 'home',
      content: {
        selections: archived,
        rituals: {
          ...archived,
          items: [{ ...archived.items[0], enabled: false }],
        },
      },
    },
  });
  deploy(path.join(root, 'api/prisma/schema.prisma'));
  const groups = new CurationsService(db);
  const products = new ProductsService(db, {
    get: async () => undefined,
    set: async () => {},
    del: async () => {},
  });
  const preserved = await db.curatedGroup.findFirst({
    where: { kind: 'SELECTION' },
    include: { products: true },
  });
  assert.equal(preserved.title, archived.items[0].title);
  assert.equal(preserved.title_ar, archived.items[0].title_ar);
  assert.equal(preserved.image, '/cat4.png');
  assert.deepEqual(
    preserved.products.map((p) => p.productId),
    [p1.id],
  );
  assert.equal(
    (await db.curatedGroup.findFirst({ where: { kind: 'RITUAL' } })).isActive,
    false,
  );
  assert.deepEqual(
    (await db.homepageContent.findUnique({ where: { id: 'home' } })).content
      .selections,
    archived,
  );
  checks.push(
    'Migration preserves configured FR/AR titles, images, visibility and archived JSON; category products become explicit assignments',
  );
  const owner = await db.user.create({
    data: { email: 'admin@curations.invalid', role: 'ADMIN' },
  });
  const customer = await db.user.create({
    data: { email: 'customer@curations.invalid', role: 'CUSTOMER' },
  });
  const module = await Test.createTestingModule({
    controllers: [
      CurationsController,
      AdminCurationsController,
      ProductsController,
    ],
    providers: [
      { provide: CurationsService, useValue: groups },
      { provide: ProductsService, useValue: products },
      { provide: PrismaService, useValue: db },
      { provide: CACHE_MANAGER, useValue: {} },
      { provide: UploadService, useValue: {} },
      {
        provide: ConfigService,
        useValue: { get: () => 'curations-isolated-secret' },
      },
      JwtStrategy,
    ],
  }).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api');
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const jwt = new JwtService({ secret: 'curations-isolated-secret' });
  const adminToken = jwt.sign({ sub: owner.id });
  async function http(pathname, method = 'GET', body, token = adminToken) {
    return fetch(base + '/api' + pathname, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }
  assert.equal(
    (await http('/admin/curations/selections', 'GET', undefined, '')).status,
    401,
  );
  assert.equal(
    (
      await http(
        '/admin/curations/selections',
        'POST',
        {},
        jwt.sign({ sub: customer.id }),
      )
    ).status,
    403,
  );
  const draft = {
    title: 'QA curated selection',
    title_ar: 'QA Arabic',
    slug: 'qa-curated',
    description: 'Selected across categories',
    description_ar: 'QA description AR',
    image: '/cat1.png',
    isActive: true,
    productIds: [p2.id, p1.id],
  };
  assert.equal(
    (
      await http('/admin/curations/selections', 'POST', {
        ...draft,
        productIds: [p1.id, p1.id],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await http('/admin/curations/selections', 'POST', {
        ...draft,
        image: 'javascript:alert(1)',
      })
    ).status,
    400,
  );
  assert.equal(
    (await http('/admin/curations/selections', 'POST', { ...draft, image: '' }))
      .status,
    400,
  );
  assert.equal(
    (
      await http('/admin/curations/selections', 'POST', {
        ...draft,
        slug: '../bad',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await http('/admin/curations/selections', 'POST', {
        ...draft,
        productIds: ['missing-id'],
      })
    ).status,
    400,
  );
  const created = await http('/admin/curations/selections', 'POST', draft);
  assert.equal(created.status, 201);
  const selection = await created.json();
  assert.equal((await http('/admin/curations/selections/' + selection.id, 'PATCH', { productIds: null })).status, 400);
  assert.equal((await http('/admin/curations/selections/' + selection.id, 'PATCH', { title: null })).status, 400);
  assert.equal(
    (await http('/admin/curations/selections', 'POST', draft)).status,
    409,
  );
  const ritualResponse = await http('/admin/curations/rituels', 'POST', {
    ...draft,
    title: 'QA Ritual',
    productIds: [p1.id, p3.id],
  });
  assert.equal(ritualResponse.status, 201);
  const ritual = await ritualResponse.json();
  assert.equal(
    (await http('/admin/curations/selections/' + ritual.id)).status,
    404,
  );
  checks.push(
    'Admin-only CRUD, unique slugs per kind, valid URLs, existing product IDs, duplicate products and publish-image validation enforced over HTTP',
  );
  async function listing(kind, extra = '') {
    const response = await http(
      `/products?groupKind=${kind}&groupSlug=qa-curated&sort=manual${extra}`,
      'GET',
      undefined,
      '',
    );
    assert.equal(response.status, 200);
    return response.json();
  }
  assert.deepEqual(
    (await listing('selections')).products.map((p) => p.id),
    [p2.id, p1.id],
  );
  assert.deepEqual(
    (await listing('rituels')).products.map((p) => p.id),
    [p1.id, p3.id],
  );
  assert.deepEqual(
    (
      await listing(
        'selections',
        '&category=qa-tea&brands=' +
          brand.id +
          '&minPrice=80&maxPrice=100&search=Tea',
      )
    ).products.map((p) => p.id),
    [p1.id],
  );
  assert.equal(
    (await listing('selections', '&limit=1&page=2')).products[0].id,
    p1.id,
  );
  for (const sort of [
    'newest',
    'price-asc',
    'price-desc',
    'name',
    'popularity',
  ]) {
    const result = await (
      await http(
        `/products?groupKind=selections&groupSlug=qa-curated&sort=${sort}`,
        'GET',
        undefined,
        '',
      )
    ).json();
    assert.equal(result.total, 2);
    assert.ok(result.products.every((p) => [p1.id, p2.id].includes(p.id)));
  }
  assert.equal(
    (
      await http('/admin/curations/selections/' + selection.id, 'PATCH', {
        productIds: [p1.id, p2.id],
      })
    ).status,
    200,
  );
  assert.deepEqual(
    (await listing('selections')).products.map((p) => p.id),
    [p1.id, p2.id],
  );
  await db.product.update({
    where: { id: p1.id },
    data: { categoryId: c2.id },
  });
  assert.deepEqual(
    (await listing('selections')).products.map((p) => p.id),
    [p1.id, p2.id],
  );
  assert.equal(
    (await groups.detail('SELECTION', preserved.id)).products.length,
    1,
  );
  checks.push(
    'Explicit membership/order across categories, multiple group memberships, all shop sorts, combined filters and pagination; later category changes never change assignments',
  );
  const all = await groups.list('SELECTION', true);
  assert.equal(
    (
      await http('/admin/curations/selections/reorder', 'PATCH', {
        ids: [...all].reverse().map((p) => p.id),
      })
    ).status,
    200,
  );
  assert.deepEqual(
    (await groups.list('SELECTION', true)).map((p) => p.id),
    [...all].reverse().map((p) => p.id),
  );
  assert.equal(
    (
      await http('/admin/curations/selections/reorder', 'PATCH', {
        ids: [ritual.id],
      })
    ).status,
    400,
  );
  await http('/admin/curations/selections/' + selection.id, 'PATCH', {
    isActive: false,
  });
  assert.equal(
    (await http('/curations/selections/qa-curated', 'GET', undefined, ''))
      .status,
    404,
  );
  assert.equal(
    (
      await http(
        '/products?groupKind=selections&groupSlug=qa-curated',
        'GET',
        undefined,
        '',
      )
    ).status,
    404,
  );
  assert.ok(
    !(await groups.list('SELECTION')).some((p) => p.id === selection.id),
  );
  assert.equal(
    (await groups.detail('SELECTION', selection.id)).products.length,
    2,
  );
  await http('/admin/curations/selections/' + selection.id, 'PATCH', {
    isActive: true,
  });
  await db.product.update({ where: { id: p2.id }, data: { isActive: false } });
  assert.deepEqual(
    (await listing('selections')).products.map((p) => p.id),
    [p1.id],
  );
  await db.product.update({ where: { id: p2.id }, data: { isActive: true } });
  const disposable = await groups.save('RITUAL', {
    ...draft,
    slug: 'qa-delete',
  });
  assert.equal(
    (await http('/admin/curations/rituels/' + disposable.id, 'DELETE')).status,
    200,
  );
  assert.equal(
    await db.curatedGroupProduct.count({ where: { groupId: disposable.id } }),
    0,
  );
  assert.equal(await db.product.count(), 3);
  assert.equal(
    (await db.variant.findUnique({ where: { id: p1.variants[0].id } })).stock,
    20,
  );
  checks.push(
    'Reordering, hide/unhide with preserved assignments, inactive-product exclusion and group deletion without deleting products or changing stock',
  );
  const result = { schemaIsolation: true, publicDataModified: false, checks };
  fs.writeFileSync(
    path.join(__dirname, 'results/curations-validation.json'),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result, null, 2));
  if (process.env.VIBIO_QA_KEEP_ALIVE === '1') {
    fs.writeFileSync(
      path.join(os.tmpdir(), 'vibio-curations-qa.json'),
      JSON.stringify({
        api: base,
        adminToken,
        selection,
        ritual,
        productIds: [p1.id, p2.id, p3.id],
      }),
    );
    const stop = path.join(os.tmpdir(), 'vibio-curations-qa-stop');
    const until = Date.now() + 30 * 60 * 1000;
    while (Date.now() < until && !fs.existsSync(stop))
      await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close();
    await db.$disconnect();
    if (!/^vibio_curations_qa_[a-f0-9]{32}$/.test(schema))
      throw Error('Unsafe schema');
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
    if (
      path.dirname(staging) !== os.tmpdir() ||
      !path.basename(staging).startsWith('vibio-curations-migration-')
    )
      throw Error('Unsafe staging directory');
    fs.rmSync(staging, { recursive: true, force: true });
  });
