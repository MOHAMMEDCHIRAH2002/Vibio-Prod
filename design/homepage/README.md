# Storefront homepage redesign

Implemented on 2026-11-15, using the three screenshots supplied in the request.
The references inform the section sequence, compact category/product cards,
cream surfaces, green buttons, image-led brand/store blocks and newsletter strip.
The supplied palette replaces the homepage presentation only.

## Presentation

- Announcement, navbar, static hero, reassurance strip, Nos univers, Nos coups
  de cœur, L’expérience VIBIO, Notre boutique, newsletter and footer appear in
  that order.
- The desktop hero places existing copy over the image's clear left side.
  Phones stack the copy above the image. Navbar controls adapt to avoid overlap;
  WhatsApp gets a separate row below 1024px.
- Category cards retain every visible category, descriptions, counts and routes.
  Featured cards reuse existing variant-selection, cart and wishlist handlers.
- Brand story copy and pillars are retained. Reviews remain connected within
  the experience group; their existing conditional rendering is preserved.
- Newsletter state, API submission, honeypot and errors retain the existing
  implementation. Footer links and contact information are preserved.
- Existing French and Arabic translation values are unchanged. Only the
  requested new headings/service/WhatsApp labels were added under `homeDesign`.

## Files modified

- `web/app/(storefront)/page.tsx`
- `web/components/home/HeroSection.tsx`
- `web/components/home/CategoriesSection.tsx`
- `web/components/home/FeaturedProducts.tsx`
- `web/components/home/BrandStorySection.tsx`
- `web/components/home/VisitStoreSection.tsx`
- `web/components/home/NewsletterSection.tsx`
- `web/components/layout/Navbar.tsx`
- `web/components/layout/Footer.tsx`
- `web/components/layout/StorefrontLayout.tsx`
- `web/components/shop/ProductCard.tsx`
- `web/lib/i18n/locales/fr.json`
- `web/lib/i18n/locales/ar.json`

## New reusable UI

- `web/components/home/ServiceHighlights.tsx`: compact announcement and
  four-item reassurance presentations.
- `web/components/home/HomeSectionHeading.tsx`: centered section title and
  existing introductory copy.
- `web/components/home/homepage.css`: scoped homepage tokens, layout and responsive
  presentation, imported by the storefront shell.
- Existing `ProductCard` adds an opt-in `presentation="home"`; other routes use
  its default presentation. Homepage price selection retains the previous
  featured-section fallback.

## Asset and content assumptions

- Use the actual supplied files `/HeroStatic.png` and `/ShopSectionIMage.png`.
  The boutique filename's capitalization is intentional for Linux deployment.
- Use the supplied hero image again for the brand-experience visual because
  no separate lifestyle asset was requested.
- Keep the hero's existing live product carousel and category selectors in a
  compact panel beneath its static visual, rather than disconnecting those data
  sources. These are part of the hero, before the reassurance strip.
- Keep current catalog images/text even where local fixtures differ from the
  reference's examples. Store information remains sourced from existing config
  and translations; no business claims or catalog entries were fabricated.
- WhatsApp opens the configured existing `whatsappHref()` destination. No message
  is sent automatically.

## Validation and previews

`performance/check-homepage-design.cjs` checks section order, one H1, live
categories/four featured products, no horizontal overflow or navbar/logo overlap
at 320/390/768/1024/1440px, WhatsApp links, Arabic direction, variant selection,
both asset paths, newsletter UI/request payload and homepage-only theme scoping.
Newsletter is mocked; no subscription/email is sent by this test.

Results: [checks.json](checks.json).
Screenshots: [desktop](1440.png), [tablet](768.png), [mobile](390.png),
[Arabic](rtl.png).
The final phone spacing and copy/image separation were rechecked on the restored
native development server after the production-build checks. Both native servers
remain available on ports 3000 and 3001.

The existing `performance/check-journeys.cjs` also passes all eight checks,
including cart open/close/reopen, actual product search, language switching,
shop/product navigation and unauthenticated checkout/admin redirects.

Frontend production build and its TypeScript validation pass. `npm run lint`
passes with the existing `OrderEditor.tsx:119` dependency warning. Existing
Browserslist, ambiguous duration utility, metadataBase and edge-runtime build
warnings remain. No application dependencies, backend services, authentication
guards, checkout logic, database schema or environment files were changed.

Authenticated account/admin editing, real checkout and live newsletter delivery
were not exercised. Screenshots use the available local catalog fixture.
