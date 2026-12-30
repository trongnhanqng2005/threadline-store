# Concurrency & Migrations — schema V1.2

**Nguồn schema:** [`database/schema.dbml`](../../database/schema.dbml). Tài liệu nêu cách dùng các cột/index đã khai báo; không tạo hoặc ngầm thêm bảng/cột SQL.

## Checkout: transaction và row locking

Checkout chạy trong một PDO transaction trên MySQL/InnoDB:

1. Validate cart/address/coupon request ở service; không nhận giá/tổng từ client làm giá trị chuẩn.
2. Đọc các `cart_items`, gom `variant_id` và khóa các dòng `product_variants` bằng `SELECT ... FOR UPDATE`, theo `id` tăng dần để mọi request lấy lock cùng thứ tự.
3. Kiểm tra `product_variants.is_active`, số lượng và `stock_quantity`. Tính tiền bằng `product_variants.price` đọc trong transaction.
4. Nếu có coupon, khóa coupon theo ID bằng `SELECT ... FOR UPDATE`. Kiểm tra `coupons.is_active`, `starts_at`, `expires_at`, `min_order_amount`, discount fields, `usage_limit` và quota per-user.
5. `usage_limit` tổng được so với `coupons.used_count`. Quota per-user được đếm từ `orders` theo `(user_id, coupon_id)` vì schema không có bảng coupon usage riêng. Lock coupon tuần tự hóa checkout dùng cùng coupon trước khi đếm/tăng.
6. Tạo `orders` với `coupon_id` và `coupon_code` snapshot, recipient/address/amount snapshots; tạo `order_items` với product/variant/price snapshots.
7. Trừ `product_variants.stock_quantity` theo quantity và tăng `coupons.used_count` đúng một lần nếu coupon được dùng. Ghi đơn và side effects trong cùng transaction.
8. Commit khi mọi thao tác thành công. Thiếu hàng, coupon sai/hết hạn/quota hoặc lỗi ghi dữ liệu phải rollback toàn bộ.

Điều kiện giảm tồn nên được bảo vệ cả bởi row lock lẫn câu update có guard (`stock_quantity >= requested_quantity`) và xác nhận affected rows. Giá trị decimal/tính làm tròn phải thống nhất ở API/business rules.

### Coupon usage

- `coupons.used_count` là bộ đếm tổng lượt đã tiêu thụ; `usage_limit` nullable nghĩa là không có giới hạn tổng.
- `usage_limit_per_user` nullable nghĩa là không có giới hạn từng tài khoản. Nếu có giới hạn, đếm `orders` theo `user_id` + `coupon_id` đang được khóa trước khi insert order.
- `orders.coupon_id` lưu liên kết; `orders.coupon_code` giữ mã snapshot. Không thêm bảng usage ngoài schema V1.1.
- Cần quyết định rõ quota theo user có tính các đơn `cancelled` hay không. Schema không lưu thời điểm coupon được giải phóng; baseline an toàn là mỗi lần đặt thành công tiêu thụ lượt và không tự giảm `used_count` khi hủy nếu chưa có chính sách khác.

## Hủy đơn và hoàn tồn

1. Bắt đầu transaction, khóa `orders` row; chỉ chấp nhận order ở `pending`, `preparing` hoặc `cancel_requested` theo business transition.
2. Nếu chỉ mới có yêu cầu, chuyển `order_status` sang `cancel_requested`, ghi `order_status_histories` (from/to, actor; actor có thể null cho hệ thống), chưa hoàn tồn.
3. Khi Admin/Staff chấp nhận hủy, khóa order items và các `product_variants` liên quan theo variant ID tăng dần.
4. Chuyển order sang `cancelled`, đặt `cancel_reason`/`cancelled_at` khi phù hợp, cộng lại từng `order_items.quantity` vào `stock_quantity`, ghi history và commit cùng transaction.
5. Guard chuyển trạng thái phải bảo đảm chỉ một request có thể đổi sang `cancelled`; request lặp không được cộng tồn lần hai.

Không hoàn tồn cho `shipping`/`delivered` bằng luồng cancellation. Trạng thái thu COD nằm riêng ở `orders.payment_status`; hủy không tự đổi `paid` thành `unpaid` hay đánh dấu refund. Hoàn tiền COD thuộc `return_requests` (`refund_amount`, `refund_bank_name`, `refund_account_number`, `refund_account_name`, `refunded_at`).

## PayOS attempt, event idempotency và expiry

- Migration `004_payos_payments.sql` thay enum phương thức đơn thành `cod|payos`, tạo `payments` cho attempt/provider link và `payment_webhook_events` cho event đối soát. `payos_order_code` duy nhất/toàn cục và dương; `(provider,payment_link_id)` và `(provider,provider_event_key)` duy nhất. `payment_webhook_events.payos_order_code` không khai báo FK nên late success vẫn có thể được ghi sau khi attempt/order đã terminal.
- PayOS checkout vẫn tạo `orders` và `order_items`, reserve inventory, rồi xử lý giỏ trong transaction hiện hành; attempt ghi tổng tiền snapshot. Không tin amount client hoặc URL return. Settlement chỉ đổi payment state và attempt/event; không tự đẩy fulfillment.
- Settlement cần lock order/attempt và unique provider transaction ID để chống webhook lặp. Webhook/lookup phải khớp attempt, order/reference và amount chính xác trước khi báo paid. Race giữa payment, cancel và expiry phải tuần tự hóa trên order row; việc hoàn tồn chỉ xảy ra trong cùng kết quả terminal non-paid đã xác minh và tối đa một lần.
- Đơn quá hạn phải được scheduled worker kiểm tra độc lập với browser. Worker tra cứu provider trước; full `PAID` settlement theo quy tắc chung, terminal non-paid mới cancel/restore stock; lỗi hoặc trạng thái không rõ giữ pending và reserve để retry. Opportunistic customer/staff check không thay scheduled worker. **Đường dẫn/lệnh CLI của worker chưa được xác nhận từ backend implementation; không chạy hoặc cấu hình Task Scheduler/Cron cho tới khi backend owner công bố entry point chính thức.**

## Chiến lược index theo schema

Các index đã khai báo trong DBML (Data Dictionary liệt kê đầy đủ):

- Catalog: `categories(parent_id)`, `categories(is_active)`, `products(category_id)`, `products(status)`, `products(name)`, variant composite unique `(product_id, color_id, size_id)`, `product_variants(product_id)`, `product_variants(price)`, `product_variants(stock_quantity)`, `product_images(product_id/color_id)`.
- Cart/coupon: unique `carts(user_id)`, unique `cart_items(cart_id, variant_id)`, `cart_items(variant_id)`, coupon composite `(is_active, starts_at, expires_at)`.
- Orders: `orders(user_id)`, `orders(coupon_id)`, `orders(order_status)`, `orders(payment_status)`, `orders(created_at)`, `order_items(order_id/variant_id)`, `order_status_histories(order_id/changed_by_user_id)`.
- After-sales: return request indexes theo `order_id`, `status`, `processed_by_user_id`; unique return items `(return_request_id, order_item_id)` và lookup order item/exchange variant; ảnh theo request; review composite `(product_id, status)`, `user_id`, `moderated_by_user_id` cùng unique `order_item_id`.

`products.name` có ordinary index, không phải FULLTEXT index. Search chứa chuỗi tùy ý có thể cần scan; đo query và số lượng dữ liệu trước khi đề xuất FULLTEXT hoặc external search. Các composite query như `orders(user_id, created_at)` hoặc review sort theo thời gian chưa có composite index tương ứng trong DBML; chỉ thêm qua thay đổi schema/migration có căn cứ query plan, không sửa âm thầm V1.1.

Foreign key columns và unique declarations được ghi trong Data Dictionary. DBML không khai báo delete/update actions; không giả định cascade. Khi dùng index prefix hoặc sort, kiểm tra `EXPLAIN` với dữ liệu representative.

## Quy ước SQL migration

- Lưu migration trong `/database/migrations/` theo thứ tự tên tuần tự. [`001_init_schema.sql`](../../database/migrations/001_init_schema.sql) là migration đầu tiên.
- [`003_cart_sync_receipts.sql`](../../database/migrations/003_cart_sync_receipts.sql) tạo receipt idempotency theo cart; áp dụng một lần sau schema `001` (và seed `002` nếu có) trên từng môi trường trước khi bật guest-sync clients gửi khóa.
- Một migration chỉ triển khai một thay đổi logic rõ; chạy theo thứ tự tăng dần trên mỗi môi trường và ghi nhận migration đã chạy trong cơ chế migration runner.
- Không chỉnh sửa/xóa migration đã áp dụng ở môi trường dùng chung; tạo migration mới để sửa schema.
- Migration khởi tạo và migrations tuần tự phải ánh xạ đúng `database/schema.dbml` V1.2. Schema change cần cập nhật DBML và ADR/spec trước khi viết migration.
- [`004_payos_payments.sql`](../../database/migrations/004_payos_payments.sql) triển khai PayOS attempts/events sau `001`, seed `002` nếu môi trường cần fixture, và `003_cart_sync_receipts.sql`. Không chỉnh migration đã áp dụng; không drop payment history trong rollback sau giao dịch thật.
- Chạy `001_init_schema.sql` một lần trên database mới bằng MySQL client. DDL MySQL có implicit commit. Ghi nhận migration đã áp dụng trước khi chuyển sang migration tiếp theo. Xem [hướng dẫn local](../operations/README.md).
