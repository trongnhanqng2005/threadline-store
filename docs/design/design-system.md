# Threadline — Storefront Design System

**Current direction:** V2 redesign approved
**Gate:** Independent visual review passed; implementation may proceed within documented API and open-question constraints.
**Scope:** Home, product listing, product detail, and cart, checkout, order, and payment pages.

## V2 summary

The V2 master and page-specific overrides are maintained as local design references. Page overrides inherit the master and define only their page-specific layout and behavior. This V2 direction replaces the prior cream/navy/rust palette and illustrated garment art direction.

The user-confirmed direction is 70% quiet luxury/minimalist editorial, 20% bento grid limited to home categories/lookbook, and 10% material storytelling/clean DTC. Use a monochrome UI based on #FFFFFF, #F5F5F3, and #111111; 0–2px corners; 1px hairlines; and flat surfaces.

Editorial headings use bundled Lora with Vietnamese glyph and combining-mark coverage. Product card and detail prices use the primary system sans-serif with tabular numerals.

For the requested demo, use photorealistic synthetic fashion assets generated with ImageGen. Treat them as demo imagery; verified SKU photography is required for production product claims. Product variant swatches display API colors as data. The catalog summary currently has one primary image and a price range, so listing cards must not fabricate variant swatches or make per-product N+1 requests for alternate images.

## Documentation

The design system defines visual and interaction rules only. Existing API and business behavior remain authoritative. The master contains token layers, contrast evidence, typography, responsive rules, component states, CLI recommendation reconciliation, confirmed decisions, proposals, and open questions.

Slice 3 behavior is specified in [Slice 3 — Cart, COD checkout and customer orders](../specs/slice-3-cart-checkout.md). Slice 005 adds PayOS checkout and payment status/history behavior. Checkout and payment views remain transactional and inherit the approved master direction; show provider QR/link, expiry/countdown, status, retry/cancel affordances and explicit loading/error/uncertainty states only when backed by the API response. Return from PayOS reads current server state; it never displays success from URL parameters. Page overrides inherit the master and do not replace the approved visual direction.
