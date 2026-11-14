// Isolated audit tooling lives in %TEMP%/vibio-performance-tools, never in app dependencies.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { chromium } = require(path.join(process.env.TEMP, 'vibio-performance-tools/node_modules/playwright'));

async function main() {
  const phase = process.argv[2] || 'before';
  const baseURL = process.argv[3] || 'http://localhost:3000';
  const idleMs = Number(process.argv[4] || 3000);
  const mobile = process.argv.includes('--mobile');
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const errors = [], requests = [], failures = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (r.url().includes('/api/')) requests.push(new URL(r.url()).pathname + new URL(r.url()).search); });
    page.on('requestfailed', r => failures.push({ url: r.url(), error: r.failure()?.errorText }));
    await page.addInitScript(() => {
      window.__perf = { lcp: null, cls: 0, blockingMs: 0, longTasks: 0 };
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.__perf.lcp = { ms: e.startTime, element: e.element?.tagName, text: e.element?.textContent?.slice(0, 80), image: e.url }; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver(list => { for (const e of list.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver(list => { for (const e of list.getEntries()) { window.__perf.blockingMs += Math.max(0, e.duration - 50); window.__perf.longTasks++; } }).observe({ type: 'longtask', buffered: true });
    });
    const start = performance.now();
    const response = await page.goto(baseURL, { waitUntil: 'domcontentloaded', timeout: 120000 });
    if (response.status() !== 200) throw new Error('Homepage HTTP ' + response.status());
    const loadMs = performance.now() - start;
    await page.locator('main a[href^="/products/"]:visible').first().waitFor({ timeout: 60000 });
    const productsVisibleMs = performance.now() - start;
    await page.waitForTimeout(idleMs);
    const metrics = await page.evaluate(() => ({ ...window.__perf, paints: performance.getEntriesByType('paint').map(p => ({ name: p.name, ms: p.startTime })), navigation: performance.getEntriesByType('navigation')[0].toJSON(), resources: performance.getEntriesByType('resource').map(r => ({ name: r.name, initiatorType: r.initiatorType, duration: r.duration, encodedBodySize: r.encodedBodySize, transferSize: r.transferSize })), images: Array.from(document.images).filter(i => i.getBoundingClientRect().width > 0).slice(0, 6).map(i => ({ src: i.currentSrc, complete: i.complete, naturalWidth: i.naturalWidth })) }));
    const dir = path.join(__dirname, 'results'); fs.mkdirSync(dir, { recursive: true });
    await page.screenshot({ path: path.join(process.env.TEMP, `vibio-${phase}-${mobile ? 'mobile' : 'desktop'}.png`) });
    const navigationStart = performance.now();
    await page.locator('main a[href="/shop"]:visible').first().click();
    await page.waitForURL('**/shop', { timeout: 60000 });
    await page.locator('main a[href^="/products/"]:visible').first().waitFor({ timeout: 60000 });
    const navigationMs = performance.now() - navigationStart;
    const result = { measuredAt: new Date().toISOString(), baseURL, mobile, loadMs, productsVisibleMs, navigationMs, metrics, requests, failures, errors };
    fs.writeFileSync(path.join(dir, `${phase}-browser-${mobile ? 'mobile' : 'desktop'}.json`), JSON.stringify(result, null, 2));
    console.log(JSON.stringify({ loadMs, productsVisibleMs, navigationMs, lcp: metrics.lcp, cls: metrics.cls, blockingMs: metrics.blockingMs, requests, errors, failures }, null, 2));
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
