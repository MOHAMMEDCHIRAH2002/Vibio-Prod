# VIBIO storefront UI polish

This pass refines the existing storefront. Homepage order, copy, real category/product connections, hero curve, supplied images, routes and editorial geometry are preserved. No backend, database, admin or dependency changes were made for this task.

## Findings and corrections

| Finding | Targeted correction |
| --- | --- |
| At 1024px the desktop search label wrapped, making its button 66px tall rather than 46px. | Keep the existing search control at 46px, prevent icon shrink and truncate its label on one line. |
| Small-screen menu/search/cart targets were 38–40px; the guest account icon inherited a different 48px height. | Align header icon targets to 44px and keep the existing responsive logo/header structure. |
| Wishlist was hidden in the narrow header and had no equivalent mobile-menu shortcut. | Add the existing wishlist link next to the existing language controls in the menu. |
| Menu lacked Escape/outside-click dismissal; same-route desktop links did not explicitly dismiss it. | Add cleaned-up event handlers, Escape focus restoration and close-on-link behavior. Existing category expansion and routes are retained. |
| Menu height used a viewport fraction without accounting for its position. | Bound the existing scroll area to available viewport space and retain its legitimate internal scrolling. |
| Collection-card quick-add depended on hover, making it difficult to discover on touch devices. | Expose the existing control on touch/tablet/mobile and keyboard focus; reserve space below the contained product image. |
| Search modal input could resist shrinking in its narrow flex row. | Add `min-width: 0`, protect the close button from shrink and reuse existing translated accessible labels. |
| Category titles, product cards, forms, newsletter and footer had inconsistent sizing/contrast. | Refine existing styles: aligned title areas, ivory surfaces, green borders/shadows, readable small text, consistent focus states and input treatment. Preserve imagery and editorial section shapes. |
| Reduced-motion handling covered only part of the storefront. | Scope Framer Motion's existing `MotionConfig` and CSS reduced-motion treatment to the storefront layout. |
| Boutique gallery defaults referenced nonexistent `interieur.jpg` and `external.jpg`. | Correct the extensions to the existing `.png` assets. No replacement photography or content changes. |

## Scrollbar investigation

Before editing, all five requested widths had **no horizontal overflow and no nested vertical scroller with the menu closed**. The document was the scrolling element. Mobile/tablet open menus had one legitimate scrolling panel.

The thin document scrollbar came from the existing universal `::-webkit-scrollbar { width: 5px; }` rule in `web/app/globals.css`. The shared storefront stylesheet now restores automatic document scrollbar dimensions only when the storefront is present. It does not hide scrollbars or lock page overflow. Menu/dialog scrolling remains available. A second closed-page scrollbar could not be reproduced, so this report does not claim that one was removed.

## Modified application files

- `web/components/home/homepage.css`: shared, homepage and responsive styling, scoped away from admin.
- `web/components/layout/Navbar.tsx`: targeted menu behavior, accessible relationships and mobile action access.
- `web/components/layout/StorefrontLayout.tsx`: storefront reduced-motion preference.
- `web/components/shop/ProductCard.tsx`: styling hooks only; existing product/cart/wishlist logic retained.
- `web/components/common/SearchModal.tsx`: input sizing and accessible labels.
- `web/lib/storeConfig.ts`: two local gallery image-path corrections only.

No new application components were created.

## Verification

- TypeScript: `npx tsc --noEmit --incremental false` passed.
- Lint: `npm run lint` passed with the existing exhaustive-deps warning in `components/admin/OrderEditor.tsx:119`.
- Existing regression suite: `node --test performance/regressions.test.cjs` passed, 4/4.
- Final production build: `npm run build` passed after the gallery-path correction, including type validation and all 42 static pages.
- Browser harness: `node performance/check-storefront-ui.cjs`, using the previously installed isolated Playwright tooling and local Edge. It requires the native API and frontend on ports 3001/3000. Results and screenshots are written to `%TEMP%/vibio-polish/`.
- Retained evidence: `performance/results/storefront-ui-before.json`, `performance/results/storefront-ui.json` and screenshots in `design/storefront-polish/`. The baseline was captured in dev mode and final QA used a production build; these are geometry/function checks, not comparable loading-time measurements.
- Browser QA: 91/91 checks passed, with zero uncaught JavaScript errors, at 1440, 1024, 768, 390 and 375px. This includes header controls, menu bounds/dismissal/navigation, no horizontal overflow or closed-home nested scroller, touch quick-add, Arabic layout, search, cart drawer, newsletter feedback (intercepted response), submenu expansion/navigation (browser-only tree using existing categories), reduced motion and native scrolling.
- Public routes checked on desktop/mobile: home, shop, category, product detail, search results, cart, about, contact, store, blog, privacy, terms and returns. Wishlist, account and checkout retained their guest login redirects. Authenticated content was not verified.
- A repeat sweep was interrupted by temporary local API unavailability; the subsequent completed 91-check run supersedes it.
- Gallery verification on the final build: `node performance/check-storefront-ui.cjs --gallery-only` passed 9/9 checks. All three gallery images decoded at desktop/mobile sizes, with no image HTTP failures and no horizontal overflow. Results: `performance/results/storefront-gallery.json`.
- Native frontend dev mode was restored at `http://localhost:3000`; both the homepage and local API returned HTTP 200 after restoration.

## Limits and existing issues

- Authenticated account/checkout flows require credentials; no real orders, payments, contact messages or subscriptions are submitted. Newsletter feedback is tested using an intercepted response.
- External map, WhatsApp and payment services were not exercised end to end; their existing links/configuration were retained.
- An existing Unsplash product-image URL returns 404. Product images/content were preserved as requested; this needs a valid asset supplied through the existing content workflow.
- Build output includes existing Browserslist/ambiguous Tailwind duration warnings. Dependencies were not updated for this visual task.
- No performance gains or Lighthouse score changes are claimed; this is a visual/responsive correction pass.
