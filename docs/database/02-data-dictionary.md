# Data Dictionary — schema V1.2

**Nguồn chuẩn duy nhất:** [`database/schema.dbml`](../../database/schema.dbml). Các field, kiểu, nullable, default, keys/indexes, enum và quan hệ dưới đây được trích từ file này. MySQL type được giữ đúng như DBML.

**Phạm vi:** 23 bảng, 10 enum, 193 cột.

## Enum

| Enum | Giá trị |
|---|---|
| `user_status_enum` | `active`, `locked` |
| `product_status_enum` | `draft`, `active`, `inactive` |
| `discount_type_enum` | `fixed`, `percent` |
| `order_status_enum` | `pending`, `preparing`, `cancel_requested`, `shipping`, `delivered`, `cancelled` |
| `payment_method_enum` | `cod`, `payos` |
| `payment_status_enum` | `unpaid`, `paid` |
| `payment_attempt_status_enum` | `pending`, `paid`, `cancelled`, `expired`, `failed` |
| `return_type_enum` | `exchange`, `refund` |
| `return_status_enum` | `pending`, `approved`, `rejected`, `completed` |
| `review_status_enum` | `visible`, `hidden` |

## Phân nhóm bảng

| TableGroup | Bảng |
|---|---|
| `auth_and_users` | `roles`, `users`, `password_resets`, `user_addresses` |
| `catalog_and_inventory` | `categories`, `products`, `colors`, `sizes`, `product_variants`, `product_images` |
| `cart_and_promotions` | `carts`, `cart_items`, `coupons` |
| `orders_and_fulfillment` | `orders`, `order_items`, `order_status_histories`, `payments`, `payment_webhook_events` |
| `after_sales` | `return_requests`, `return_request_items`, `return_request_images`, `reviews` |
| `system_config` | `store_settings` |

## `roles`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `int` | No | — | PK, AUTO_INCREMENT | — |
| `code` | `varchar(50)` | No | — | UNIQUE | customer, staff, admin |
| `name` | `varchar(100)` | No | — | — | — |
| `description` | `varchar(255)` | Yes | — | — | — |

**Indexes trong DBML:** Không khai báo index block riêng.

## `users`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `role_id` | `int` | No | — | FK → `roles.id`, INDEX role_id | — |
| `full_name` | `varchar(120)` | No | — | — | — |
| `email` | `varchar(150)` | No | — | UNIQUE | — |
| `phone` | `varchar(20)` | Yes | — | UNIQUE | — |
| `password_hash` | `varchar(255)` | No | — | — | — |
| `status` | `user_status_enum` | No | 'active' | INDEX status | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `role_id`; `status`

## `password_resets`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `user_id` | `bigint` | No | — | FK → `users.id`, INDEX user_id | — |
| `token_hash` | `varchar(255)` | No | — | UNIQUE | — |
| `expires_at` | `timestamp` | No | — | INDEX expires_at | — |
| `used_at` | `timestamp` | Yes | — | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `user_id`; `expires_at`

## `user_addresses`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `user_id` | `bigint` | No | — | FK → `users.id`, INDEX user_id | — |
| `recipient_name` | `varchar(120)` | No | — | — | — |
| `recipient_phone` | `varchar(20)` | No | — | — | — |
| `province` | `varchar(100)` | No | — | — | — |
| `district` | `varchar(100)` | Yes | — | — | Nullable - ho tro ca dia gioi hanh chinh 2 cap Tinh/Thanh - Xa/Phuong |
| `ward` | `varchar(100)` | No | — | — | — |
| `street_address` | `varchar(255)` | No | — | — | — |
| `is_default` | `tinyint(1)` | No | 0 | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `user_id`

## `categories`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `int` | No | — | PK, AUTO_INCREMENT | — |
| `parent_id` | `int` | Yes | — | FK → `categories.id`, INDEX parent_id | Nullable - Self-reference cho danh muc con |
| `name` | `varchar(120)` | No | — | — | — |
| `slug` | `varchar(150)` | No | — | UNIQUE | — |
| `sort_order` | `int` | No | 0 | — | — |
| `is_active` | `tinyint(1)` | No | 1 | INDEX is_active | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `parent_id`; `is_active`

## `products`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `category_id` | `int` | No | — | FK → `categories.id`, INDEX category_id | — |
| `name` | `varchar(200)` | No | — | INDEX name | — |
| `slug` | `varchar(220)` | No | — | UNIQUE | — |
| `description` | `text` | Yes | — | — | — |
| `status` | `product_status_enum` | No | 'draft' | INDEX status | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `category_id`; `status`; `name`

## `colors`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `int` | No | — | PK, AUTO_INCREMENT | — |
| `name` | `varchar(60)` | No | — | UNIQUE | — |
| `hex_code` | `varchar(7)` | No | — | — | VD: #000000 |

**Indexes trong DBML:** Không khai báo index block riêng.

## `sizes`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `int` | No | — | PK, AUTO_INCREMENT | — |
| `name` | `varchar(30)` | No | — | UNIQUE | VD: S, M, L, XL |
| `sort_order` | `int` | No | 0 | — | — |

**Indexes trong DBML:** Không khai báo index block riêng.

## `product_variants`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `product_id` | `bigint` | No | — | FK → `products.id`, UNIQUE INDEX (product_id, color_id, size_id), INDEX product_id | — |
| `color_id` | `int` | No | — | FK → `colors.id`, UNIQUE INDEX (product_id, color_id, size_id) | — |
| `size_id` | `int` | No | — | FK → `sizes.id`, UNIQUE INDEX (product_id, color_id, size_id) | — |
| `sku` | `varchar(80)` | No | — | UNIQUE | — |
| `price` | `decimal(12,2)` | No | — | INDEX price | — |
| `stock_quantity` | `int` | No | 0 | INDEX stock_quantity | — |
| `is_active` | `tinyint(1)` | No | 1 | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `(product_id, color_id, size_id)` [unique]; `product_id`; `price`; `stock_quantity`

## `product_images`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `product_id` | `bigint` | No | — | FK → `products.id`, INDEX product_id | — |
| `color_id` | `int` | Yes | — | FK → `colors.id`, INDEX color_id | Nullable - null la anh chung, co gia tri la anh theo mau |
| `image_url` | `varchar(500)` | No | — | — | — |
| `is_primary` | `tinyint(1)` | No | 0 | — | — |
| `sort_order` | `int` | No | 0 | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `product_id`; `color_id`

## `carts`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `user_id` | `bigint` | No | — | UNIQUE, FK 1:1 → `users.id` | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** Không khai báo index block riêng.

## `cart_items`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `cart_id` | `bigint` | No | — | FK → `carts.id`, UNIQUE INDEX (cart_id, variant_id) | — |
| `variant_id` | `bigint` | No | — | FK → `product_variants.id`, UNIQUE INDEX (cart_id, variant_id), INDEX variant_id | — |
| `quantity` | `int` | No | — | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `(cart_id, variant_id)` [unique]; `variant_id`

## `coupons`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `int` | No | — | PK, AUTO_INCREMENT | — |
| `code` | `varchar(50)` | No | — | UNIQUE | — |
| `discount_type` | `discount_type_enum` | No | — | — | — |
| `discount_value` | `decimal(12,2)` | No | — | — | — |
| `max_discount_amount` | `decimal(12,2)` | Yes | — | — | Ap dung cho loai percent |
| `min_order_amount` | `decimal(12,2)` | No | 0 | — | — |
| `usage_limit` | `int` | Yes | — | — | Null = khong gioi han tong luot dung |
| `usage_limit_per_user` | `int` | Yes | — | — | Null = khong gioi han so lan moi tai khoan |
| `used_count` | `int` | No | 0 | — | — |
| `starts_at` | `timestamp` | No | — | INDEX (is_active, starts_at, expires_at) | — |
| `expires_at` | `timestamp` | No | — | INDEX (is_active, starts_at, expires_at) | — |
| `is_active` | `tinyint(1)` | No | 1 | INDEX (is_active, starts_at, expires_at) | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `(is_active, starts_at, expires_at)`

## `orders`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `order_code` | `varchar(30)` | No | — | UNIQUE | VD: ORD-20261229-0001 |
| `user_id` | `bigint` | No | — | FK → `users.id`, INDEX user_id | — |
| `coupon_id` | `int` | Yes | — | FK → `coupons.id`, INDEX coupon_id | — |
| `coupon_code` | `varchar(50)` | Yes | — | — | Snapshot ma giam gia da ap dung luc dat |
| `recipient_name` | `varchar(120)` | No | — | — | Snapshot |
| `recipient_phone` | `varchar(20)` | No | — | — | Snapshot |
| `shipping_address` | `varchar(500)` | No | — | — | Snapshot gop tu dia chi dat hang |
| `subtotal_amount` | `decimal(12,2)` | No | — | — | — |
| `discount_amount` | `decimal(12,2)` | No | 0 | — | — |
| `shipping_fee` | `decimal(12,2)` | No | 0 | — | Snapshot phi ship co dinh luc dat |
| `total_amount` | `decimal(12,2)` | No | — | — | Tổng tiền đơn tại thời điểm đặt; COD hoặc PayOS |
| `order_status` | `order_status_enum` | No | 'pending' | INDEX order_status | — |
| `payment_method` | `payment_method_enum` | No | 'cod' | — | — |
| `payment_status` | `payment_status_enum` | No | 'unpaid' | INDEX payment_status | — |
| `customer_note` | `text` | Yes | — | — | — |
| `cancel_reason` | `varchar(255)` | Yes | — | — | — |
| `cancelled_at` | `timestamp` | Yes | — | — | — |
| `delivered_at` | `timestamp` | Yes | — | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | INDEX created_at | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `user_id`; `coupon_id`; `order_status`; `payment_status`; `created_at`

## `payments`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `order_id` | `bigint` | No | — | FK → `orders.id` | Đơn sở hữu attempt |
| `provider` | `varchar(30)` | No | 'payos' | — | Provider của attempt |
| `payos_order_code` | `bigint` | No | — | UNIQUE, CHECK > 0 | Mã attempt duy nhất gửi cho PayOS |
| `payment_link_id` | `varchar(64)` | Yes | — | UNIQUE cùng provider; INDEX | Mã payment link |
| `checkout_url` | `varchar(500)` | Yes | — | — | URL mở checkout |
| `qr_code` | `text` | Yes | — | — | Payload QR của provider |
| `amount` | `decimal(12,2)` | No | — | — | Snapshot tổng tiền đơn bằng VND |
| `status` | `payment_attempt_status_enum` | No | 'pending' | INDEX cùng order_id và expires_at | Trạng thái attempt |
| `expires_at` | `timestamp` | No | — | — | Hạn payment link |
| `paid_at` | `timestamp` | Yes | — | — | Thời điểm settlement |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | Tự cập nhật khi row đổi |

**Indexes trong DBML:** unique `payos_order_code`; unique `(provider, payment_link_id)`; `(order_id, status)`; `(status, expires_at)`; `payment_link_id`.

## `payment_webhook_events`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `provider` | `varchar(30)` | No | 'payos' | UNIQUE cùng provider_event_key | Provider nguồn |
| `provider_event_key` | `varchar(191)` | No | — | UNIQUE cùng provider | PayOS transaction reference dùng idempotency |
| `payload_sha256` | `char(64)` | No | — | — | Hash payload nhận được |
| `payos_order_code` | `bigint` | No | — | INDEX | Mã attempt liên quan; không có FK |
| `signature_valid` | `tinyint(1)` | No | — | — | Kết quả xác minh chữ ký |
| `status` | `varchar(30)` | No | — | INDEX | Trạng thái event, gồm late success |
| `payload` | `json` | No | — | — | Payload provider để đối soát |
| `processed_at` | `timestamp` | Yes | — | — | Thời điểm xử lý |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | INDEX | — |

**Indexes trong DBML:** unique `(provider, provider_event_key)`; `payos_order_code`; `status`; `created_at`.

## `order_items`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `order_id` | `bigint` | No | — | FK → `orders.id`, INDEX order_id | — |
| `variant_id` | `bigint` | No | — | FK → `product_variants.id`, INDEX variant_id | — |
| `product_name` | `varchar(200)` | No | — | — | Snapshot |
| `variant_sku` | `varchar(80)` | No | — | — | Snapshot |
| `color_name` | `varchar(60)` | No | — | — | Snapshot |
| `size_name` | `varchar(30)` | No | — | — | Snapshot |
| `unit_price` | `decimal(12,2)` | No | — | — | Snapshot gia tai thoi diem dat |
| `quantity` | `int` | No | — | — | — |

**Indexes trong DBML:** `order_id`; `variant_id`

## `order_status_histories`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `order_id` | `bigint` | No | — | FK → `orders.id`, INDEX order_id | — |
| `changed_by_user_id` | `bigint` | Yes | — | FK → `users.id`, INDEX changed_by_user_id | Null neu he thong tu cap nhat |
| `from_status` | `order_status_enum` | Yes | — | — | — |
| `to_status` | `order_status_enum` | No | — | — | — |
| `note` | `varchar(255)` | Yes | — | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `order_id`; `changed_by_user_id`

## `return_requests`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `order_id` | `bigint` | No | — | FK → `orders.id`, INDEX order_id | — |
| `request_type` | `return_type_enum` | No | — | — | — |
| `reason` | `text` | No | — | — | — |
| `status` | `return_status_enum` | No | 'pending' | INDEX status | — |
| `admin_note` | `text` | Yes | — | — | — |
| `processed_by_user_id` | `bigint` | Yes | — | FK → `users.id`, INDEX processed_by_user_id | — |
| `refund_amount` | `decimal(12,2)` | Yes | — | — | Nullable - chi dung cho case tra hang / hoan tien |
| `refund_bank_name` | `varchar(100)` | Yes | — | — | Ten ngan hang nhan hoan tien cho don COD |
| `refund_account_number` | `varchar(50)` | Yes | — | — | So tai khoan nhan hoan tien |
| `refund_account_name` | `varchar(120)` | Yes | — | — | Ten chu tai khoan nhan hoan tien |
| `refunded_at` | `timestamp` | Yes | — | — | Thoi diem da chuyen khoan hoan tien |
| `resolved_at` | `timestamp` | Yes | — | — | Thoi diem hoan tat xu ly yeu cau |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `order_id`; `status`; `processed_by_user_id`

## `return_request_items`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `return_request_id` | `bigint` | No | — | FK → `return_requests.id`, UNIQUE INDEX (return_request_id, order_item_id) | — |
| `order_item_id` | `bigint` | No | — | FK → `order_items.id`, UNIQUE INDEX (return_request_id, order_item_id), INDEX order_item_id | — |
| `exchange_variant_id` | `bigint` | Yes | — | FK → `product_variants.id`, INDEX exchange_variant_id | Nullable - bien the muon doi sang khi request_type = exchange |
| `quantity` | `int` | No | — | — | — |
| `resolution_note` | `varchar(255)` | Yes | — | — | — |

**Indexes trong DBML:** `(return_request_id, order_item_id)` [unique]; `order_item_id`; `exchange_variant_id`

## `return_request_images`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `return_request_id` | `bigint` | No | — | FK → `return_requests.id`, INDEX return_request_id | — |
| `image_url` | `varchar(500)` | No | — | — | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `return_request_id`

## `reviews`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `id` | `bigint` | No | — | PK, AUTO_INCREMENT | — |
| `order_item_id` | `bigint` | No | — | UNIQUE, FK 1:1 → `order_items.id` | Rang buoc moi dong da mua chi danh gia 1 lan |
| `product_id` | `bigint` | No | — | FK → `products.id`, INDEX (product_id, status) | Controlled denormalization de query nhanh theo san pham |
| `user_id` | `bigint` | No | — | FK → `users.id`, INDEX user_id | Controlled denormalization de query nhanh theo khach hang |
| `rating` | `tinyint` | No | — | — | 1 den 5 sao |
| `comment` | `text` | Yes | — | — | — |
| `status` | `review_status_enum` | No | 'visible' | INDEX (product_id, status) | — |
| `moderated_by_user_id` | `bigint` | Yes | — | FK → `users.id`, INDEX moderated_by_user_id | — |
| `created_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** `(product_id, status)`; `user_id`; `moderated_by_user_id`

## `store_settings`

| Cột | Kiểu MySQL | Nullable | Mặc định | Ràng buộc/Index | Ghi chú nghiệp vụ |
|---|---|---:|---|---|---|
| `setting_key` | `varchar(100)` | No | — | PK | VD: shipping_flat_fee, store_phone, return_policy |
| `setting_value` | `text` | No | — | — | — |
| `description` | `varchar(255)` | Yes | — | — | — |
| `updated_by_user_id` | `bigint` | Yes | — | FK → `users.id` | — |
| `updated_at` | `timestamp` | No | `CURRENT_TIMESTAMP` | — | — |

**Indexes trong DBML:** Không khai báo index block riêng.

## Quan hệ (FK)

Mọi quan hệ dưới đây được chép từ `Ref` trong DBML. Dấu `1:1` là DBML one-to-one; uniqueness bổ sung nằm ở cột/index tương ứng.

- `users.role_id` N:1 → `roles.id`
- `password_resets.user_id` N:1 → `users.id`
- `user_addresses.user_id` N:1 → `users.id`
- `categories.parent_id` N:1 → `categories.id`
- `products.category_id` N:1 → `categories.id`
- `product_variants.product_id` N:1 → `products.id`
- `product_variants.color_id` N:1 → `colors.id`
- `product_variants.size_id` N:1 → `sizes.id`
- `product_images.product_id` N:1 → `products.id`
- `product_images.color_id` N:1 → `colors.id`
- `carts.user_id` 1:1 → `users.id`
- `cart_items.cart_id` N:1 → `carts.id`
- `cart_items.variant_id` N:1 → `product_variants.id`
- `orders.user_id` N:1 → `users.id`
- `orders.coupon_id` N:1 → `coupons.id`
- `order_items.order_id` N:1 → `orders.id`
- `order_items.variant_id` N:1 → `product_variants.id`
- `order_status_histories.order_id` N:1 → `orders.id`
- `order_status_histories.changed_by_user_id` N:1 → `users.id`
- `return_requests.order_id` N:1 → `orders.id`
- `return_requests.processed_by_user_id` N:1 → `users.id`
- `return_request_items.return_request_id` N:1 → `return_requests.id`
- `return_request_items.order_item_id` N:1 → `order_items.id`
- `return_request_items.exchange_variant_id` N:1 → `product_variants.id`
- `return_request_images.return_request_id` N:1 → `return_requests.id`
- `reviews.order_item_id` 1:1 → `order_items.id`
- `reviews.product_id` N:1 → `products.id`
- `reviews.user_id` N:1 → `users.id`
- `reviews.moderated_by_user_id` N:1 → `users.id`
- `store_settings.updated_by_user_id` N:1 → `users.id`
