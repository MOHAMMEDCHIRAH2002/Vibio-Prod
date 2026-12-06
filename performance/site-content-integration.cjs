// Real HTTP/Prisma tests. Only a randomly named schema on localhost is written.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const req = createRequire(path.join(root, 'api/package.json'));
req('dotenv').config({ path: path.join(root, 'api/.env') });
const url = new URL(process.env.DATABASE_URL);
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  throw Error('Local database required');
const schema = 'vibio_content_qa_' + randomUUID().replaceAll('-', '');
url.searchParams.set('schema', schema);
req('ts-node').register({
  transpileOnly: true,
  project: path.join(root, 'api/tsconfig.json'),
});
const { PrismaClient } = req('@prisma/client');
const { Test } = req('@nestjs/testing');
const { ValidationPipe } = req('@nestjs/common');
const { ConfigService } = req('@nestjs/config');
const { JwtService } = req('@nestjs/jwt');
const { PrismaService } = require('../api/src/common/prisma/prisma.service');
const { SiteContentController } = require('../api/src/content/content.module');
const {
  SiteContentService,
  storefrontCatalogue,
} = require('../api/src/content/site-content.service');
const { JwtStrategy } = require('../api/src/auth/strategies/jwt.strategy');
const admin = new PrismaClient();
const prisma = new PrismaClient({
  datasources: { db: { url: url.toString() } },
});
const checks = [];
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
      env: { ...process.env, DATABASE_URL: url.toString() },
      stdio: 'pipe',
      timeout: 90000,
    },
  );
  checks.push('All migrations apply to an isolated local schema');
  const retainedProduct = await prisma.product.create({
    data: {
      name: 'Retained QA product',
      slug: 'retained-qa-product',
      description: 'Existing description',
      images: ['/HeroStatic.png'],
      basePrice: 89,
      category: {
        create: { name: 'Retained QA category', slug: 'retained-qa-category' },
      },
      variants: {
        create: {
          name: 'Weight',
          value: '100 g',
          price: 89,
          stock: 7,
          sku: 'RETAINED-QA',
        },
      },
    },
    include: { variants: true },
  });
  const retainedSnapshot = JSON.stringify(retainedProduct);
  const service = new SiteContentService(prisma);
  assert.deepEqual(await service.read(), {
    revision: 0,
    translations: { fr: {}, ar: {} },
  });
  const owner = await prisma.user.create({
    data: {
      email: `${schema}@qa.invalid`,
      name: 'Content QA admin',
      role: 'ADMIN',
      passwordHash: 'not-a-real-password',
    },
  });
  const customer = await prisma.user.create({
    data: {
      email: `${schema}-customer@qa.invalid`,
      name: 'Content QA customer',
      role: 'CUSTOMER',
      passwordHash: 'not-a-real-password',
    },
  });
  const module = await Test.createTestingModule({
    controllers: [SiteContentController],
    providers: [
      { provide: SiteContentService, useValue: service },
      { provide: PrismaService, useValue: prisma },
      {
        provide: ConfigService,
        useValue: { get: () => 'site-content-qa-secret' },
      },
      JwtStrategy,
    ],
  }).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api');
  app.use(
    require(path.join(root, 'api/node_modules/express')).json({ limit: '1mb' }),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.enableCors({ origin: true, credentials: true });
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const jwt = new JwtService({ secret: 'site-content-qa-secret' });
  const token = jwt.sign({ sub: owner.id });
  const customerToken = jwt.sign({ sub: customer.id });
  const call = (endpoint, body, auth = token) =>
    fetch(base + '/api/' + endpoint, {
      method: body ? 'PUT' : 'GET',
      headers: {
        'content-type': 'application/json',
        ...(auth ? { authorization: 'Bearer ' + auth } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const save = (changes, revision = 0, auth = token) =>
    call('admin/content/site', { revision, changes }, auth);
  assert.equal((await call('content/site', null, '')).status, 200);
  assert.equal((await call('admin/content/site', null, '')).status, 401);
  assert.equal(
    (await call('admin/content/site', null, customerToken)).status,
    403,
  );
  assert.equal(
    (await save([{ key: 'hero.landingTitle', fr: 'Unauthorized' }], 0, ''))
      .status,
    401,
  );
  assert.equal(
    (
      await save(
        [{ key: 'hero.landingTitle', fr: 'Unauthorized' }],
        0,
        customerToken,
      )
    ).status,
    403,
  );
  const definitions = await (await call('admin/content/site')).json();
  assert.equal(definitions.entries.length, storefrontCatalogue.length);
  assert.equal(
    new Set(definitions.entries.map((entry) => entry.key)).size,
    definitions.entries.length,
  );
  assert(definitions.entries.length > 700);
  assert(!definitions.entries.some((entry) => entry.key.startsWith('admin.')));
  checks.push(
    'Public read, real admin/customer/guest authorization and editable-field catalogue verified',
  );
  for (const changes of [
    [{ key: '__proto__.polluted', fr: 'bad' }],
    [{ key: 'admin.products', fr: 'bad' }],
    [{ key: 'hero.landingTitle', fr: '' }],
    [
      { key: 'hero.landingTitle', fr: 'a' },
      { key: 'hero.landingTitle', fr: 'b' },
    ],
    [{ key: 'hero.landingTitle' }],
    [{ key: 'siteInfo.phone', fr: 'not a phone' }],
    [{ key: 'siteInfo.email', fr: 'invalid' }],
    [{ key: 'siteInfo.heroImage', fr: 'javascript:alert(1)' }],
    [{ key: 'siteInfo.mapEmbedUrl', fr: 'https://evil.example/embed' }],
    [{ key: 'siteInfo.mapLinkUrl', fr: 'javascript:alert(1)' }],
    [{ key: 'siteInfo.monToFriOpen', fr: '25:99' }],
    [{ key: 'siteInfo.sundayClosed', fr: 'yes' }],
    [{ key: 'siteInfo.phone', ar: '+212600000000' }],
    [{ key: 'hero.landingTitle', fr: 'x'.repeat(20001) }],
    [{ key: 'hero.landingTitle', fr: 'x', extra: true }],
  ])
    assert.equal(
      (await save(changes)).status,
      400,
      JSON.stringify(changes).slice(0, 100),
    );
  const variable = storefrontCatalogue.find((entry) => /\{\{/.test(entry.fr));
  assert.equal(
    (await save([{ key: variable.key, fr: 'Variables removed' }])).status,
    400,
  );
  assert.equal(
    (
      await call('admin/content/site', {
        changes: [{ key: 'hero.landingTitle', fr: 'Missing revision' }],
      })
    ).status,
    400,
  );
  assert.equal((await save([])).status, 400);
  assert.equal(
    (
      await save(
        Array.from({ length: 101 }, (_, i) => ({
          key: 'unknown.' + i,
          fr: 'x',
        })),
      )
    ).status,
    400,
  );
  assert.equal((await service.read()).revision, 0);
  checks.push(
    'Unknown/admin keys, unsafe images/maps, malformed fields, missing variables, empty/oversized text, duplicate keys and invalid request shapes rejected atomically',
  );
  const privacyKey = 'legal.privacy.sections.collect.body';
  const result = await save([
    {
      key: 'hero.landingTitle',
      fr: 'QA editable heading',
      ar: 'QA Arabic heading',
    },
    {
      key: privacyKey,
      fr: 'QA privacy first paragraph\n\nQA second paragraph',
    },
    { key: 'siteInfo.phone', fr: '+212600000000' },
  ]);
  assert.equal(result.status, 200);
  const published = await result.json();
  assert.equal(published.revision, 1);
  assert.equal(published.translations.ar['siteInfo.phone'], '+212600000000');
  assert.equal(
    published.translations.fr[privacyKey],
    'QA privacy first paragraph\n\nQA second paragraph',
  );
  assert.equal(published.translations.ar[privacyKey], undefined);
  assert.deepEqual(await new SiteContentService(prisma).read(), published);
  assert.deepEqual(
    await (await call('content/site', null, '')).json(),
    published,
  );
  assert.equal(
    (await save([{ key: 'hero.landingTitle', fr: 'Stale' }], 0)).status,
    409,
  );
  const partial = await save([{ key: 'footer.tagline', fr: 'QA footer' }], 1);
  // Use an existing footer key rather than relying on a particular locale layout.
  if (partial.status === 400) {
    const footer = storefrontCatalogue.find((entry) =>
      entry.key.startsWith('footer.'),
    );
    assert.equal(
      (await save([{ key: footer.key, fr: footer.fr + ' QA' }], 1)).status,
      200,
    );
  } else assert.equal(partial.status, 200);
  assert.equal(
    (await service.read()).translations.fr['hero.landingTitle'],
    'QA editable heading',
  );
  assert.equal(
    (
      await save(
        [
          { key: 'hero.landingTitle', fr: null },
          { key: 'siteInfo.phone', fr: null },
        ],
        2,
      )
    ).status,
    200,
  );
  const restored = await service.read();
  assert.equal(restored.translations.fr['hero.landingTitle'], undefined);
  assert.equal(
    restored.translations.ar['hero.landingTitle'],
    'QA Arabic heading',
  );
  assert.equal(restored.translations.fr['siteInfo.phone'], undefined);
  assert.equal(restored.translations.ar['siteInfo.phone'], undefined);
  checks.push(
    'Bilingual publication persists, multiline policies survive, unchanged fields/languages remain intact, shared settings mirror, stale revisions conflict and reset restores defaults',
  );
  const concurrent = await Promise.all([
    save([{ key: 'hero.landingTitle', fr: 'Concurrent one' }], 3),
    save([{ key: 'hero.landingTitle', fr: 'Concurrent two' }], 3),
  ]);
  assert.deepEqual(
    concurrent.map((response) => response.status).sort(),
    [200, 409],
  );
  assert.equal(await prisma.product.count(), 1);
  assert.equal(
    JSON.stringify(
      await prisma.product.findUnique({
        where: { id: retainedProduct.id },
        include: { variants: true },
      }),
    ),
    retainedSnapshot,
  );
  assert.equal(await prisma.order.count(), 0);
  checks.push(
    'Concurrent edits cannot overwrite one another; products, orders, stock and commerce data untouched',
  );
  const record = {
    checks,
    schemaIsolation: true,
    productionDataModified: false,
  };
  fs.writeFileSync(
    path.join(__dirname, 'results/site-content-validation.json'),
    JSON.stringify(record, null, 2),
  );
  console.log(JSON.stringify(record, null, 2));
  if (process.env.VIBIO_QA_KEEP_ALIVE === '1') {
    // Credentials below are disposable, isolated test accounts only.
    const file = path.join(
      require('node:os').tmpdir(),
      'vibio-content-qa.json',
    );
    const stop = file + '.stop';
    if (fs.existsSync(stop)) fs.unlinkSync(stop);
    fs.writeFileSync(
      file,
      JSON.stringify({ base, token, customerToken, adminId: owner.id, schema }),
    );
    console.log('Isolated QA server ready');
    while (!fs.existsSync(stop))
      await new Promise((resolve) => setTimeout(resolve, 1000));
    fs.unlinkSync(stop);
    fs.unlinkSync(file);
  }
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (app) await app.close();
    await prisma.$disconnect();
    if (!/^vibio_content_qa_[a-f0-9]{32}$/.test(schema))
      throw Error('Unsafe cleanup target');
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await admin.$disconnect();
  });
