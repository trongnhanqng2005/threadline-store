# ERD Overview — schema V1.2

**Nguồn chuẩn:** [`database/schema.dbml`](../../database/schema.dbml)  
**Trạng thái:** Đã đối chiếu trực tiếp với DBML sau migration 004
**Quy mô:** 23 bảng, 10 enum, 6 nhóm `TableGroup`.

## Sơ đồ ER rút gọn

Sơ đồ phản ánh toàn bộ bảng và quan hệ `Ref` được khai báo trong DBML. `store_settings` cũng được thể hiện dù chỉ là bảng cấu hình.

```mermaid
erDiagram
    roles ||--o{ users : role_id
    users ||--o{ password_resets : user_id
    users ||--o{ user_addresses : user_id
    categories o|--o{ categories : parent_id
    categories ||--o{ products : category_id
    products ||--o{ product_variants : product_id
    colors ||--o{ product_variants : color_id
    sizes ||--o{ product_variants : size_id
    products ||--o{ product_images : product_id
    colors o|--o{ product_images : color_id
    users ||--o| carts : user_id
    carts ||--o{ cart_items : cart_id
    product_variants ||--o{ cart_items : variant_id
    users ||--o{ orders : user_id
    coupons o|--o{ orders : coupon_id
    orders ||--o{ order_items : order_id
    product_variants ||--o{ order_items : variant_id
    orders ||--o{ order_status_histories : order_id
    users o|--o{ order_status_histories : changed_by_user_id
    orders ||--o{ payments : order_id
    orders ||--o{ return_requests : order_id
    users o|--o{ return_requests : processed_by_user_id
    return_requests ||--o{ return_request_items : return_request_id
    order_items ||--o{ return_request_items : order_item_id
    product_variants o|--o{ return_request_items : exchange_variant_id
    return_requests ||--o{ return_request_images : return_request_id
    order_items ||--o| reviews : order_item_id
    products ||--o{ reviews : product_id
    users ||--o{ reviews : user_id
    users o|--o{ reviews : moderated_by_user_id
    users o|--o{ store_settings : updated_by_user_id
```

Ảnh `docs/assets/erd.png` chưa có trong workspace nên không nhúng link ảnh; sơ đồ Mermaid phía trên là sơ đồ hiển thị tại chỗ. Có thể bổ sung PNG sau mà không thay DBML.

## Phân hệ và bảng

| Phân hệ (`TableGroup`) | Bảng | Trách nhiệm |
|---|---|---|
| `auth_and_users` | `roles`, `users`, `password_resets`, `user_addresses` | Vai trò, tài khoản, reset token và địa chỉ nhận hàng |
| `catalog_and_inventory` | `categories`, `products`, `colors`, `sizes`, `product_variants`, `product_images` | Catalog, danh mục phân cấp, option sản phẩm, SKU/tồn kho và ảnh |
| `cart_and_promotions` | `carts`, `cart_items`, `coupons` | Giỏ, số lượng variant và coupon/giới hạn sử dụng |
| `orders_and_fulfillment` | `orders`, `order_items`, `order_status_histories`, `payments`, `payment_webhook_events` | Đơn COD/PayOS, snapshot dòng hàng, lịch sử trạng thái và đối soát thanh toán |
| `after_sales` | `return_requests`, `return_request_items`, `return_request_images`, `reviews` | Đổi/trả, ảnh minh họa, review sau mua |
| `system_config` | `store_settings` | Cấu hình key/value và người cập nhật |

Toàn bộ columns, kiểu, nullable, default, constraint/index và enum values nằm trong [Data Dictionary](02-data-dictionary.md).

## Enum

DBML định nghĩa chính xác các enum sau:

| Enum | Values |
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

## Khóa và index quan trọng

- `roles.code`, `users.email`, `users.phone`, `password_resets.token_hash`, category/product slug, color/size name, variant SKU, coupon code và order code là unique theo field declarations.
- `carts.user_id` là unique (tối đa một cart/user). `reviews.order_item_id` là unique (mỗi order item đánh giá tối đa một lần).
- Composite unique: `product_variants(product_id, color_id, size_id)`, `cart_items(cart_id, variant_id)`, `return_request_items(return_request_id, order_item_id)`.
- `reviews(product_id, status)` là composite index không unique; `coupons(is_active, starts_at, expires_at)` là index phục vụ kiểm tra hiệu lực.
- Các index đơn và foreign key đầy đủ được ghi ở [Data Dictionary](02-data-dictionary.md). DBML không khai báo `ON DELETE`/`ON UPDATE`; không suy ra cascade behavior.

## Chuẩn hóa 3NF và chủ đích snapshot

- **Lookup tách riêng:** `roles`, `colors`, `sizes` lưu danh mục dùng chung; `users`, `product_variants` tham chiếu lookup thay vì lặp mô tả.
- **Quan hệ nhiều-một/nhiều dòng tách riêng:** ảnh sản phẩm, cart items, order items, return request items và ảnh đổi trả là các bảng riêng. `return_request_items` cho phép yêu cầu xử lý theo từng dòng đã mua.
- **Không lưu giá trong `cart_items`:** giỏ chứa `variant_id` và `quantity`; backend phải đọc giá/tồn hiện hành ở checkout.
- **Snapshot có chủ đích:** `orders` lưu coupon code, recipient, địa chỉ gộp và các amount; `order_items` lưu product name, SKU, color/size name và unit price. Đây là dữ liệu lịch sử tại thời điểm đặt, không phải bản sao catalog hiện hành.
- **Controlled denormalization ở `reviews`:** `product_id` và `user_id` được lưu cùng `order_item_id` để query nhanh theo sản phẩm/người dùng. Service phải xác thực order item thực sự thuộc product/user đó; DBML không có composite FK để tự bảo đảm điều kiện xuyên bảng này.
- **Địa giới:** `user_addresses.district` nullable theo note của schema, cho phép mô hình địa giới hai cấp tỉnh/thành – xã/phường; `province` và `ward` vẫn `not null`.
- **Đổi hàng:** `return_request_items.exchange_variant_id` nullable; schema note nói dùng cho request exchange. Service cần kiểm tra `request_type` và tương thích variant.
- **Hoàn COD:** các cột `refund_amount`, `refund_bank_name`, `refund_account_number`, `refund_account_name`, `refunded_at` nullable trong `return_requests`; dữ liệu chỉ dùng cho trả/hoàn theo note. API/Admin phải giới hạn quyền xem và tránh log thông tin tài khoản.

## Giới hạn được xác định bởi schema

- Schema không có bảng usage coupon riêng. Có thể tính lượt dùng theo user từ các `orders` có cùng `user_id` và `coupon_id`, còn `coupons.used_count` là bộ đếm tổng; transaction phải khóa coupon trước khi kiểm tra/tăng để serialize checkout cùng coupon. Chính sách có tính đơn `cancelled` vào quota hay không chưa được lưu thành field và cần được chốt trong business/API contract.
- `orders` tham chiếu coupon hiện hành qua nullable `coupon_id` và lưu `coupon_code` snapshot; sau khi xóa coupon, hành vi delete/FK chưa quy định trong DBML.
- Các note `nullable` trong source như `district`, `exchange_variant_id`, refund columns phù hợp với việc không có `[not null]`; Data Dictionary phản ánh Nullable = Yes.
