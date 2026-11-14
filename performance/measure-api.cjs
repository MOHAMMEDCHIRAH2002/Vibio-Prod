// Read-only public endpoint benchmark. Run: node performance/measure-api.cjs before|after [baseURL]
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

async function main() {
  const phase = process.argv[2] || 'before';
  const baseURL = process.argv[3] || 'http://localhost:3001';
  if (!['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname)) throw new Error('Local audit only');
  const endpoints = ['/api/categories', '/api/products?page=1&limit=100', '/api/products/featured', '/api/products?page=1&limit=12'];
  if (phase === 'after') endpoints.push('/api/products/hero', '/api/products/featured?limit=4');
  const results = {};
  for (const endpoint of endpoints) {
    const samples = [];
    let bytes, count;
    for (let i = 0; i < 8; i++) {
      const start = performance.now();
      const response = await fetch(baseURL + endpoint, { signal: AbortSignal.timeout(30000) });
      const text = await response.text();
      if (!response.ok) throw new Error(`${endpoint}: HTTP ${response.status}`);
      samples.push(performance.now() - start);
      bytes = Buffer.byteLength(text);
      const data = JSON.parse(text);
      count = Array.isArray(data) ? data.length : data.products?.length ?? data.carouselProducts?.length;
    }
    const sorted = samples.slice(1).sort((a, b) => a - b);
    results[endpoint] = { firstMs: +samples[0].toFixed(2), medianMs: +sorted[3].toFixed(2), minMs: +sorted[0].toFixed(2), maxMs: +sorted[6].toFixed(2), bytes, count, samplesMs: samples.map(n => +n.toFixed(2)) };
    console.log(endpoint, results[endpoint]);
  }
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${phase}-api.json`), JSON.stringify({ baseURL, measuredAt: new Date().toISOString(), results }, null, 2));
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
