# Threadline — Storefront & Backoffice Design System

**Current direction:** Editorial Storefront 2026 extended to Checkout, PayOS Payment, and Admin. The approved ivory canvas (`#F7F5F0`), ink (`#171815`), soft white surface (`#FFFEFA`), fine rules (`#DCDAD3`), control borders (`#898A80`), focus olive (`#555D4A`), and bundled Lora serif headings apply across the public storefront, checkout, payment, and administration shell.

## Public storefront

Home uses a split photo and copy hero at desktop widths. The mobile layout puts the catalog CTA and direct category shortcuts early, followed by new products and a material story. The header keeps product navigation, search, account and cart within reach. The catalog uses a borderless 3:4 product grid with two columns on narrow screens and clear names and prices. Product detail retains its gallery, variant, size, price and stock information.

Public catalog routes, Checkout, PayOS Payment, and Admin opt into `.storefront-editorial` defined in `frontend/src/styles/tokens.css`, keeping flat surfaces, fine rules, a visible focus outline and square geometry. The `:root` neutral tokens remain intact as fallback for routes that have not opted in.

The header and footer wordmark, admin shell wordmark, and editorial headings use bundled Lora with Vietnamese glyph and combining-mark coverage. UI text, tables, controls, and amounts use system sans-serif, with tabular numerals for prices, order totals, references, and timers.

For the requested demo, use photorealistic synthetic fashion assets generated with ImageGen. Treat them as demo imagery; verified SKU photography is required for production product claims. Product variant swatches display API colors as data. The catalog summary currently has one primary image and a price range, so listing cards must not fabricate variant swatches or make per-product N+1 requests for alternate images.

## Checkout & PayOS payment UX

Checkout (`/checkout`) keeps a calm, two-column layout on desktop (single column on mobile) with numbered steps: shipping address selection, mutually exclusive COD vs. PayOS cards with concise descriptions to reduce method-selection errors, optional store note with live character count, and a sticky order summary repeating the selected payment method before submission.

The PayOS payment page (`/account/orders/{id}/payment`) performs safe read-only background auto-polling (`GET /api/v1/me/orders/{id}/payment`) only while the order is `pending` + `unpaid` and the browser tab is visible (`document.visibilityState === "visible"`). Polling pauses when hidden, resumes on focus/visibility return, aborts in-flight requests on unmount, and stops permanently once the payment reaches a terminal state (`paid`, `cancelled`, `expired`, `failed`). Transient background polling errors back off silently without flashing a red alert or wiping known state; the manual **Kiểm tra trạng thái** button remains available as a fallback.

When a payment reaches a terminal state (`paid`, `cancelled`, `expired`, `failed`), the countdown timer (`Thời gian còn lại` / `00:00`) is hidden and a clear confirmation block (`data-slot="payment-confirmation"`) summarizes the authoritative server state and next actions. Provider QR/link, return-URL server verification, late-success warnings, and reconciliation notices remain strictly server-authoritative.

## Admin backoffice UX

Admin routes (`/admin/orders`, `/admin/orders/{id}`, `/admin/products`, `/admin/products/new`, `/admin/products/{id}`, `/admin/categories`, `/admin/payments/reconciliation`) inherit `.storefront-editorial` inside `AdminShell` with compact operational density and flat `#FFFEFA` workspace surfaces on the `#F7F5F0` canvas. Interactive controls and dialogs use canonical `border-input` (`#898A80`) and section/table dividers use `border-border-subtle` (`#DCDAD3`).

Order status and payment status badges (`data-slot="status-badge"`) use distinct visual grammars alongside Vietnamese text and decorative icons so staff can scan rows quickly even without color:
- **Order status** uses square bordered tags with contextual left accents/tints and icons (`pending`, `preparing`, `shipping`, `delivered`, `cancel_requested`, `cancelled`).
- **Payment status** separates `paid` (solid focus-olive `#555D4A` fill with `#FFFEFA` text and `CircleCheck`) from `unpaid` (dashed muted outline with `CircleDashed`).

Order detail uses a two-column desktop workbench with recipient facts and fulfillment/cancellation/COD actions pinned in a sticky side column, keeping read-only PayOS history and manual reconciliation clearly separated. Mobile viewports collapse tables into scannable vertical cards and retain keyboard-accessible filter dialogs and navigation disclosure.

## Documentation

Catalog links, filter and search URLs, product variants, account navigation and cart actions follow the existing API and business rules. The application shows catalog and store settings from the API, including loading, empty and error states.

Slice 3 behavior is specified in [Slice 3 — Cart, COD checkout and customer orders](../specs/slice-3-cart-checkout.md). Slice 005 adds PayOS checkout, payment status/history, and manual reconciliation behavior.
