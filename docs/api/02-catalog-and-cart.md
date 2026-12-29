# Catalog & Cart API

Public catalog excludes products not `active` and categories not active. A product query by a parent `category_id` includes products in all active descendants. Variant price/stock is authoritative from API and revalidated at checkout.

Cột Success chứa JSON envelope đầy đủ; dữ liệu mô tả là ví dụ contract.

| FR | Method + Path | Auth / Role | Params / Request Body | Success response | Lỗi phổ biến |
|---|---|---|---|---|---|
| `FR-CUS-02` | `GET /api/v1/categories` | Public / Guest, Customer | Query optional `tree=true`, `parent_id`, `is_active` (public chỉ active) | `200` `{"success":true,"data":[{"id":1,"parent_id":null,"name":"Áo","slug":"ao","sort_order":1,"children":[]}],"error":null,"meta":{}}` | `400 BAD_REQUEST`; `422 VALIDATION_ERROR` |
| `FR-CUS-03` | `GET /api/v1/colors` | Public / Guest, Customer | Không có; trả lookup đang được dùng bởi sản phẩm active | `200` `{"success":true,"data":[{"id":1,"name":"Đen","hex_code":"#000000"}],"error":null,"meta":{}}` | `500 INTERNAL_ERROR` |
| `FR-CUS-03` | `GET /api/v1/sizes` | Public / Guest, Customer | Query optional `sort_by=sort_order|name`, `sort_order=asc|desc` | `200` `{"success":true,"data":[{"id":1,"name":"M","sort_order":2}],"error":null,"meta":{}}` | `422 VALIDATION_ERROR` |
| `FR-CUS-02` | `GET /api/v1/products` | Public / Guest, Customer | Query `q`, `category_id`, `color_id`, `size_id`, `min_price`, `max_price`, `sort_by=name|created_at|price`, `sort_order`, `page`, `limit` | `200` `{"success":true,"data":[{"id":"101","category_id":1,"name":"Áo thun","slug":"ao-thun","status":"active","primary_image_url":"/uploads/a.jpg","price_min":"120000.00","price_max":"150000.00"}],"error":null,"meta":{"page":1,"limit":20,"total":1,"total_pages":1}}` | `400 BAD_REQUEST`; `422 VALIDATION_ERROR` |
| `FR-CUS-02` | `GET /api/v1/products/{product_id}` | Public / Guest, Customer | Path `product_id` | `200` `{"success":true,"data":{"id":"101","category_id":1,"name":"Áo thun","slug":"ao-thun","description":"...","status":"active","images":[{"id":"501","color_id":1,"image_url":"/uploads/a.jpg","is_primary":true,"sort_order":0}],"variants":[{"id":"901","color":{"id":1,"name":"Đen","hex_code":"#000000"},"size":{"id":2,"name":"M","sort_order":2},"sku":"TEE-BLK-M","price":"120000.00","stock_quantity":3,"is_active":true}]},"error":null,"meta":{}}` | `404 NOT_FOUND`; `422 VALIDATION_ERROR` |
| `FR-CUS-04` | `GET /api/v1/me/cart` | Bearer / Customer | Không có | `200` `{"success":true,"data":{"id":"77","items":[{"id":"88","variant_id":"901","quantity":1,"product":{"id":"101","name":"Áo thun","image_url":"/uploads/a.jpg"},"variant":{"sku":"TEE-BLK-M","color_name":"Đen","size_name":"M","price":"120000.00","stock_quantity":3}}]},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `403 ACCOUNT_LOCKED` |
| `FR-CUS-04` | `POST /api/v1/me/cart/items` | Bearer / Customer | JSON `{ "variant_id":"901", "quantity":1 }` | `201` `{"success":true,"data":{"id":"88","variant_id":"901","quantity":1},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 VARIANT_NOT_FOUND`; `409 OUT_OF_STOCK`; `422 VALIDATION_ERROR` |
| `FR-CUS-04` | `PATCH /api/v1/me/cart/items/{item_id}` | Bearer / Customer | JSON `{ "quantity":2 }` | `200` `{"success":true,"data":{"id":"88","variant_id":"901","quantity":2},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND`; `409 OUT_OF_STOCK`; `422 VALIDATION_ERROR` |
| `FR-CUS-04` | `DELETE /api/v1/me/cart/items/{item_id}` | Bearer / Customer | Path `item_id` | `200` `{"success":true,"data":{"deleted":true},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |
| `FR-CUS-04` | `PUT /api/v1/me/cart/sync` | Bearer / Customer | JSON `{ "items":[{"variant_id":"901","quantity":1},{"variant_id":"902","quantity":2}], "idempotency_key":"4bdf27e7-75e5-4dd0-982b-b1a429aef0a5" }`; optional UUID key; atomically add guest quantities to matching server-cart variants | `200` `{"success":true,"data":{"id":"77","items":[{"variant_id":"901","quantity":2},{"variant_id":"902","quantity":2}]},"error":null,"meta":{}}`; returned cart is canonical server state | `401 UNAUTHENTICATED`; `409 OUT_OF_STOCK` with `error.details.items` or `IDEMPOTENCY_KEY_REUSED`; `422 VALIDATION_ERROR` |
| `FR-CUS-02` | `GET /api/v1/products/slug/{slug}` | Public / Guest, Customer | Path `slug` | Same detail response as `GET /api/v1/products/{product_id}` | `404 NOT_FOUND`; `422 VALIDATION_ERROR` |
| `FR-CUS-10` | `GET /api/v1/storefront/settings` | Public / Guest, Customer | Không có | `200` `{"success":true,"data":{"store_name":"Threadline Store","store_phone":"...","store_email":"...","store_address":"...","shipping_flat_fee":"30000.00","return_policy":"..."},"error":null,"meta":{}}`; chỉ trả sáu key public đã duyệt từ `store_settings` | `500 INTERNAL_ERROR` |

## Catalog contract

- `GET /api/v1/products/slug/{slug}` is the public deep-link lookup and returns the same detail shape/visibility behavior as the ID lookup. Unknown or non-public slug returns the standard 404 envelope.
- Product detail includes active variants, including variants with `stock_quantity = 0`, and `product_images`; image with `color_id:null` is shared image, non-null `color_id` is color-specific. Each color represented by a variant must have at least one image with that `color_id`.
- Sort/filter keys are allowlisted. `price` filter applies to variant price; response `price_min`/`price_max` is derived, not stored on `products`. `sort_by=price` sorts by `price_min`, with `id ASC` as the tie-breaker in either sort direction.
- When `color_id` and `size_id` are both present, both predicates match the same `product_variants` row; matches from separate variants do not combine.
- For a parent `category_id`, product search/list includes products assigned to that category or any active descendant category.
- `GET /api/v1/storefront/settings` exposes exactly `store_name`, `store_phone`, `store_email`, `store_address`, `shipping_flat_fee`, and `return_policy` from `store_settings`.
- The list and pagination count require an active category and at least one active variant. Public product status is only `active`; `draft` and `inactive` are not returned. `product_variants.is_active` and `stock_quantity` determine purchase availability.
- `search q` matches a literal substring of `products.name`. A leading wildcard can require a scan even with the existing name index.

## Cart contract

- `GET /me/cart` is read-only and returns `{ "id": null, "items": [] }` if the customer has not created a server cart yet. `cart_items` has unique `(cart_id, variant_id)`. Adding an existing variant increases/merges its quantity. `PUT /sync` locks the owning server cart, adds each guest quantity to the existing quantity for that variant, and validates availability, stock and the 1,000-item quantity limit. The merge is all-or-nothing: a conflict returns `409 OUT_OF_STOCK` with `error.details.items` entries containing `variant_id` and `reason` (`unavailable`, `insufficient_stock`, or `quantity_limit`; stock conflicts also include `available_quantity`). No server-cart changes commit on conflict. The client keeps both carts and lets the customer fix/remove guest lines and retry; clear guest quantities only after a successful response.
- Clients should send a stable UUID `idempotency_key` for a guest-sync snapshot and reuse it on retries. Keys are scoped to the authenticated cart; replay returns the current canonical cart without applying quantities again. Reusing a key for different normalized quantities returns `409 IDEMPOTENCY_KEY_REUSED`. Failed conflict operations do not reserve a key. The key is not authority for identity, price, or stock. The field remains optional for existing API consumers.
- `cart_items` schema has no price field. Cart line price is current variant price for display only; checkout recalculates (`BR-02`).
- Slice 3 behavior and acceptance are specified in [Slice 3 — Cart, COD checkout and customer orders](../specs/slice-3-cart-checkout.md).

## Lỗi dạng chi tiết

```json
{"success":false,"data":null,"error":{"code":"OUT_OF_STOCK","message":"Biến thể không đủ tồn kho.","details":{"variant_id":"901","available_quantity":1}},"meta":{}}
```
