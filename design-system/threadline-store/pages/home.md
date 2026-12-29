# Home — Page Override

**Inherits:** ../MASTER.md
**Scope:** Public storefront home page.

## Page composition

1. Thin announcement strip with confirmed 7-day exchange, flat-rate shipping, and COD facts. Keep one calm line on desktop; wrap cleanly on mobile.
2. Sticky full header: wordmark, category navigation, search, account, and cart entry points.
3. Full-bleed photographic hero visible above the fold. Keep the garment/model prominent and copy short, with one primary CTA. Use a wide source crop and preserve a mobile-safe focal point.
4. Editorial category bento: one large category/lookbook image with a small set of supporting tiles. Place each visible category label directly below its image; do not place a white label box over photography. Use accessible link names that match the visible labels.
5. Featured or new product strip using only the catalog data already returned.
6. Material and fit story plus concise service facts.
7. Complete footer with useful navigation and support information. No decorative oversized number or overlap card.

## Home-specific rules

- Bento is the only area with modular tile composition. Keep the rest of the page open and editorial.
- Use the photorealistic ImageGen campaign image requested for this demo; use verified SKU photography for production product claims. Do not use generic external references, illustration, fake testimonials, or invented social proof.
- Product previews stay borderless and use the shared 3:4 crop. Do not add per-card API requests for variant swatches or alternate images.
- Hero CTA should link to the product catalog route already supported by the application.
- At 375px, stack the hero and category tiles in a clear reading order; preserve the hero focal point and avoid horizontal scroll.
- When desktop navigation is hidden, show a native “Danh mục” disclosure in the header with the same “Sản phẩm”, “Áo”, “Quần”, and “Đồ mới” links. Keep search and cart reachable.

## CLI interpretation

The page query returned a generic Hero + Testimonials + CTA and a pink Vibrant & Block-based style. Those recommendations are not adopted. The targeted landing search returned Hero + Features + CTA and Bento Grid Showcase; use only the concise hero and the home-only bento section. Do not invent testimonials.
