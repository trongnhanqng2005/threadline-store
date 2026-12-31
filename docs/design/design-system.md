# Threadline — Storefront Design System

**Current direction:** Editorial Storefront 2026. The approved prototype uses an ivory background and a serif wordmark.
**Scope:** Home, product listing, product detail, Checkout, Payment and Admin. Checkout, Payment and Admin use the approved Editorial Neutral extension.

## Public storefront

Home uses a split photo and copy hero at desktop widths. The mobile layout puts the catalog CTA and direct category shortcuts early, followed by new products and a material story. The header keeps product navigation, search, account and cart within reach. The catalog uses a borderless 3:4 product grid with two columns on narrow screens and clear names and prices. Product detail retains its gallery, variant, size, price and stock information.

Public catalog routes opt into the ivory `#F7F5F0` and ink `#171815` palette on their shared layout. Keep flat surfaces, fine rules, a visible focus outline and square geometry. The shared token file scopes the palette to approved layouts. Other routes retain neutral tokens.

The header and footer wordmark and editorial headings use bundled Lora with Vietnamese glyph and combining-mark coverage. UI text and product prices use system sans-serif, with tabular numerals for amounts.

For the requested demo, use photorealistic synthetic fashion assets generated with ImageGen. Treat them as demo imagery; verified SKU photography is required for production product claims. Product variant swatches display API colors as data. The catalog summary currently has one primary image and a price range, so listing cards must not fabricate variant swatches or make per-product N+1 requests for alternate images.

## Documentation

Catalog links, filter and search URLs, product variants, account navigation and cart actions follow the existing API and business rules. The prototype uses sample product data to demonstrate layout and motion. The application shows catalog and store settings from the API, including loading, empty and error states.

## Checkout, Payment and Admin

Checkout keeps saved address, payment choice and order review in one page. On desktop, the total and confirmation sit beside the form. On narrow layouts they follow the form in reading order. A changed quote directs attention to the new total before the customer can submit again.

Payment gives the server status, amount and available action the first reading priority. The countdown is for the pending attempt. A local timeout shows uncertainty until a server response confirms the state. Paid, cancelled and expired outcomes use compact summaries with the QR and countdown removed. Keep explicit text for failed and reconciliation states and preserve the manual check affordance for pending payments.

Admin uses the same flat ivory surfaces and restrained heading typography with system sans for tools, tables, forms and audit details. Desktop navigation and tables favor scanning. Narrow layouts keep navigation, filters, row details and recovery actions reachable. Operational states use text with warm green, amber or red from the scoped transaction tokens. Keep pending and disabled feedback immediate and honor reduced-motion preferences.

See the [Checkout and PayOS API contract](../api/03-checkout-coupons-and-orders.md) and [Admin Backoffice contract](../api/05-admin-backoffice.md) for permissions and state transitions.
