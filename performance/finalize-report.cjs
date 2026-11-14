const fs = require('node:fs');
const path = require('node:path');
const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'results', name + '.json'), 'utf8'));
const before = [1, 2, 3].map(i => read(`before-sample-${i}-browser-desktop`));
const after = [1, 2, 3].map(i => read(`after-final-csr-sample-${i}-browser-desktop`));
const lhBefore = read('before-final-lighthouse');
const lhAfter = read('after-final-lighthouse');
const apiBefore = read('before-production-api').results;
const apiAfter = read('after-api').results;
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const med = (runs, fn) => median(runs.map(fn));
const change = (b, a) => b === a ? 'Unchanged' : `${(Math.abs(b - a) / b * 100).toFixed(1)}% ${a < b ? 'lower' : 'higher (regression in samples)'}`;
const ms = n => `${n.toFixed(0)} ms`;
const bytes = n => `${n.toLocaleString('en-US')} B`;
const js = r => r.metrics.resources.filter(x => x.initiatorType === 'script').reduce((sum, x) => sum + x.encodedBodySize, 0);
const rows = [];
const row = (name, b, a, format = ms) => rows.push(`| ${name} | ${format(b)} | ${format(a)} | ${change(b, a)} |`);
const scores = [Math.round(lhBefore.categories.performance.score * 100), Math.round(lhAfter.categories.performance.score * 100)];
rows.push(`| Lighthouse Performance (mobile, one run per version) | ${scores[0]} | ${scores[1]} | ${(scores[1] - scores[0]).toFixed(0)} points |`);
for (const [label, key] of [['LCP', 'largest-contentful-paint'], ['FCP', 'first-contentful-paint'], ['TBT', 'total-blocking-time']]) row(label, lhBefore.audits[key].numericValue, lhAfter.audits[key].numericValue);
row('CLS (Lighthouse)', lhBefore.audits['cumulative-layout-shift'].numericValue, lhAfter.audits['cumulative-layout-shift'].numericValue, n => n.toFixed(4));
rows.push('| INP (field) | Not measured | Not measured | Not measured |');
row('Initial loading: catalog DOM readiness, desktop median of 3', med(before, r => r.productsVisibleMs), med(after, r => r.productsVisibleMs));
row('DOMContentLoaded, desktop median of 3', med(before, r => r.loadMs), med(after, r => r.loadMs));
row('Navigation: home to shop, desktop median of 3', med(before, r => r.navigationMs), med(after, r => r.navigationMs));
row('API response: legacy hero listing / new hero endpoint, warm median of 7', apiBefore['/api/products?page=1&limit=100'].medianMs, apiAfter['/api/products/hero'].medianMs, n => `${n.toFixed(2)} ms`);
row('Hero JSON payload', 14059, 3785, bytes);
row('Hero Prisma queries', 6, 2, String);
row('Featured homepage JSON payload', 9592, 6753, bytes);
row('Actual script transfer before navigation, desktop median of 3', med(before, js), med(after, js), bytes);
row('Browser API requests over 3-second idle + navigation, median of 3', med(before, r => r.requests.length), med(after, r => r.requests.length), String);
rows.push('| Next build home first-load JS estimate | 265 kB | 238 kB | 10.2% lower |');
rows.push('| Next build shop first-load JS estimate | 261 kB | 231 kB | 11.5% lower |');
const ranges = (runs, key) => `${Math.min(...runs.map(r => r[key])).toFixed(0)}–${Math.max(...runs.map(r => r[key])).toFixed(0)} ms`;
const comparison = [
  '| Metric | Before | After | Improvement |', '|---|---|---|---|', ...rows, '',
  'The desktop table uses three fresh-browser **warm-server** samples per version, with the same 1440×1000 viewport, 3-second idle and click sequence. Catalog readiness is a DOM proxy (a product link with a nonzero layout box), not proof of painting/viewport exposure; FCP/LCP measure paints separately. Navigation includes waiting for a shop product link. The first-visit consent banner is retained.', '',
  `Catalog-readiness ranges: before **${ranges(before, 'productsVisibleMs')}**, after **${ranges(after, 'productsVisibleMs')}**. Navigation ranges: before **${ranges(before, 'navigationMs')}**, after **${ranges(after, 'navigationMs')}**. Do not treat small differences or overlapping ranges as statistically established gains.`, '',
  `Lighthouse CPU benchmark indices were **${lhBefore.environment.benchmarkIndex} before / ${lhAfter.environment.benchmarkIndex} after**. Both use the same nominal mobile throttling configuration, but host throughput is not constant. Single Lighthouse differences are observations, not a controlled estimate of code-only effect. Production exploratory scores vary materially across runs; earlier cold-process/mixed-mode gains are not substituted for this final comparison.`, '',
  'In several desktop traces the LCP candidate is the consent-dialog paragraph, rather than a product image. A faster hero API therefore cannot be assumed to explain every LCP change.', '',
  `The final backend also retains the legacy listing endpoint. A paired comparison inside that same production process measured **${apiAfter['/api/products?page=1&limit=100'].medianMs.toFixed(2)} ms** for its legacy listing versus **${apiAfter['/api/products/hero'].medianMs.toFixed(2)} ms** for the hero projection. The deterministic reductions are **73.1% JSON bytes** and **6 → 2 Prisma queries**; price/selection compatibility tests passed.`, '',
  'The API medians exclude the first of eight sequential requests. Original endpoints remain compatible. SQL plans on this fixture take fractions of a millisecond; the report does not attribute ORM/HTTP time entirely to PostgreSQL.', '',
  'Evidence: `performance/results/before-final-lighthouse.json`, `after-final-lighthouse.json`, `before-sample-*-browser-desktop.json`, `after-final-csr-sample-*-browser-desktop.json`, `before-production-api.json`, `after-api.json`, and `before-db.json` / `after-db.json`. The 65-second idle traces and intermediate layout/prefetch/pre-font experiments are retained under their separate phase names; they are not mixed into the median table.',
].join('\n');
const reportPath = path.join(__dirname, '..', 'PERFORMANCE_AUDIT.md');
let report = fs.readFileSync(reportPath, 'utf8');
report = report.replace(/(## C\. Performance comparison\n)[\s\S]*?(?=\n## D\. Validation)/, '$1\n' + comparison + '\n');
fs.writeFileSync(reportPath, report);
const summary = { lighthouse: { before: scores[0], after: scores[1] }, catalogMedianMs: [med(before, r => r.productsVisibleMs), med(after, r => r.productsVisibleMs)], navigationMedianMs: [med(before, r => r.navigationMs), med(after, r => r.navigationMs)], jsBytes: [med(before, js), med(after, js)] };
fs.writeFileSync(path.join(__dirname, 'results', 'summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
