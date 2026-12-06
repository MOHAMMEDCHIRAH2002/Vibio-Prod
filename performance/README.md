# Local performance audit tools

These tools do not add application dependencies or change PostgreSQL data. The
cart integration test uses a unique, disposable Redis guest cart and deletes it.
Run them against local development fixtures, with email/order submission tests
excluded. Database scripts refuse non-local DATABASE_URL hosts.

Install optional browser tooling outside the repository:

```powershell
$auditTools = Join-Path $env:TEMP 'vibio-performance-tools'
npm install --prefix "$auditTools" --no-audit --no-fund playwright@1.56.1 lighthouse@12.8.2
```

Build/start the frontend on port 3000 and API on port 3001 in production mode.
Do not benchmark while another build, type check, or browser audit is running.
Warm server image optimization equally before comparing runs. The API's CORS
configuration does not permit arbitrary audit ports.

```powershell
node --test performance/regressions.test.cjs
node --test performance/api-contract.test.cjs
node performance/check-journeys.cjs
node performance/check-font.cjs
node performance/check-responsive-hero.cjs
node performance/measure-api.cjs after
node performance/measure-db.cjs after
node performance/measure-browser.cjs after-production http://localhost:3000 65000

$env:CHROME_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$auditCli = Join-Path $auditTools 'node_modules\lighthouse\cli\index.js'
node "$auditCli" http://localhost:3000 --only-categories=performance --output=json --output-path=performance/results/after-production-lighthouse.json --chrome-flags="--headless --disable-gpu --no-sandbox" --max-wait-for-load=45000 --quiet
```

`measure-api.cjs` records the first request plus seven warm samples; the median
excludes the first request. Response sizes are uncompressed JSON bytes.
`measure-browser.cjs` uses a fresh desktop context, retains the first-visit cookie
banner, records DOMContentLoaded (`loadMs`, a historical field name), first visible
product link readiness, Web Vitals observers and 65 seconds of idle requests, then
times a real click from the homepage to the shop. Product-link readiness is a DOM
proxy: Playwright's visibility check does not establish opacity or viewport
exposure, and the first matching card can be below the fold. It is not a paint
metric; FCP/LCP are measured separately. Its `blockingMs` is accumulated
long-task time above 50 ms over the observation window, **not Lighthouse TBT**.
Desktop observer metrics and Lighthouse's simulated mobile metrics are separate
test profiles. Neither measures field INP.

`measure-db.cjs` uses the installed Prisma client and source services, captures
query events, and runs EXPLAIN ANALYZE on SELECT statements only. Its cache probe
sets/deletes a unique expiring key and reads the existing category cache; it never
flushes Redis. The regression test for reset isolation uses an in-memory fake.

Raw results live in `results/`. Initial exploratory measurements and the final
production-to-production comparison are labeled separately. See
`../PERFORMANCE_AUDIT.md` for results, limitations, and the final validation status.

### Storefront content management

The editor is at `/admin/content/texts` (also linked from the homepage-content
screen and admin sidebar). Search by existing wording or translation key, choose
a section, edit French/Arabic, then publish. Privacy, sales terms and returns
policies support paragraphs separated by newlines. Shared contact details,
opening hours and site images appear under `siteInfo`. Images use the existing
upload service. Reset restores the original default for the selected language.
The editor links to the existing product, category, blog, selection, ritual and
commerce managers; those data sources retain control of their own content.

Deploy `api/prisma/migrations/20261206040000_site_content` with the normal
`prisma migrate deploy` release step before starting the updated API. This
additive migration creates a single content table and preserves existing data.
No production database is used by the tests below.

```powershell
node api/scripts/generate-storefront-catalog.cjs
node --test performance/site-content-resources.test.cjs
node performance/site-content-integration.cjs
```

Regenerate the catalogue when public translation keys change; defaults come
from the existing locale files plus `api/scripts/storefront-extra-fields.json`.
Only edited values are saved. Placeholder variables and field types are
validated server-side, and revisions prevent concurrent edits from overwriting
each other. Storefront overrides use a separate translation namespace so admin
wording remains unchanged. Server content is cached for 30 seconds; authenticated
publication revalidates the Next.js layout. Client-rendered text on an already-open
storefront refreshes within 60 seconds, or on focus/reconnect once stale; a new
visit checks the latest revision immediately. Server-rendered blog text updates
on the next page request. On API outages the storefront
retains the last loaded content or the original defaults.

For browser QA, start the integration fixture with
`$env:VIBIO_QA_KEEP_ALIVE='1'`, point an isolated Next.js server on port 3010 at
the fixture's `base` as `INTERNAL_API_URL`, and use
`NEXTAUTH_SECRET=isolated-browser-qa-secret`. Run
`node performance/site-content-browser.cjs`. It uses disposable admin credentials
and a randomly named local schema. Image upload responses are stubbed; external
Cloudinary storage is not written. Results are recorded in
`results/site-content-validation.json` and `results/site-content-browser.json`.
