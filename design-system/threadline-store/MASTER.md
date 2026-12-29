# Threadline Store — Storefront Design System V2

**Scope:** Home, product listing, and product detail for the public storefront.
**Status:** PASS — independent visual review approved; implementation may proceed within the API and open-question constraints below.
**Replaces:** The V1 storefront art direction in docs/design/design-system.md.
**Product and API behavior:** Existing catalog API remains authoritative. This document defines presentation and does not add API fields or requests.

## 1. Art direction

Threadline uses a 70/20/10 blend:

- **70% quiet luxury and minimalist editorial:** photographic product focus, crisp type, controlled asymmetry, generous but purposeful space.
- **20% editorial bento:** reserved for the home page’s category or lookbook area. Use one large tile with a few supporting tiles, then stop.
- **10% material storytelling and clean DTC:** explain fabric, fit, COD, and the 7-day exchange policy with short factual copy.

Use a monochrome interface: white, pale stone, and ink. The photos and the actual color variants supply visual color. Use square geometry, 0–2px corners, 1px hairlines, and flat surfaces. Avoid gradients, glass effects, heavy shadows, thick card borders, decorative color blocks, illustration, and large empty side gutters.

### Logo and imagery

- Draft moodboard direction: a left-aligned black humanist sans wordmark, with a simple emblem only where a compact mark is needed. The current wordmark and mark assets are frontend/public/images/threadline-wordmark.png and frontend/public/images/threadline-mark.png. Reference board: .artifacts/threadline-redesign/threadline-moodboard.png.
- For this demo, use the photorealistic synthetic fashion images created with ImageGen at the user's request. Do not use generic external reference photography. Production product pages should use verified SKU photography; label synthetic assets as design/demo material where that distinction matters.
- Never draw clothing as cartoon or slide-style SVG. Do not use generated vector garments as a substitute for photography.
- The UI remains monochrome. Product variant swatches display the actual API color and remain data indicators, not brand accents.
- Use local image assets and reserve image dimensions to avoid layout shift. Never let text obscure important garment details.

### Voice

Use short, natural Vietnamese. Name materials and fit plainly. Use direct action labels such as “Khám phá sản phẩm”, “Chọn màu”, and “Chọn kích cỡ”. Do not invent discounts, stock, shipping prices, or policy promises beyond the storefront brief and API.

## 2. Color tokens

The palette uses the exact brief colors as its visual foundation. A semantic destructive color is reserved for errors and is not a decorative brand accent.

| Layer | Token | Value | Use |
|---|---|---:|---|
| Primitive | color-white | #FFFFFF | Main page and control surface |
| Primitive | color-stone-50 | #F5F5F3 | Muted surface, image surround, selected neutral surface |
| Primitive | color-ink-900 | #111111 | Main text, primary control, wordmark |
| Primitive | color-ink-600 | #595959 | Secondary text and metadata |
| Primitive | color-control | #6B6B6B | Visible control boundaries on white and stone |
| Primitive | color-hairline | #D6D6D2 | Non-interactive separators only |
| Primitive | color-danger | #B42318 | Error text and error indicator with accompanying text |
| Semantic | background | color-white | Default page surface |
| Semantic | foreground | color-ink-900 | Default text |
| Semantic | muted | color-stone-50 | Secondary section and control surfaces |
| Semantic | muted-foreground | color-ink-600 | Supporting text |
| Semantic | border | color-hairline | Decorative dividers |
| Semantic | input-border | color-control | Input, checkbox, and selector boundaries |
| Semantic | primary | color-ink-900 | Main CTA and selected size |
| Semantic | primary-foreground | color-white | Text/icons on primary |
| Semantic | focus-ring | color-ink-900 | Keyboard focus |
| Semantic | destructive | color-danger | Error state |

Do not add a chromatic accent to the shared storefront tokens. A real garment color may appear only in the corresponding product swatch or photograph.

### Contrast evidence

Ratios are calculated from the tokens above using WCAG relative luminance.

| Foreground / surface | Ratio | Result |
|---|---:|---|
| #111111 on #FFFFFF | 18.88:1 | AAA |
| #111111 on #F5F5F3 | 17.30:1 | AAA |
| #595959 on #FFFFFF | 7.00:1 | AAA |
| #595959 on #F5F5F3 | 6.42:1 | AA |
| #6B6B6B control boundary on #FFFFFF | 5.33:1 | AA |
| #6B6B6B control boundary on #F5F5F3 | 4.88:1 | AA |
| #B42318 on #FFFFFF | 6.57:1 | AA |

The pale hairline is decorative only. Do not use it as the only visible boundary for an interactive control. Pair any error color with a text label or message.

## 3. Typography

- Display and editorial headings: self-hosted Lora (normal, variable weights 400–700), followed by “Times New Roman” and serif.
- Body and UI: system-ui, “Segoe UI”, sans-serif.
- Wordmark: a humanist sans treatment, left aligned.
- Serve the [original Lora variable font](../../frontend/public/fonts/lora-variable.ttf) with the [SIL Open Font License](../../frontend/public/fonts/lora-OFL.txt) from the storefront. The font covers precomposed Vietnamese letters and combining marks, including ă, â, ê, ô, ơ, ư, đ and their applicable tones. Verify diacritics at desktop and mobile sizes.
- Use the primary UI sans-serif and tabular numerals for prices and price ranges. Product detail uses medium weight at 24px on mobile and 30px from the small breakpoint. Product cards use 14px with medium weight on the amount. SKU facts also use tabular numerals. Use sentence case for Vietnamese UI.
- Hero display: responsive 52–104px with compact line-height around 1.0–1.08; normal headings 28–56px; body 16px/1.5; supporting copy 14px/1.45; labels at least 12px and only for short secondary metadata.
- Avoid tracking that clips diacritics or all-caps styling for long Vietnamese copy.

The CLI surfaced several editorial serif and Vietnamese-friendly sans families. Lora keeps the editorial serif style and provides consistent Vietnamese glyph coverage across operating systems. The storefront serves the font locally.

## 4. Layout and spacing

- Use a 4px base spacing step: 4, 8, 12, 16, 24, 32, 48, 64, and 96px.
- Use page gutters around 20px at 375px, 32px at tablet widths, and 48px at wide desktop. Keep product grids close enough to avoid vacant side gutters.
- Content width: target 1280–1440px according to the current page, with full-bleed hero imagery allowed on home.
- Product media ratio: 3:4. Use object-fit cover and a stable aspect ratio before the image loads.
- Responsive checks: 375, 768, 1024, 1100, and 1440px. No horizontal overflow.
- Interactive controls must be at least 44×44px with 8px or more between targets.
- Desktop header has a balanced wordmark, primary categories, search, and clearly named account/cart slots. On narrow screens, collapse navigation into a labeled menu and keep search and cart actions reachable.

## 5. Shape, borders, and depth

- Media, product tiles, and controls use square corners or 0–2px radius.
- Use 1px separators and control boundaries. Keep control borders strong enough to remain visible; pale hairlines are for non-interactive section separation only.
- Use flat elevation. Do not use card shadows or floating cards that overlap photography.
- Hover and focus must not shift layout. Keep motion between 150–220ms and respect prefers-reduced-motion.

## 6. Shared components and states

| Component | Default and state rules |
|---|---|
| Announcement bar | Thin, high-contrast strip for confirmed service facts: 7-day exchange, flat-rate shipping, and COD. Keep the copy legible and do not invent a price. |
| Header | Sticky, balanced wordmark, category navigation, search, account, and cart entry points. Every icon-only action needs an accessible name. Unavailable account/cart behavior must be represented honestly. |
| Primary button | Ink surface and white label, minimum 44px target. Visible ink focus outline with offset; disabled state uses semantics and a text cue. |
| Secondary button | White or stone surface with a visible control border. Focus remains independent from hover. |
| Filter and size controls | Native buttons/inputs with visible labels, keyboard support, and selected/disabled semantics. No action available only on hover. |
| Product tile | Borderless, 3:4 image, plain text title and tabular price. Use available catalog data only. Do not fabricate swatches or fetch one extra product request per tile. |
| Product image hover/focus | Use a restrained crop or brightness treatment on the single available image. Do not claim image swap when an alternate image is not present in the catalog response. |
| Product detail gallery | Use photos already returned with product/variant detail. Switching color selects the matching variant photo set when supplied by the API. |
| Variant swatch | Use the real variant color, an accessible color name, and a separate selected indicator. Never rely on color alone. |
| Size | Rectangular text control. A known size with zero stock remains selectable for reading its SKU/price/stock facts; show a cross-out and textual “Hết hàng” state, then disable purchase. A truly inactive or unavailable size is semantically disabled. |
| Loading, empty, error | Keep the expected image/layout dimensions. Provide concise Vietnamese text and a useful next step; do not show icon-only feedback. |

## 7. Motion and accessibility

- Prefer static editorial composition. Use motion only to clarify hover, focus, selection, or image feedback.
- Keep hover and focus transitions at 150–220ms. Remove non-essential motion under prefers-reduced-motion.
- Use semantic HTML, visible labels, keyboard order, visible focus, and named icon buttons.
- Do not place text on photos unless the image supports a strong contrast treatment and the text remains readable.
- Keep state meaning available in text or semantics; color alone cannot indicate selected, error, or stock state.
- Sticky navigation must not cover focused controls or section headings.

## 8. Three-layer token handoff

Implementation should map primitive values to semantic tokens and then to component tokens. Components should consume semantic/component tokens rather than raw hex values.

| Layer | Example mapping |
|---|---|
| Primitive | color-ink-900 = #111111 |
| Semantic | foreground = color-ink-900 |
| Component | button-primary-background = primary |

Do not add a second token system in components. Keep Tailwind/shadcn mappings in the existing frontend style entry points when implementation begins.

## 9. CLI reasoning and reconciliation

The local ui-ux-pro-max CLI was run before frontend work. Its aggregate output repeatedly suggested a generic Feature-Rich Showcase, Liquid Glass, an ochre accent, and imported Cormorant/Montserrat. The home override suggested a pink Vibrant & Block-based layout; the product listing suggested a blue Marketplace/Directory palette; product detail suggested a generic Hero + Features + CTA layout. Those category/palette outputs conflict with the user's explicit brief and are not adopted.

Useful, on-brief guidance was retained from targeted local searches:

- Style results included Exaggerated Minimalism and Minimalism & Swiss Style, both supporting black/white, whitespace, and simple geometry. Use the restrained overlap, not oversized type that harms product scanning.
- The Museum/Gallery color result provided a neutral black/white starting point. The user-specified #FFFFFF, #F5F5F3, and #111111 values take precedence.
- Typography results surfaced Vietnamese-friendly Be Vietnam Pro/Noto Sans and editorial serif candidates. Use the bundled Vietnamese-capable serif for editorial headings and the system sans stack for body text, controls and prices.
- Landing results returned Hero + Features + CTA and Bento Grid Showcase after retry. Use a concise hero and reserve bento for home categories only; do not add testimonials or fake social proof.
- UX results recommend named icon buttons and native button semantics for compact controls. The React query returned Next.js-oriented performance notes, so it does not change this Vite/React visual specification.

## 10. Decision status

### Confirmed by the user brief

- Replace the old cream/navy/rust and cartoon-SVG visual direction.
- Use a 70/20/10 quiet-luxury, home-bento, material-storytelling blend.
- Use a monochrome UI with #FFFFFF, #F5F5F3, and #111111, square corners, hairline borders, and flat surfaces.
- Include a thin service announcement, complete sticky storefront header, full-bleed home hero, home bento categories, borderless 3:4 catalog tiles, and product detail variant/size facts.
- Use photorealistic ImageGen fashion imagery for the requested demo, not generic external photography or drawn garment illustrations. Use verified SKU photography for production catalog claims.

### Draft decisions from this design pass

- Use Lora for editorial headings and the system sans stack for body text, controls and prices.
- Use the moodboard’s black humanist sans wordmark direction and optional simple emblem.
- Keep all decorative UI monochrome; show actual product variant colors only in data swatches.
- On listing tiles, use a subtle single-image hover/focus treatment because the current catalog summary has no alternate image or variant color list.

### Open questions

- No blocking visual-review findings remain. Verify implemented UI in the browser at the documented desktop and mobile widths.
- Listing-card image swap and swatches require alternate images/variant summaries in a catalog API response. Do not make N+1 requests; until the API provides that data, use the single primary image and no listing swatches.
- Confirm the exact flat-rate shipping wording/amount against business configuration before displaying a numeric price.
