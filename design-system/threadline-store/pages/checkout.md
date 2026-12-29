# Checkout Page Overrides

> **PROJECT:** Threadline Store
> **Generated:** 2026-12-29 14:14:19
> **Page Type:** Checkout / Payment

> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file (`../MASTER.md`).
> Only deviations from the Master are documented here. For all other rules, refer to the Master.

---

## Page-Specific Rules

### Layout Overrides

- **Max Width:** Inherit the master storefront container (standard)
- **Layout:** Full-width sections, centered content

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

- Effects: Purposeful admin feedback and restrained transitions


## Interaction and UX evidence
Use the master storefront width and gutters. Stack address selection, COD and order summary on narrow screens. Use the shared account/address flow and native labeled controls.
- Verify default address selection, address change, absent address with management link, preview/loading/retry, stock errors, changed quote acknowledgment, submit disabled in flight and successful transition to detail.
- Show subtotal, fixed shipping and total before submit. Focus the updated quote message after a stale quote and require a new user action.
- UX search returned Error Recovery, Error Feedback and Persistent Error Messages. React controlled-input search returned Controlled components for forms and Label form controls. Use labeled address choices and preserve feedback until the customer resolves it.

Review at 1440px, 1100px and 375px. Verify Vietnamese marks, 44px targets, visible focus, keyboard order, no horizontal overflow and no unexpected Console or Network errors.
