# Performance audit

Date: 2026-11-14. Scope: existing Next.js 14 storefront/admin, NestJS API,
PostgreSQL/Prisma, Redis/Memurai. No framework upgrades, database migrations,
price/inventory changes, real order submissions or production data changes.

## Measurement conditions

The original application was running with Next/Nest development processes. Initial
exploratory measurements used a production frontend with that development API.
Those results are retained, but are **not** the final production-to-production
comparison. The original backend source was subsequently compiled in an isolated
temporary snapshot and tested in production mode too.

The final comparison uses localhost:3000/3001, the same local database (10
products, 25 variants, 5 categories), Edge headless, identical browser scripts,
and Lighthouse 12.8.2's default simulated mobile performance profile. Browsers use
fresh contexts and retain the first-visit consent banner. Server-side image caches
are warm; browser caches are fresh. Builds/type checks are not run during final
browser measurements. Desktop observer measurements and Lighthouse mobile results
are separate profiles and must not be combined.

This laptop has approximately 8 GB RAM and four logical CPUs. During inspection,
free RAM fell to about 65 MB; another sample was about 126 MB. Lighthouse warns
that the host CPU is slower than its expected calibration. These are local lab
samples with material scheduling/resource variance, not production percentiles
or a guarantee of field performance. Payload sizes, query counts, cache wiring,
and behavior tests provide additional, less timing-sensitive evidence.

## Architecture and data flow

- App Router server layouts wrap client providers for NextAuth, React Query and
  i18next. Interactive storefront sections use React Query and Framer Motion.
- Before: the home server component rendered the section structure; public hero,
  featured products and categories waited for client hydration and API requests.
- After: the original server-shell/client-query rendering strategy is retained.
  Public queries run without waiting for session lookup and use smaller responses.
  Shared category observers use a consistent server snapshot before consuming the
  existing client cache, avoiding mismatches in late-hydrating navbar/footer
  components. Static routes and automatic prefetch are preserved.
- Browser Axios calls use NEXT_PUBLIC_API_URL. Server fetches and NextAuth use
  INTERNAL_API_URL with the existing localhost fallback. Protected API calls keep
  their token/refresh behavior. Public homepage calls no longer wait on session
  lookup.
- Nest services use Prisma for catalog/order reads and transactions. The guest
  cart uses ioredis directly and revalidates live variant prices/stock. Nest's
  metadata/statistics cache now uses a cache-manager 5-compatible Redis store.
- Product detail, checkout/order validation, payment/stock logic, and authentication
  guards retain their existing behavior. Catalog prices are not put in a new
  persistent Next.js or Redis product cache.

## A. Confirmed root causes

| Priority | File / function | Problem and evidence | Impact |
|---|---|---|---|
| P0 | `web/app/globals.css:1`, global Tajawal `@import` | Lighthouse identified an unconditional Google Fonts stylesheet on the render-blocking critical path (about 895–905 ms resource duration in recorded runs), including French pages. | Blocks CSS/rendering on an external request unrelated to the current French text; self-hosted fonts remove that runtime dependency. |
| P0 | Development runtime / host resources | Development compilation/watchers plus very low available RAM; original process commands confirmed dev mode. Cold requests and browser runs varied substantially. | Amplifies compilation, JS execution, image optimization and navigation latency. Benchmark production builds and avoid simultaneous build/browser workloads. |
| P1 | `web/components/home/HeroSection.tsx`, `HeroSection`; `api/src/products/products.service.ts`, `findAll` | Requested page 1 with limit 100, then displayed the first 3 illustrated products and category representatives. Even the 10-row fixture sent 14,059 bytes and executed 6 Prisma queries, including count/category/tags/review-count work the hero does not use. | Extra transfer, parsing, relations and a client-after-hydration data waterfall. |
| P1 | `HeroSection`, `Navbar`, `Footer` category observers | Same query key but `staleTime: 0`, focus refetch and 60-second polling; other observers used different stale times. Final original browser sequence observed 2 category requests. | Avoidable refetches during idle/navigation and inconsistent freshness policy. |
| P1 | `HeroSection`, public data initialization | Hero/category/featured data waits for hydration; public requests also participated in session lookup. Baseline readiness was measured separately from document readiness. | A measurable waterfall, but server prefetch was not automatically better: experiments increased mobile hydration work, so the original rendering strategy was retained with faster public data reads. |
| P1 | `web/lib/api.ts`, request interceptor; `Navbar` overlays | Anonymous public requests could start/wait for NextAuth session lookup. Closed search/cart components were eagerly imported/mounted; cart mounted another `useCart` observer. Baseline production sequence recorded 5 session requests. | Extra requests, hook subscriptions and initial client work unrelated to the public content. |
| P1 | `HeroSection`, responsive trees / desktop artwork motion | Both complete desktop/mobile trees stayed mounted behind CSS visibility rules. Hidden variants still performed React/animation work; the float had no viewport guard. | Unnecessary hidden-tree work on mount/data updates and animation processing when the artwork cannot be seen. Visible designs and animations are retained. |
| P1 | Home/shop `framer-motion` imports; root providers / ScrollProgress | Installed full `motion` factory imports drag/layout feature implementations; inspected homepage/shop components do not use those features. Original first-load estimates: home 265 kB, shop 261 kB. | Avoidable critical JS. Minimal `m` components with the same synchronous `domAnimation` pack reduce estimates to 238 / 231 kB while retaining animation/exit/gesture/viewport features. |
| P2 | `api/src/app.module.ts`, CacheModule factory | Installed cache-manager 5/Nest cache-manager 2 reads `store`; app supplied Keyv-style `stores`. Runtime probe wrote/read a cached object but created **0 Redis keys**, despite Redis PONG. Installed provider implementation confirms fallback to memory. | Redis was not backing category/statistics caching; process-local caches and invalidation were misleadingly presented as Redis caching. This is a correctness/deployment-consistency finding, not proof that Redis is faster than memory in a single process. |
| P2 | `findFeatured`; `FeaturedProducts` | API returned 6 featured fixtures (up to 8), while component sliced to 4. | Unneeded rows and JSON for the homepage. |

### Investigated without speculative changes

- Prisma listing relations are batched, not a query per product. The hero's six
  queries were avoidable work, not a demonstrated N+1 problem.
- Existing indexes cover product category, price, active/created time and
  featured/active reads; variants have a productId index. Read-only EXPLAIN ANALYZE
  results are in `performance/results/*-db.json`. The tiny local fixture does not
  justify new indexes or pool tuning. No schema changes were made.
- `BrandStorySection` and featured-card reveals use bounded transform/opacity
  transitions with `viewport.once`; no evidence justified removing their design
  or converting interactive/i18n components wholesale to Server Components.
- Images already use Next Image, explicit sizes and stable fill containers.
  HeroImg.png is about 897 KB on disk and is served through image optimization;
  external-image latency and optimizer cold starts remain relevant.

## B. Implemented fixes

| Files | Previous behavior | New behavior / reason |
|---|---|---|
| `web/app/layout.tsx`, `web/app/globals.css` | Global remote Tajawal CSS import blocked rendering in both languages. | Same Tajawal family, normal style and 300/400/500/700/800 weights through existing `next/font/google`, local CSS variable for RTL rules, `display: swap`, no eager Arabic preload on French pages. No runtime Google Fonts stylesheet request. |
| `api/src/products/hero-products.ts`, products service/controller; web API/types/HeroSection | Generic limit-100 listing with count and unused relations. | Dedicated `/api/products/hero`: same active/non-deleted newest-100 window, first three illustrated products, first product and first image per category; minimal field/variant selection and response union. Preserves fallback prices, ordering and translations. No product response cache. |
| Products controller/service; `FeaturedProducts`, web API | Default featured response followed by client slice. | Homepage requests `?limit=4`. Default endpoint behavior remains up to 8, optional limit is bounded, all existing card/variant fields remain compatible. |
| `usePublicCategories`; home/navbar/footer/shop | Independently configured category observers and cache timing during hydration. | Shared 5-minute category stale time, no polling/focus refetch for storefront metadata, consistent server snapshots until hydration. Existing rendering strategy, admin policies and invalidation remain. Raw bilingual data is localized per observer. |
| `web/lib/api.ts`; `Navbar` | Public catalog reads could participate in session lookup; closed panels mounted eagerly. | Public homepage/listing calls bypass session lookup. Protected/admin calls retain authentication. Search/cart chunks and hooks load on first open and stay mounted afterward so exit animations/reopening state work. |
| `HeroSection` | Both responsive trees mounted, plus infinite desktop float regardless of visibility. | Matching server/first-client snapshot preserves hydration; afterward only the viewport's tree mounts. Media-query changes swap variants on resize. Float runs only while the hero is in view and respects reduced motion. Visible designs, controls and reveal animations remain. |
| `providers.tsx`, ScrollProgress, Navbar, home animation components, shop page/ProductCard/FilterSidebar | Full feature factory imported on routes that do not use drag/layout animations. | Minimal Framer `m` components and shared `LazyMotion`/`domAnimation`; same transition props, no animation timing rewrite. Full-feature components elsewhere remain supported; no major dependency changes. ScrollProgress has its own matching context because it sits outside Providers. |
| `api/src/common/cache/redis-cache.store.ts`; AppModule | Unused Keyv connection plus silent memory-cache fallback. | Existing ioredis dependency implements cache-manager 5 Store, JSON serialization, millisecond TTL, explicit del, lifecycle cleanup, bounded connection behavior and a `vibio:cache:` namespace. Reset scans/deletes only this namespace, never FLUSHDB or cart keys. Existing category/statistics TTLs and invalidation keys remain. |
| `web/app/register/page.tsx` | Existing useForm hook was below a conditional session-loading return; full lint failed. | Hook is unconditional. Form/redirect behavior unchanged. This was a validation-blocking pre-existing bug, not a claimed speed optimization. |

### Tradeoffs and compatibility

- Server-prefetch/hydration experiments were measured and **not retained**. A
  layout-wide version made static routes dynamic and slowed short-delay navigation;
  explicit prefetch did not recover it consistently. Home-only variants improved
  desktop readiness but increased mobile hydration/style work and TBT. The original
  page/layout rendering is restored, retaining only the endpoint, cache, font and
  deferred-panel improvements. No new API-dependent server rendering is imposed.
- Category observers consume a consistent initial snapshot until each has
  hydrated, then share the same query cache. This addresses late-hydration cache
  races without adding another persistent data cache.
- Build JS estimates and actual transferred bytes are measured separately. Home
  and shop first-load estimates fall by 10.2% and 11.5%; actual script transfer
  before navigation falls by 2.4%, including automatic route prefetch. Some legacy
  full-motion detail/cart/checkout routes gain approximately 4 kB from the shared
  feature context; those interactions remain supported and browser-tested.
- Storefront category metadata can remain fresh in the client for five minutes.
  Existing admin mutations invalidate shared query keys. Product price/stock
  freshness policy was not extended and server-side transactional checks remain.

## C. Performance comparison

| Metric | Before | After | Improvement |
|---|---|---|---|
| Lighthouse Performance (mobile, one run per version) | 60 | 63 | 3 points |
| LCP | 4710 ms | 4537 ms | 3.7% lower |
| FCP | 2182 ms | 1366 ms | 37.4% lower |
| TBT | 852 ms | 866 ms | 1.6% higher (regression in samples) |
| CLS (Lighthouse) | 0.0000 | 0.0000 | Unchanged |
| INP (field) | Not measured | Not measured | Not measured |
| Initial loading: catalog DOM readiness, desktop median of 3 | 2503 ms | 1973 ms | 21.2% lower |
| DOMContentLoaded, desktop median of 3 | 981 ms | 702 ms | 28.4% lower |
| Navigation: home to shop, desktop median of 3 | 1540 ms | 2506 ms | 62.7% higher (regression in samples) |
| API response: legacy hero listing / new hero endpoint, warm median of 7 | 24.79 ms | 10.17 ms | 59.0% lower |
| Hero JSON payload | 14,059 B | 3,785 B | 73.1% lower |
| Hero Prisma queries | 6 | 2 | 66.7% lower |
| Featured homepage JSON payload | 9,592 B | 6,753 B | 29.6% lower |
| Actual script transfer before navigation, desktop median of 3 | 341,693 B | 333,446 B | 2.4% lower |
| Browser API requests over 3-second idle + navigation, median of 3 | 11 | 9 | 18.2% lower |
| Next build home first-load JS estimate | 265 kB | 238 kB | 10.2% lower |
| Next build shop first-load JS estimate | 261 kB | 231 kB | 11.5% lower |

The desktop table uses three fresh-browser **warm-server** samples per version, with the same 1440×1000 viewport, 3-second idle and click sequence. Catalog readiness is a DOM proxy (a product link with a nonzero layout box), not proof of painting/viewport exposure; FCP/LCP measure paints separately. Navigation includes waiting for a shop product link. The first-visit consent banner is retained.

Catalog-readiness ranges: before **1587–2666 ms**, after **1368–2122 ms**. Navigation ranges: before **1245–1832 ms**, after **1027–4260 ms**. Do not treat small differences or overlapping ranges as statistically established gains.

Lighthouse CPU benchmark indices were **868 before / 1114 after**. Both use the same nominal mobile throttling configuration, but host throughput is not constant. Single Lighthouse differences are observations, not a controlled estimate of code-only effect. Production exploratory scores vary materially across runs; earlier cold-process/mixed-mode gains are not substituted for this final comparison.

In several desktop traces the LCP candidate is the consent-dialog paragraph, rather than a product image. A faster hero API therefore cannot be assumed to explain every LCP change.

The final backend also retains the legacy listing endpoint. A paired comparison inside that same production process measured **22.03 ms** for its legacy listing versus **10.17 ms** for the hero projection. The deterministic reductions are **73.1% JSON bytes** and **6 → 2 Prisma queries**; price/selection compatibility tests passed.

The API medians exclude the first of eight sequential requests. Original endpoints remain compatible. SQL plans on this fixture take fractions of a millisecond; the report does not attribute ORM/HTTP time entirely to PostgreSQL.

Evidence: `performance/results/before-final-lighthouse.json`, `after-final-lighthouse.json`, `before-sample-*-browser-desktop.json`, `after-final-csr-sample-*-browser-desktop.json`, `before-production-api.json`, `after-api.json`, and `before-db.json` / `after-db.json`. The 65-second idle traces and intermediate layout/prefetch/pre-font experiments are retained under their separate phase names; they are not mixed into the median table.

## D. Validation

| Check | Result |
|---|---|
| Frontend `tsc --noEmit --incremental false` | Passed on final source. |
| Backend `tsc --noEmit --incremental false` | Passed on final source. |
| Frontend `npm run build` | Passed, including type validation; original static route generation/rendering strategy preserved. |
| Backend `npm run build` | Passed. Initial attempts encountered the running Windows Prisma DLL lock; stopping the API watcher resolved it, without changing Prisma/schema versions. |
| Frontend `npm run lint` | Passed; one pre-existing exhaustive-deps warning in `components/admin/OrderEditor.tsx:119` remains. Registration hook-order error was fixed. |
| Existing backend `npm test -- --runInBand` | Could not run: Jest executable is not installed. Not counted as passed. |
| Existing backend `npm run lint -- --no-fix` | Could not run: ESLint executable is not installed. No autofixes applied. Not counted as passed. |
| Native Node regression + live API tests | **8/8 passed** using `node --test performance/regressions.test.cjs performance/api-contract.test.cjs`. |
| Playwright browser journeys | **8/8 passed**, including section reveal and scroll-progress checks; no page JavaScript/hydration errors. Results: `performance/results/journeys.json`. |
| Responsive hero | Desktop → mobile → desktop resize passed; only one active tree remains mounted, no hydration errors. Results: `performance/results/responsive-hero.json`. |
| Arabic font | Browser confirmed Tajawal actually loaded after RTL switching, with zero Google Fonts stylesheet requests. Results: `performance/results/font-check.json`. |
| Redis integration | PONG; real namespaced key, **1497 ms** remaining on a 1500 ms probe; expiry verified. Independent process read all **5** categories written by running API; category TTL approximately **600 seconds**, matching existing policy. |
| PostgreSQL EXPLAIN ANALYZE | Read-only SELECT plans captured; final hero SELECT execution approximately **0.118 ms**, legacy listing SELECT **0.099 ms**, featured SELECT **0.237 ms** on 10 products. Network/ORM/serialization costs dominate these tiny-fixture SQL execution times. |
| Whitespace/diff checks | `git diff --check` passed. Existing unrelated staged Docker/migration changes preserved. |

The browser journeys verify rendered catalog/category content; lazy cart open,
close and reopen; actual search request; French/Arabic direction and product
content; shop-to-product navigation; checkout/admin unauthenticated redirects;
and registration after session loading. API tests compare legacy/new selections,
translations, prices and variant stock, preserve the default featured API response,
check admin rejection, and exercise an isolated guest cart with cleanup.

A broader journey caught a category hydration timing mismatch (also reproduced
in an original-source repeat). It was fixed with consistent server snapshots for
shared observers. A product navigation test
also initially hit the card's quick-add button; targeting its title corrected
the harness. Neither failure is silently counted as a passing initial run.

Screenshots of final desktop content were visually inspected against the
baseline. Layout, branding, text, product/category choices and consent dialog
are preserved; the floating artwork naturally differs by animation frame.
The performance runs retain a pre-existing resource 404 (favicon); no page script
errors or failed network requests were recorded in the final performance trace.

Authenticated login/refresh, payment completion, real order creation, external
notifications, authenticated admin editing and field INP are **not tested**.
No dedicated authenticated account/provider sandbox was supplied. The audit does
not submit real orders or send configured emails/WhatsApp messages. These limits
remain relevant even though guards and guest-cart behavior passed.

## E. Remaining recommendations

- Navigation remains unresolved: the final median increased from 1540 to 2506 ms,
  with a wide 1027–4260 ms range. Static rendering and automatic prefetch are
  preserved; this run does not establish the causal contribution of host load,
  click/scroll stabilization, route loading or React rendering. Capture a focused
  navigation trace on a quiet host before claiming a navigation improvement.

- Re-run multi-sample mobile/desktop Lighthouse on a quiet machine and on the
  deployment target. Host CPU warnings, memory pressure and changing external
  images make single local runs noisy. Use field data to assess INP and p75 LCP.
- Home first-load JavaScript remains approximately 238 kB by Next's estimate;
  the admin dashboard is approximately 299 kB, including a 111 kB route chunk.
  Investigate route-specific bundle attribution before further splitting chart,
  animation or translation code; no blanket dependency removal is justified here.
- Install/configure the missing backend test/lint tools in a dedicated follow-up
  before relying on its existing `npm test` and `npm run lint` scripts in CI.
- Use a dedicated authenticated test account and non-delivering notification/payment
  providers for full login/checkout/order integration tests. The current local API
  has real provider configuration, so this audit does not send orders or emails.
- API `start:prod` currently points at `dist/main`, while the existing TypeScript
  configuration emits `dist/src/main.js`. Audit production runs used that actual
  emitted path. Correct this start-script/config mismatch before deployment.

After benchmarking, the original native Next/Nest development watchers were
restored on ports 3000 and 3001. Development timings should not be compared
directly with the production measurements above.

Reproduction commands and metric definitions: `performance/README.md`.
