# Checkout, Coupons & Orders API

Trong Slice 3, backend tính lại tiền từ `product_variants.price`, phí vận chuyển trong `store_settings` và giỏ hiện tại (`BR-02`–`BR-04`). Coupon được hoãn, không áp dụng vào preview hay tạo đơn; amount trả về là decimal string.

Cột Success chứa JSON envelope đầy đủ; dữ liệu mô tả là ví dụ contract.

| FR | Method + Path | Auth / Role | Params / Request Body | Success response | Lỗi phổ biến |
|---|---|---|---|---|---|
| `FR-CUS-06` | `POST /api/v1/coupons/preview` | Bearer / Customer | JSON `{ "code":"WELCOME10" }`; future contract, deferred and not available in Slice 3 | `200` `{"success":true,"data":{"coupon_code":"WELCOME10","discount_type":"percent","discount_value":"10.00","subtotal_amount":"500000.00","discount_amount":"50000.00","shipping_fee":"30000.00","total_amount":"480000.00","valid":true},"error":null,"meta":{}}` | Khi được triển khai: `401 UNAUTHENTICATED`; `422 COUPON_INVALID`; `409 COUPON_LIMIT_REACHED` |
| `FR-CUS-06` | `POST /api/v1/checkout/preview` | Bearer / Customer | JSON `{ "address_id":"7" }`; preview uses authenticated cart and owned address to compute a quote. It does not create an order or call a payment provider; payment method is selected when `POST /orders` is submitted. | `200` `{"success":true,"data":{"items":[{"variant_id":"901","quantity":2,"unit_price":"120000.00","line_total":"240000.00"}],"subtotal_amount":"240000.00","discount_amount":"0.00","shipping_fee":"30000.00","total_amount":"270000.00","payment_method":"cod","quote_token":"<opaque-token>"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 ADDRESS_NOT_FOUND`; `409 CART_EMPTY`, `VARIANT_UNAVAILABLE`, `OUT_OF_STOCK`; `422 VALIDATION_ERROR` |
| `FR-CUS-06` | `POST /api/v1/orders` | Bearer / Customer | JSON `{ "address_id":"7", "payment_method":"payos", "quote_token":"<opaque-token>", "customer_note":"Gọi trước khi giao" }`; method is `cod|payos`, quote token comes from latest preview; body does not accept client totals/items | `201` `{"success":true,"data":{"id":"10001","order_code":"ORD-20261229-0001","order_status":"pending","payment_method":"payos","payment_status":"unpaid","subtotal_amount":"240000.00","discount_amount":"0.00","shipping_fee":"30000.00","total_amount":"270000.00","created_at":"2026-12-29T08:30:00+07:00","payment":{"id":"501","reference":"90123","amount":"270000.00","status":"pending","expires_at":"2026-12-29T08:45:00+07:00","checkout_url":"https://payos.example/checkout/opaque","qr_code":"<provider-qr-payload>","created_at":"2026-12-29T08:30:00+07:00"}},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 ADDRESS_NOT_FOUND`; `409 CHECKOUT_CHANGED`, `CART_EMPTY`, `VARIANT_UNAVAILABLE`, `OUT_OF_STOCK`; `422 VALIDATION_ERROR`; `503 PAYMENT_PROVIDER_UNAVAILABLE` |
| `FR-CUS-07` | `GET /api/v1/me/orders` | Bearer / Customer | Query `order_status`, `from`, `to`, `page`, `limit`; status uses schema enum | `200` `{"success":true,"data":[{"id":"10001","order_code":"ORD-20261229-0001","order_status":"pending","payment_status":"unpaid","total_amount":"270000.00","created_at":"2026-12-29T08:30:00+07:00"}],"error":null,"meta":{"page":1,"limit":20,"total":1,"total_pages":1}}`, pagination in `meta` | `401 UNAUTHENTICATED`; `422 VALIDATION_ERROR` |
| `FR-CUS-07` | `GET /api/v1/me/orders/{order_id}` | Bearer / Customer | Path `order_id` | `200` `{"success":true,"data":{"id":"10001","order_code":"ORD-20261229-0001","order_status":"pending","payment_method":"cod","payment_status":"unpaid","recipient_name":"Lan Nguyen","recipient_phone":"0900000000","shipping_address":"...","subtotal_amount":"240000.00","discount_amount":"0.00","shipping_fee":"30000.00","total_amount":"270000.00","items":[{"id":"11001","variant_id":"901","product_name":"Áo thun","variant_sku":"TEE-BLK-M","color_name":"Đen","size_name":"M","unit_price":"120000.00","quantity":2}],"status_history":[]},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |
| `FR-CUS-07` | `GET /api/v1/me/orders/{order_id}/status-history` | Bearer / Customer | Path `order_id` | `200` `{"success":true,"data":[{"id":"1","from_status":null,"to_status":"pending","changed_by_user_id":null,"note":null,"created_at":"2026-12-29T08:30:00+07:00"}],"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |
| `FR-CUS-07` | `POST /api/v1/me/orders/{order_id}/cancellation` | Bearer / Customer | JSON `{ "cancel_reason":"Đặt nhầm size" }`; Slice 3 accepts requests only while order is `pending` | `200` `{"success":true,"data":{"id":"10001","order_status":"cancel_requested","cancel_reason":"Đặt nhầm size"},"error":null,"meta":{}}`; inventory remains reserved; staff approval is outside Slice 3 (`BR-06`, `BR-07`) | `401 UNAUTHENTICATED`; `404 NOT_FOUND`; `409 INVALID_STATE_TRANSITION`; `422 VALIDATION_ERROR` |

## Checkout rules

- Checkout uses the authenticated customer cart and a customer-owned `address_id`. Server snapshots `recipient_name`, `recipient_phone`, and a composed `shipping_address`; order rows do not retain the source address ID.
- `payment_method` accepts `cod|payos` in schema migration 004. New orders start `payment_status=unpaid`, `order_status=pending`; COD remains available.
- Preview returns a required opaque `quote_token`. It compares canonical server cart lines (variant, quantity, current unit price), selected address ID and current shipping fee. Order submission requires that token; under transaction locks the server recomputes the quote. A mismatch returns `409 CHECKOUT_CHANGED` with the current quote token and amounts, so the customer must review a fresh preview and explicitly submit again. Client totals never authorize a price.
- Preview and order creation use the authenticated cart. The order transaction locks the owning cart and cart lines/variants in deterministic variant order, verifies address ownership and current availability, and atomically creates the order snapshot/history, decrements stock and clears the purchased cart. Any failure leaves the order, inventory and cart unchanged; repeated/concurrent submissions cannot create a second order from the locked-and-emptied cart.
- `shipping_fee` is the current flat `shipping_flat_fee` in `store_settings`, snapshotted into the order; it is not calculated per province or carrier.
- PayOS uses the same server-calculated checkout amounts and inventory transaction as COD. It reserves stock on order creation and returns the payment block with attempt/history data for PayOS orders; COD response does not require a provider attempt.
- Coupon API and application are deferred from Slice 3. The wider coupon business rules remain documented for a later slice; Slice 3 preview uses `discount_amount: "0.00"`.

## Order ownership and status

- Customer can read only own order (`orders.user_id`). A foreign order ID is returned as `404` to avoid disclosing existence.
- In Slice 3, a customer may request cancellation only from `pending`. The request sets `order_status=cancel_requested` and appends status history atomically; it does not directly set `cancelled` and does not restore stock. Staff/Admin approval/decline endpoints are outside Slice 3 (see [05 Admin Backoffice](05-admin-backoffice.md)).
- `payment_status` is separate from `order_status`. Successful delivery does not itself imply collected COD unless the authorized flow records `paid`.
- Status values are exactly `pending`, `preparing`, `cancel_requested`, `shipping`, `delivered`, `cancelled`.

## PayOS routes (Slice 005 contract)

These routes are customer-owned except for staff history. All responses use the standard API envelope. The contract is approved; route/controller wiring and runtime verification are tracked separately from the behavior decision.

| Method + path | Auth | Behavior |
|---|---|---|
| `GET /api/v1/me/orders/{id}/payment` | Customer | Read own order payment summary: `order_id`, `order_status`, `payment_method`, `payment_status`, `attempts[]`, `events[]`, and safe `reconciliation` status/timestamps. Each attempt exposes `id`, `reference`, `amount`, `status`, `expires_at`, `checkout_url`, `qr_code`, `created_at`; each event exposes `id`, `event_status`, `provider_transaction_id`, `amount`, `created_at`. A `late_success` event means PayOS confirmed receipt after cancellation: keep the order cancelled, do not reopen or automatically refund it, and direct the customer to staff reconciliation. `payment_status` remains `unpaid` for this cancelled order. Foreign order IDs return `404`. |
| `POST /api/v1/me/orders/{id}/payment/check` | Customer | Reconcile provider state then return the same payment summary. Provider uncertainty does not authorize expiry or stock release. |
| `POST /api/v1/me/orders/{id}/payment/retry` | Customer | Continue the existing pending attempt/link when provider confirms it is still pending; create a new attempt only after a signed provider lookup confirms a terminal `failed`, `cancelled`, or `expired` result. An uncertain lookup or not-found response after link creation was submitted does not authorize another attempt. |
| `POST /api/v1/me/orders/{id}/payment/cancel` | Customer | Cancel eligible pending payment/order; update order and restore reserved stock once. A late verified payment is retained for staff reconciliation. |
| `POST /api/v1/payments/payos/webhook` | PayOS signature | Verify HMAC and exact attempt/order/amount before settlement. Signed validation ping is accepted without side effects; return URL parameters are never settlement evidence. |

Only a verified matching webhook or provider lookup reporting full `PAID` may set PayOS `payment_status=paid`. Settlement does not advance `order_status`; fulfillment remains a separate flow. Customer history contains only their own attempts/events. See the corresponding admin read-only history route in [Admin Backoffice](05-admin-backoffice.md).

Provider lookup responses are HMAC-verified over the signed `data` fields sorted by key. Nested transaction arrays preserve their element order and retain JSON `null` values when encoded; top-level null values are canonicalized as empty strings. Invalid signatures are rejected before lookup data can affect payment state.

When `reconciliation.status=open`, the customer payment page says the payment is awaiting staff review. Customer responses include only safe reconciliation status, `queued_at`, and `resolved_at`; staff evidence source, reference, note, resolver, and provider lookup details remain staff-only. A later verified provider receipt after staff closed a case may set the safe status to `late_paid`; the order remains cancelled and the UI tells the customer staff will follow up. Return URL parameters do not change this status.

PayOS checkout totals must be whole VND before order creation, stock reservation, or cart clearing. Link creation first persists an exclusive claim; if the provider response or lookup is uncertain, the attempt stays available for reconciliation and is not submitted again. Provider responses without `expiredAt` keep the attempt's requested expiry.

## Slice 005 PayOS contract status

The approved behavior baseline is the local implementation spec `spec/005-payos-payment/SPEC.md`. The routes and payloads above record the approved API contract. Their implementation and runtime test evidence must be verified independently before reporting Slice 005 complete.

Slice 3 contract and acceptance: [Slice 3 — Cart, COD checkout and customer orders](../specs/slice-3-cart-checkout.md).
