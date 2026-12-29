# Cart Page Overrides

> **PROJECT:** Threadline Store
> **Generated:** 2026-12-29 14:14:18
> **Page Type:** Checkout / Payment

> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file (`../MASTER.md`).
> Only deviations from the Master are documented here. For all other rules, refer to the Master.

---

## Page-Specific Rules

### Layout Overrides

- **Max Width:** Inherit the master storefront container
- **Layout:** Responsive grid

### Spacing Overrides

- No overrides — use Master spacing

### Typography Overrides

- No overrides — use Master typography

### Color Overrides

- No overrides — use Master colors

### Component Overrides

- No overrides — use Master component specs

---

## Page-Specific Components

- No unique components for this page

---

## Recommendations

- Refer to MASTER.md for all design rules
- Add specific overrides as needed for this page


## Interaction and UX evidence
Use the master storefront width and gutters. Stack line items and summary at narrow widths. At desktop, keep the summary beside the list. Reuse existing product photos and SKU facts. Expose /cart through the named header cart action and product-add success.
- Verify empty, loading, add success, quantity update, remove, unavailable variant, changed price, failed refresh, and atomic guest sync conflict with editable guest lines and retry.
- Keep line errors beside the corresponding item and prevent checkout while issues remain. Preserve keyboard focus after mutations or move it to the next meaningful action when an item is removed.
- UX search returned Error Recovery, Error Feedback and Persistent Error Messages. React derived-state search returned Avoid unnecessary effects and Avoid unnecessary state. Derive visible counts and totals from line data and keep actionable errors visible.

Review at 1440px, 1100px and 375px. Verify Vietnamese marks, 44px targets, visible focus, keyboard order, no horizontal overflow and no unexpected Console or Network errors.
