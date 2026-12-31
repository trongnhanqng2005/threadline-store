# Threadline — Storefront Design System

**Current direction:** Editorial Storefront 2026. The approved prototype uses an ivory background and a serif wordmark.
**Scope:** Home, product listing and product detail. Transactional and administration screens use their existing visual system.

## Public storefront

Home uses a split photo and copy hero at desktop widths. The mobile layout puts the catalog CTA and direct category shortcuts early, followed by new products and a material story. The header keeps product navigation, search, account and cart within reach. The catalog uses a borderless 3:4 product grid with two columns on narrow screens and clear names and prices. Product detail retains its gallery, variant, size, price and stock information.

Public catalog routes opt into the ivory `#F7F5F0` and ink `#171815` palette on their shared layout. Keep flat surfaces, fine rules, a visible focus outline and square geometry. The shared token file scopes the new colors to that layout so neutral tokens still serve transactional and administration screens.

The header and footer wordmark and editorial headings use bundled Lora with Vietnamese glyph and combining-mark coverage. UI text and product prices use system sans-serif, with tabular numerals for amounts.

For the requested demo, use photorealistic synthetic fashion assets generated with ImageGen. Treat them as demo imagery; verified SKU photography is required for production product claims. Product variant swatches display API colors as data. The catalog summary currently has one primary image and a price range, so listing cards must not fabricate variant swatches or make per-product N+1 requests for alternate images.

## Documentation

Catalog links, filter and search URLs, product variants, account navigation and cart actions follow the existing API and business rules. The prototype uses sample product data to demonstrate layout and motion. The application shows catalog and store settings from the API, including loading, empty and error states.

Slice 3 behavior is specified in [Slice 3 — Cart, COD checkout and customer orders](../specs/slice-3-cart-checkout.md). Slice 005 adds PayOS checkout and payment status/history behavior. Checkout and payment views use the existing neutral surfaces. Provider QR/link, expiry/countdown, status, retry/cancel affordances and explicit loading/error/uncertainty states are backed by the API response. Return from PayOS reads current server state.
