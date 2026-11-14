const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const base = process.env.AUDIT_API_URL || 'http://localhost:3001';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Local API only');
async function get(endpoint) {
  const response = await fetch(base + '/api/' + endpoint);
  assert.equal(response.status, 200, endpoint);
  return response.json();
}

test('Hero endpoint preserves live carousel/category choices, translations and prices', async () => {
  const [listing, hero] = await Promise.all([get('products?limit=100'), get('products/hero')]);
  const full = listing.products;
  assert.deepEqual(hero.products.filter(p => p.images[0]).slice(0, 3).map(p => p.id), full.filter(p => p.images[0]).slice(0, 3).map(p => p.id));
  for (const category of new Set(full.map(p => p.categoryId))) {
    const first = full.find(p => p.categoryId === category);
    const selected = hero.products.find(p => p.categoryId === category);
    assert.equal(selected.id, first.id);
    assert.equal(selected.basePrice, first.basePrice);
    assert.equal(selected.name_ar, first.name_ar);
    const image = full.find(p => p.categoryId === category && p.images[0]);
    assert.equal(hero.products.find(p => p.categoryId === category && p.images[0])?.images[0], image?.images[0]);
  }
});

test('Featured card limit retains the first four default products and live variant prices/stock', async () => {
  const [full, cards] = await Promise.all([get('products/featured'), get('products/featured?limit=4')]);
  assert.deepEqual(cards, full.slice(0, 4));
});

test('Private admin listing remains protected', async () => {
  const response = await fetch(base + '/api/products?admin=1');
  assert.equal(response.status, 403);
});

test('Guest cart add/update/remove uses current variant price without changing inventory', async () => {
  const listing = await get('products?limit=100');
  const product = listing.products.find(p => p.variants?.[0]?.stock >= 2);
  assert.ok(product, 'A stocked local development fixture is required');
  const variant = product.variants[0];
  const sessionId = 'performance-audit-' + randomUUID();
  async function request(endpoint, method, body) {
    const response = await fetch(base + '/api/' + endpoint, { method, headers: { 'x-session-id': sessionId, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    assert.ok(response.ok, `${method} ${endpoint}: ${response.status}`);
    const text = await response.text(); return text ? JSON.parse(text) : null;
  }
  try {
    const added = await request('cart/items', 'POST', { variantId: variant.id, quantity: 1 });
    assert.equal(added.items[0].price, Number(variant.price));
    const updated = await request('cart/items/' + variant.id, 'PATCH', { quantity: 2 });
    assert.equal(updated.items[0].quantity, 2);
    assert.equal(updated.subtotal, Number(variant.price) * 2);
    const removed = await request('cart/items/' + variant.id, 'DELETE');
    assert.equal(removed.items.length, 0);
    const detail = await get('products/' + product.slug);
    assert.equal(detail.variants.find(v => v.id === variant.id).stock, variant.stock);
  } finally { await request('cart', 'DELETE'); }
});
