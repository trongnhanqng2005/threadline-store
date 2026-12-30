# Slice 3 — Giỏ hàng, checkout COD và đơn của khách

Base: origin/main at 03b242c90413dfd5eba03fbe157ba388e9052a6f. Product decisions confirmed in the Phase A interview.

## Cart
Guest mutations persist locally by variant. After login the server cart owns saved quantities. Add guest quantities to existing quantities for matching variants, atomically. On conflict return 409 with variant-specific availability/reasons, preserve both carts, and let the customer fix the guest lines and retry. Clear guest quantities only after successful sync. Persist a stable per-snapshot idempotency key across navigation and uncertain responses so a committed merge is not applied twice. Avoid duplicate sync on rerenders or overlapping requests. Render active prices from the catalog/server, show changed prices and keep unavailable lines visible with stock and fix/remove controls. Checkout requires resolved conflicts. Use /cart with add confirmation and a link to the cart.

Staff/Admin do not use the customer cart. On product detail, disable add-to-cart with the message `Tài khoản quản trị không dùng giỏ hàng khách hàng`; do not load or mutate customer cart lines in an admin session.

## COD checkout
Use a customer-owned saved address, preselect the default when available, allow selection and link to address management. Use shipping fee from store settings. The preview and submit operate on the authenticated cart. Extend preview/submit with a required opaque quote precondition (preview returns quote_token, submit carries quote_token). Derive it from canonical server cart lines (variant, quantity, current unit price), selected address ID and shipping fee. It is a stale-data comparator only. Recompute the quote under transaction locks, compare, return 409 CHECKOUT_CHANGED on mismatch and require explicit confirmation of a fresh preview. Client amounts never authorize a price. Inventory errors use specific 409 details. Preserve documented decimal strings and snapshot recipient, address, item attributes, money and initial status history. Lock the owning cart and variants in deterministic order to serialize concurrent cart writes and orders. Guard stock updates. Empty the purchased cart within the order transaction. Double submit can create at most one order for a cart. Coupon functionality is deferred.

## Customer orders
Expose paginated own orders, detail and history. A foreign order ID returns 404 for each action. Show status timeline in Vietnamese. Pending orders can request cancellation with a reason. Set cancel_requested and append history atomically while leaving inventory reserved. Reject other starting states with 409. Staff approval remains outside Slice 3. Inventory is restored exactly once when an order transitions to cancelled through an authorized future approval flow.

## Acceptance
- Guest add, quantity edit, delete, successful login merge and atomic conflict with explicit retry.
- COD checkout previews current total, rechecks address ownership, prices, fee and stock, and creates one snapshot and initial history. A changed price/fee requires renewed confirmation. Failure leaves no partial order, inventory mutation or cart loss.
- Customer sees own history/detail and submits a pending cancellation request. Stock stays reserved. Foreign IDs return 404 and ineligible states 409.
- Backend lint, Unit, guarded HTTP/MySQL Integration, frontend build and guarded Chromium E2E. Cover inventory contention, cart sync conflict, price changes and ownership. Dev smoke uses GET only. Review customer interactions at 1440/1100/375 px with Chrome DevTools.
