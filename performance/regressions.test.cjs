const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const root = path.join(__dirname, '..');
const apiRequire = createRequire(path.join(root, 'api/package.json'));
apiRequire('ts-node').register({ transpileOnly: true, project: path.join(root, 'api/tsconfig.json') });
const { selectHeroProducts } = require('../api/src/products/hero-products');
const { RedisCacheStore } = require('../api/src/common/cache/redis-cache.store');
const { ProductsController } = require('../api/src/products/products.controller');

function originalPresentation(products) {
  return {
    carousel: products.filter(p => p.images[0]).slice(0, 3),
    categories: [...new Set(products.map(p => p.categoryId))].map(id => ({
      id, priceProduct: products.find(p => p.categoryId === id),
      representative: products.find(p => p.categoryId === id && p.images[0]),
    })),
  };
}
function displayed(products) {
  const view = originalPresentation(products);
  return {
    carousel: view.carousel.map(p => ({ id: p.id, price: p.basePrice || p.variants[0]?.price || 0, subtitle: p.shortDesc?.trim() || p.description.split(/[.!?]/)[0].trim() })),
    categories: view.categories.map(c => ({ id: c.id, price: c.priceProduct.basePrice || c.priceProduct.variants[0]?.price || 0, image: c.representative?.images[0] })),
  };
}

test('Hero retains carousel, per-category price and image choices within the original 100-row window', () => {
  const products = Array.from({ length: 100 }, (_, i) => ({
    id: String(i), slug: `item-${i}`, categoryId: String(i % 9), name: `Item ${i}`,
    description: 'First sentence. More details.', description_ar: 'وصف. تفاصيل.', shortDesc: i % 3 ? '' : 'Short description',
    basePrice: i % 7 ? i : 0, variants: [{ price: i + 1 }], comparePrice: i + 3,
    images: i % 4 ? [`/${i}.jpg`, '/second.jpg'] : [], isFeatured: i % 2 === 0,
  }));
  assert.deepEqual(displayed(selectHeroProducts(products)), displayed(products));
  assert.ok(selectHeroProducts(products).length < products.length);
  assert.deepEqual(selectHeroProducts([]), []);
  assert.deepEqual(displayed(selectHeroProducts(products.map(p => ({ ...p, images: [] })))), displayed(products.map(p => ({ ...p, images: [] }))));
});

test('Featured endpoint preserves its default and caps optional card limits', () => {
  const controller = new ProductsController({ findFeatured: limit => limit }, {});
  for (const [input, expected] of [[undefined, 8], ['4', 4], ['100', 8], ['-1', 8], ['NaN', 8], ['1.5', 8]]) assert.equal(controller.findFeatured(input), expected);
});

function fakeStore() {
  const data = new Map();
  const store = Object.create(RedisCacheStore.prototype);
  store.prefix = 'vibio:cache:';
  store.client = {
    get: async key => data.get(key)?.value ?? null,
    set: async (key, value, mode, ttl) => { data.set(key, { value, mode, ttl }); },
    del: async (...keys) => { keys.forEach(key => data.delete(key)); },
    mget: async (...keys) => keys.map(key => data.get(key)?.value ?? null),
    scan: async () => ['0', [...data.keys()].filter(key => key.startsWith('vibio:cache:'))],
    pttl: async key => data.get(key)?.ttl ?? -2,
  };
  return { store, data };
}

test('Redis adapter serializes objects, uses millisecond TTLs, and invalidates cached values', async () => {
  const { store, data } = fakeStore();
  await store.set('categories:all', [{ name: 'Dates' }], 600000);
  assert.equal(data.get('vibio:cache:categories:all').mode, 'PX');
  assert.equal(await store.ttl('categories:all'), 600000);
  assert.deepEqual(await store.get('categories:all'), [{ name: 'Dates' }]);
  await store.del('categories:all');
  assert.equal(await store.get('categories:all'), undefined);
  await store.set('permanent', { ok: true }, 0);
  assert.equal(data.get('vibio:cache:permanent').mode, undefined);
});

test('Cache reset does not delete guest carts or other applications’ keys', async () => {
  const { store, data } = fakeStore();
  data.set('cart:guest', { value: 'cart-data' });
  data.set('other-app:key', { value: 'other-data' });
  await store.mset([['a', 1], ['b', { price: 12 }]]);
  assert.deepEqual(await store.mget('a', 'b', 'missing'), [1, { price: 12 }, undefined]);
  await store.reset();
  assert.equal(data.size, 2);
  assert.ok(data.has('cart:guest'));
  assert.ok(data.has('other-app:key'));
});
