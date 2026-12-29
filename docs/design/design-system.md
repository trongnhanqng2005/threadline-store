# Threadline — Storefront Design System

**Current direction:** V2 redesign approved
**Gate:** Independent visual review passed; implementation may proceed within documented API and open-question constraints.
**Scope:** Home, product listing, product detail, and the Slice 3 cart, checkout and customer-order pages.

## Source of truth

- [V2 master system](../../design-system/threadline-store/MASTER.md)
- [Home override](../../design-system/threadline-store/pages/home.md)
- [Products override](../../design-system/threadline-store/pages/products.md)
- [Product detail override](../../design-system/threadline-store/pages/product-detail.md)
- [Cart override](../../design-system/threadline-store/pages/cart.md)
- [Checkout override](../../design-system/threadline-store/pages/checkout.md)
- [Customer orders override](../../design-system/threadline-store/pages/orders.md)
- [Static V2 preview](../../design-system/threadline-store/preview.html)

Page overrides inherit the master and define only their page-specific layout and behavior. This V2 direction replaces the prior cream/navy/rust palette and illustrated garment art direction.

## V2 summary

The user-confirmed direction is 70% quiet luxury/minimalist editorial, 20% bento grid limited to home categories/lookbook, and 10% material storytelling/clean DTC. Use a monochrome UI based on #FFFFFF, #F5F5F3, and #111111; 0–2px corners; 1px hairlines; and flat surfaces.

Editorial headings use bundled Lora with Vietnamese glyph and combining-mark coverage. Product card and detail prices use the primary system sans-serif with tabular numerals. See the [typography rules](../../design-system/threadline-store/MASTER.md#3-typography).

For the requested demo, use photorealistic synthetic fashion assets generated with ImageGen. Treat them as demo imagery; verified SKU photography is required for production product claims. Product variant swatches display API colors as data. The catalog summary currently has one primary image and a price range, so listing cards must not fabricate variant swatches or make per-product N+1 requests for alternate images.

## Documentation

The design system defines visual and interaction rules only. Existing API and business behavior remain authoritative. The master contains token layers, contrast evidence, typography, responsive rules, component states, CLI recommendation reconciliation, confirmed decisions, proposals, and open questions.

Slice 3 behavior is specified in [Slice 3 — Cart, COD checkout and customer orders](../specs/slice-3-cart-checkout.md). Its page overrides inherit the master; they add interaction checks without replacing the approved visual direction.
