// Regenerate after adding/removing public translation keys. Existing saved overrides
// remain separate from these defaults. Run from anywhere with Node.js.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const fr = require(path.join(root, 'web/lib/i18n/locales/fr.json'));
const ar = require(path.join(root, 'web/lib/i18n/locales/ar.json'));
const extras = require('./storefront-extra-fields.json');
const excluded = new Set([
  'admin',
  'adminOrderForm',
  'adminProductForm',
  'homepageAdmin',
  'catalogue',
  'submissions',
  'promo',
  'siteContentAdmin',
  'curations',
]);
function flatten(value, prefix = '', out = {}) {
  for (const [key, item] of Object.entries(value)) {
    const name = prefix ? `${prefix}.${key}` : key;
    if (typeof item === 'string') out[name] = item;
    else if (item && typeof item === 'object') flatten(item, name, out);
  }
  return out;
}
const french = flatten(fr),
  arabic = flatten(ar);
const entries = Object.entries(french)
  .filter(
    ([key]) =>
      !excluded.has(key.split('.')[0]) || key === 'curations.recommended',
  )
  .map(([key, value]) => ({ key, fr: value, ar: arabic[key] ?? value }));
const existing = new Set(entries.map((entry) => entry.key));
const additional = extras.filter((entry) => !existing.has(entry.key));
fs.writeFileSync(
  path.join(root, 'api/src/content/storefront-catalog.json'),
  JSON.stringify([...entries, ...additional], null, 2) + '\n',
);
console.log(
  `Generated ${entries.length + additional.length} storefront fields`,
);
