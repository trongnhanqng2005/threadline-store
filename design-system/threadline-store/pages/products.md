# Products — Page Override

**Inherits:** ../MASTER.md
**Scope:** Public product listing and catalog filters.

## Page composition

- Start with a clear category title and optional concise intro. Keep search, filter, result count, and sort in one compact control area.
- On desktop, filters and sort remain visible without competing with the product grid. On mobile, filters open in a labeled drawer with a clear close and apply/reset path.
- Use a close, borderless product grid: 2 columns on narrow mobile, 3 columns on medium screens, and 4 columns when the available width supports it.
- Product media uses 3:4 crop. Product name and price sit directly below the image; prices use tabular numerals.
- Do not put each tile in a thick outlined or elevated card. Do not leave large unused gutters beside the grid.

## Catalog data constraints

The current ProductSummary response contains one primary_image_url and a price range. It does not provide alternate images or per-color swatches. Render only those fields; do not issue N+1 requests to populate card swatches or a hover-image swap.

On hover or keyboard focus, use a subtle treatment on the one available image (small crop/brightness shift, no layout movement). Listing swatches and a true second-image swap stay deferred until the catalog response supplies the necessary data.

## Interaction and responsive rules

- Filters use visible labels and native input/button semantics. Selected filters are textually apparent and removable.
- Sorting is a labeled control, not a hover-only menu.
- Keep all controls at least 44×44px with visible focus. On mobile, the drawer must not obscure its own close/apply actions.
- Preserve useful result and empty states. If a filter returns no products, show a direct reset action.

## CLI interpretation

The page query returned Marketplace/Directory, blue/green colors, and an Atkinson Hyperlegible font pair. Those generic marketplace recommendations are not adopted. Keep the monochrome system and product-focused grid; the existing API response sets the available card content.
