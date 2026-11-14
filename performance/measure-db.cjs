// Local read-only Prisma timings and EXPLAIN ANALYZE; cache probe uses a unique disposable key.
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { performance } = require('node:perf_hooks');
const root = path.join(__dirname, '..');
const apiRequire = createRequire(path.join(root, 'api/package.json'));
apiRequire('dotenv').config({ path: path.join(root, 'api/.env') });
if (!['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname)) throw new Error('Local database only');
apiRequire('ts-node').register({ transpileOnly: true, project: path.join(root, 'api/tsconfig.json') });
const { PrismaClient } = apiRequire('@prisma/client');
const { ProductsService } = require('../api/src/products/products.service');
const { CategoriesService } = require('../api/src/categories/categories.service');
const { caching } = apiRequire('cache-manager');

async function main() {
  const phase = process.argv[2] || 'before';
  const prisma = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] });
  const queries = [];
  prisma.$on('query', q => queries.push(q));
  try {
    await prisma.$connect();
    const counts = { products: await prisma.product.count(), variants: await prisma.variant.count(), categories: await prisma.category.count() };
    const cache = await caching('memory', { ttl: 60000 });
    const products = new ProductsService(prisma, cache);
    const categories = new CategoriesService(prisma, cache);
    const results = {};
    const cases = { list100: () => products.findAll({ limit: 100 }), featured: () => products.findFeatured(), categories: () => categories.findAll() };
    if (phase === 'after') cases.hero = () => products.findHero();
    for (const [name, fn] of Object.entries(cases)) {
      queries.length = 0;
      const start = performance.now(); const value = await fn();
      const captured = queries.slice();
      results[name] = { totalMs: performance.now() - start, queryCount: captured.length, queryDurationsMs: captured.map(q => q.duration), bytes: Buffer.byteLength(JSON.stringify(value)) };
      const query = captured.find(q => q.query.startsWith('SELECT') && !q.query.includes('COUNT(') && q.query.includes('FROM "public"."products"')) || captured.find(q => q.query.startsWith('SELECT'));
      if (query) {
        const plan = await prisma.$queryRawUnsafe('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ' + query.query, ...JSON.parse(query.params));
        results[name].plan = plan[0]['QUERY PLAN'];
      }
    }
    const KeyvRedis = apiRequire('@keyv/redis').default;
    const keyv = new KeyvRedis(process.env.REDIS_URL || 'redis://localhost:6379');
    keyv.on('error', () => {});
    let redisStore;
    if (phase === 'after') {
      const { RedisCacheStore } = require('../api/src/common/cache/redis-cache.store');
      redisStore = new RedisCacheStore(); await redisStore.onModuleInit();
    }
    const options = phase === 'before' ? { stores: [keyv], ttl: 60000 } : { store: redisStore, ttl: 60000 };
    const { createCacheManager } = apiRequire('@nestjs/cache-manager/dist/cache.providers');
    const manager = await createCacheManager().useFactory(options);
    const key = 'performance-probe:' + Date.now();
    await manager.set(key, { ok: true }, 1500);
    const redisKeys = await keyv.redis.keys('*' + key + '*');
    const pttl = redisKeys.length ? await keyv.redis.pttl(redisKeys[0]) : null;
    const cacheProbe = { redisPing: await keyv.redis.ping(), cacheRead: await manager.get(key), redisKeyCount: redisKeys.length, pttl, storeName: manager.store.name || manager.store.constructor.name };
    if (phase === 'after') {
      await fetch('http://localhost:3001/api/categories');
      const shared = await manager.get('categories:all');
      cacheProbe.sharedCategoryCount = Array.isArray(shared) ? shared.length : null;
      cacheProbe.categoryPttl = await manager.store.ttl('categories:all');
      await new Promise(resolve => setTimeout(resolve, 1600));
      cacheProbe.probeExpired = (await manager.get(key)) === undefined;
    }
    await manager.del(key);
    if (options.store?.disconnect) await options.store.disconnect();
    await keyv.disconnect();
    const dir = path.join(__dirname, 'results'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${phase}-db.json`), JSON.stringify({ counts, results, cacheProbe }, null, 2));
    console.log(JSON.stringify({ counts, results: Object.fromEntries(Object.entries(results).map(([k,v]) => [k,{ ...v, plan: undefined }])), cacheProbe }, null, 2));
  } finally { await prisma.$disconnect(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
