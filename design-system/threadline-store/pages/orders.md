# Orders Page Overrides

> **PROJECT:** Threadline Store
> **Generated:** 2026-12-29 14:14:20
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

- Avoid: Move help controls to different locations on each page

---

## Page-Specific Components

- No unique components for this page

---

## Recommendations

- Accessibility: Keep contact self-help and automated help in consistent locations


## Interaction and UX evidence
Use the master storefront width and gutters and existing account navigation. Use semantic lists for order cards and status timeline. Stack facts on mobile and wrap long codes and addresses.
- Verify loading, empty, pagination, retry, owned detail and history, inaccessible detail, pending cancellation reason validation and submit state, already-requested state and ineligible state.
- Render Vietnamese text labels for every status. Keep validation feedback by the reason input and make cancellation success available to assistive technology.
- UX search returned Error Recovery, Error Feedback and Persistent Error Messages. React list-keys search returned Use keys properly. Use stable order and status-history IDs.

Review at 1440px, 1100px and 375px. Verify Vietnamese marks, 44px targets, visible focus, keyboard order, no horizontal overflow and no unexpected Console or Network errors.
