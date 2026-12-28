# Checkout, Coupons & Orders API

Tiền luôn được backend tính lại từ `product_variants.price`, coupon đang hiệu lực, `store_settings` phí vận chuyển và giỏ hiện tại (`BR-02`–`BR-05`). Amount trả về là decimal string.

Cột Success chứa JSON envelope đầy đủ; dữ liệu mô tả là ví dụ contract.

| FR | Method + Path | Auth / Role | Params / Request Body | Success response | Lỗi phổ biến |
|---|---|---|---|---|---|
| `FR-CUS-06` | `POST /api/v1/coupons/preview` | Bearer / Customer | JSON `{ "code":"WELCOME10" }`; preview trên cart hiện tại | `200` `{"success":true,"data":{"coupon_code":"WELCOME10","discount_type":"percent","discount_value":"10.00","subtotal_amount":"500000.00","discount_amount":"50000.00","shipping_fee":"30000.00","total_amount":"480000.00","valid":true},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `422 COUPON_INVALID`; `409 COUPON_LIMIT_REACHED` |
| `FR-CUS-06` | `POST /api/v1/checkout/preview` | Bearer / Customer | JSON `{ "address_id":"7", "coupon_code":"WELCOME10" }`; coupon optional | `200` `{"success":true,"data":{"items":[{"variant_id":"901","quantity":2,"unit_price":"120000.00","line_total":"240000.00"}],"subtotal_amount":"240000.00","discount_amount":"0.00","shipping_fee":"30000.00","total_amount":"270000.00","payment_method":"cod"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 ADDRESS_NOT_FOUND`; `409 OUT_OF_STOCK`; `422 COUPON_INVALID` |
| `FR-CUS-06` | `POST /api/v1/orders` | Bearer / Customer | JSON `{ "address_id":"7", "coupon_code":"WELCOME10", "customer_note":"Gọi trước khi giao" }`; body does not accept client totals/items | `201` `{"success":true,"data":{"id":"10001","order_code":"ORD-20261229-0001","order_status":"pending","payment_method":"cod","payment_status":"unpaid","subtotal_amount":"240000.00","discount_amount":"0.00","shipping_fee":"30000.00","total_amount":"270000.00","created_at":"2026-12-29T08:30:00+07:00"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 ADDRESS_NOT_FOUND`; `409 OUT_OF_STOCK`; `422 COUPON_INVALID`, `VALIDATION_ERROR` |
| `FR-CUS-07` | `GET /api/v1/me/orders` | Bearer / Customer | Query `order_status`, `from`, `to`, `page`, `limit`; status uses schema enum | `200` `{"success":true,"data":[{"id":"10001","order_code":"ORD-20261229-0001","order_status":"pending","payment_status":"unpaid","total_amount":"270000.00","created_at":"2026-12-29T08:30:00+07:00"}],"error":null,"meta":{"page":1,"limit":20,"total":1,"total_pages":1}}`, pagination in `meta` | `401 UNAUTHENTICATED`; `422 VALIDATION_ERROR` |
| `FR-CUS-07` | `GET /api/v1/me/orders/{order_id}` | Bearer / Customer | Path `order_id` | `200` `{"success":true,"data":{"id":"10001","order_code":"ORD-20261229-0001","order_status":"pending","payment_method":"cod","payment_status":"unpaid","recipient_name":"Lan Nguyen","recipient_phone":"0900000000","shipping_address":"...","subtotal_amount":"240000.00","discount_amount":"0.00","shipping_fee":"30000.00","total_amount":"270000.00","items":[{"id":"11001","variant_id":"901","product_name":"Áo thun","variant_sku":"TEE-BLK-M","color_name":"Đen","size_name":"M","unit_price":"120000.00","quantity":2}],"status_history":[]},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |
| `FR-CUS-07` | `GET /api/v1/me/orders/{order_id}/status-history` | Bearer / Customer | Path `order_id` | `200` `{"success":true,"data":[{"id":"1","from_status":null,"to_status":"pending","changed_by_user_id":null,"note":null,"created_at":"2026-12-29T08:30:00+07:00"}],"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |
| `FR-CUS-07` | `POST /api/v1/me/orders/{order_id}/cancellation` | Bearer / Customer | JSON `{ "cancel_reason":"Đặt nhầm size" }` | `200` `{"success":true,"data":{"id":"10001","order_status":"cancel_requested","cancel_reason":"Đặt nhầm size"},"error":null,"meta":{}}`; inventory is not restored until cancellation is approved (`BR-06`, `BR-07`) | `401 UNAUTHENTICATED`; `404 NOT_FOUND`; `409 INVALID_STATE_TRANSITION`; `422 VALIDATION_ERROR` |

## Checkout rules

- Checkout uses the authenticated customer cart and a customer-owned `address_id`. Server snapshots `recipient_name`, `recipient_phone`, and a composed `shipping_address`; order rows do not retain the source address ID.
- `payment_method` is `cod` (only enum value); new order `payment_status` is `unpaid`, `order_status` defaults `pending`.
- `orders.coupon_code` stores the applied code snapshot and nullable `coupon_id` references current coupon. Coupon preview does not increment `used_count`; order creation does so atomically with inventory decrement and order/item insert (`BR-04`, `BR-05`).
- One checkout is all-or-nothing. Any variant shortage or coupon quota race rolls back all order, stock and coupon changes.
- `shipping_fee` is a fixed store setting snapshot; this endpoint does not calculate per province or carrier.

## Order ownership and status

- Customer can read only own order (`orders.user_id`). A foreign order ID is returned as `404` to avoid disclosing existence.
- Cancellation request sets `order_status=cancel_requested`; it does not directly set `cancelled` and does not restore stock. Staff/Admin decision endpoints are in [05 Admin Backoffice](05-admin-backoffice.md).
- `payment_status` is separate from `order_status`. Successful delivery does not itself imply collected COD unless the authorized flow records `paid`.
- Status values are exactly `pending`, `preparing`, `cancel_requested`, `shipping`, `delivered`, `cancelled`.
