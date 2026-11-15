# VIBIO — Catalogue Excel

## Client workflow

Open **Admin → Produits → Catalogue Excel** (`/admin/products/catalogue`).

1. Download **Modèle catalogue .xlsx** for new products, or export the current catalogue/stock for updates.
2. Keep the column headers. Each row represents **one variant**, with its own SKU, price and stock. Repeat the same product information on its variant rows.
3. Choose **Catalogue complet** or **Stock et prix uniquement**, upload the workbook, then select **Vérifier et prévisualiser**.
4. Review product counts, affected Excel rows, errors and proposed stock/price changes. Preview does not change the database or upload images.
5. Tick the confirmation checkbox and confirm. Download the resulting JSON report if needed. Products with validation errors are excluded in their entirety; other products can succeed independently.

The downloadable files are real Excel workbooks:

- [VIBIO_Catalogue_Template.xlsx](web/public/templates/VIBIO_Catalogue_Template.xlsx)
- [VIBIO_Stock_Update_Template.xlsx](web/public/templates/VIBIO_Stock_Update_Template.xlsx)

Each contains a blank `Catalogue` or `Stock` worksheet, an `Instructions` worksheet and a separate `Exemples` worksheet. Example rows are **never imported automatically**. Adapt/copy them into the data worksheet. API-generated templates use the same generator as these checked-in files.

## Supported data and matching

- Product identifiers, slug, name/description/short description and Arabic translations, primary category, images, tags, base/compare prices, active/featured flags, weight and SEO fields/translations.
- Variant identifiers, SKU, attribute name/value and Arabic translations, selling price and stock. The existing schema supports one name/value attribute pair per variant and one category per product; the import does not invent extra database fields or multiple product-category links.
- Product ID, Variant ID, exact case-sensitive SKU and unique product slug resolve existing records. Conflicting identifiers, duplicate variant targets, unknown IDs and soft-deleted products are errors. Existing SKU renames are not performed through imports.
- A name-derived slug is a creation default, not an implicit match to another product. If that generated URL is already taken and no existing SKU/ID or explicit Product Slug identifies the product, preview asks for an explicit identifier instead of silently merging records.
- New variants require a text SKU and a price; new products also require name and description. Slug defaults to a normalized product name if omitted. Missing new variant labels default to `Format`/`Standard`; missing new stock defaults to zero.
- Keep exported Product ID/Variant ID values when editing exports. This also supports existing variants without a SKU. Re-previewing the same unchanged workbook produces unchanged/skipped results, without duplicate products, variants, tags or categories.

## Non-destructive rules

- **Blank cells preserve existing values.** Numeric `0` sets stock to zero. There is no implicit clear/delete syntax. Images, tags and categories are preserved when their cells are blank.
- A populated image/tag list replaces that product's list/associations. It does not delete image assets or shared tags. Variants missing from the file are retained.
- Stock mode accepts an exported full catalogue or the stock template. Only stock, variant price and product compare price can change. All other fields are ignored, including images and category creation.
- Selling prices must be positive, with at most two decimal places. Stock must be a nonnegative integer. When variant prices change, product base price is recalculated from the cheapest retained variant, matching the existing product-update pricing rule.
- `Categorie (chemin)` uses `Parent > Sous-categorie`. Missing hierarchy nodes are created inside the product transaction. Existing category IDs/slugs and slug aliases are respected. To move a product by entering a different path, clear its exported Category ID/Slug first. Category names must be unambiguous within a parent.
- Tags accept JSON objects (`name`, `slug`, optional `name_ar`) or names separated by `|`. Existing shared tags are connected rather than renamed globally.
- Exports read actual PostgreSQL product/variant records in a consistent transaction, including inactive but non-deleted products. Redis is not the stock source. Order records and variant IDs are retained.

## Images and storage

Use an array of URLs in `Images (URLs JSON)`, or URLs separated by `|`. Existing public `/...` paths and HTTPS URLs on the storefront's supported image hosts are retained.

Other HTTP(S) image URLs are copied using the existing Cloudinary upload service **only after confirmation**. The existing `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` configuration is required for those transfers. The API does not fetch arbitrary remote URLs itself. Cloudinary accepts the supported raster image formats; malformed/unsupported or inaccessible images fail the product without changing its database records.

Imported assets use deterministic URL-derived Cloudinary public IDs with `overwrite: false`, so reimports reuse assets and never overwrite/delete existing images. If a later database transaction fails after a successful transfer, that newly uploaded cloud asset may remain unreferenced; it is not deleted automatically because it may be shared by another import. Use a new/versioned source URL when deliberately replacing the content behind an unchanged external URL.

## Confirmation and concurrency

The preview token is HMAC-signed with the existing backend JWT secret, bound to the admin, exact workbook, selected mode and planned database state, and expires in 15 minutes. Import reparses and revalidates the file; client-supplied preview changes are never trusted.

If the catalogue changes after preview, confirmation returns a conflict and requests a new preview. Each valid product is then applied in a serializable transaction with current product/variant row locks and a fresh fingerprint check. A sale or another stock edit cannot silently be overwritten between validation and commit. Failed products roll back their database/category changes; successful independent products remain imported. Normal product/category cache invalidation follows committed changes.

## API

All endpoints use the existing `AdminGuard` (JWT authentication and ADMIN role):

| Endpoint | Purpose |
| --- | --- |
| `GET /api/admin/catalogue/template?mode=catalogue\|stock` | Download template |
| `GET /api/admin/catalogue/export?mode=catalogue\|stock` | Download actual database catalogue/stock |
| `POST /api/admin/catalogue/preview` | Multipart `file`, `mode`; returns preview and signed token |
| `POST /api/admin/catalogue/import` | Same multipart `file`, `mode`, plus preview `token` |

Imports allow `.xlsx` files up to 10 MiB / 10,000 data rows per file. Split larger catalogues into import batches. Workbook headers are validated; formulas, macros, encrypted/corrupt archives and merged data cells are rejected. Decompressed ZIP content is bounded before ExcelJS parses it. SKU columns are formatted as text to preserve leading zeros.

## Implementation files

- `api/src/products/catalogue/catalogue-workbook.ts`: parsing, validation, export/template structure and instructions.
- `api/src/products/catalogue/catalogue.service.ts`: matching, preview/signatures, transactional updates and DB export.
- `api/src/products/catalogue/catalogue.controller.ts`: guarded multipart/download endpoints.
- `api/src/products/products.module.ts`: registers the feature in the existing product module.
- `api/src/products/products.service.ts`: exposes existing cache invalidation for catalogue commits.
- `api/src/upload/upload.service.ts`: deterministic catalogue URL upload through existing Cloudinary storage.
- `api/package.json`, `api/package-lock.json`: ExcelJS dependency only; no frontend dependency or schema migration.
- `web/app/admin/products/catalogue/page.tsx`: existing admin design, downloads, preview, confirmation and report.
- `web/app/admin/products/page.tsx`: catalogue entry link.
- `web/lib/catalogue.ts`: existing authenticated Axios client and binary/multipart helpers.
- `web/lib/i18n/locales/{fr,ar}.json`: feature translations.
- `web/public/templates/*.xlsx`: real downloadable templates.
- `api/scripts/generate-catalogue-templates.cjs`, `api/scripts/test-catalogue.cjs`, `performance/check-catalogue-browser.cjs`: generation and isolated verification.

## Verification

Backend type check and `npx nest build` passed. Frontend TypeScript and lint passed (one existing admin order-editor hook warning). The existing regression suite passed 4/4.

The integration test uses a **separate local PostgreSQL cluster**, bound to `127.0.0.1:55439`, with database `vibio_catalogue_test`. Its connection string is explicit in the test and never comes from the application's DATABASE_URL. No existing catalogue or production database is connected by these tests.

- `node api/scripts/test-catalogue.cjs --reset --serve`: 20/20 integration checks passed, covering import → export → edit → reimport, duplicates, name/slug collision protection, blank cells, both stock races, rollback, Arabic data, authorization, token expiry/user binding and templates. `--reset` only truncates the explicitly isolated test database. `--serve` retains port 3005 for browser QA.
- Cloudinary transfers are mocked in integration tests; live cloud uploads are not performed.
- `node api/scripts/generate-catalogue-templates.cjs`: regenerates static files after a backend build.
- API ESLint is not configured: the existing API package has a lint script but no ESLint configuration. No unrelated lint setup or framework upgrade was introduced.
- Production frontend build passed (43 generated pages, including the new catalogue route). An initial Windows packaging file lock cleared on retry.
- Browser QA passed 13/13 checks against the isolated API: both real template downloads, catalogue/stock exports, preview and confirmation gating, import report, updated stock/price in subsequent export, unchanged reimport, duplicate validation, mobile overflow, Arabic/RTL and no uncaught JavaScript errors. Desktop/mobile screenshots are in `design/catalogue/`.

Results are saved under `performance/results/catalogue-*.json`. Browser QA routes all API requests to the isolated API or local test responses; it uses a temporary browser-only admin session, not a production account.

The test API and isolated PostgreSQL cluster were stopped after verification. The native frontend was restored in dev mode on port 3000; the homepage and checked-in template returned HTTP 200. The existing native API exposes the new protected endpoint (401 without authentication). To rerun the integration suite, start an isolated PostgreSQL cluster on the test port and initialize the current Prisma schema in `vibio_catalogue_test` first; never point these tests at an existing catalogue database.
