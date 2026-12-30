# Business Rules & Flows — V1

## Slice 4 implementation note

The branch contains initial admin order list/detail, delivery-state, cancellation-resolution and COD operations. The full Slice 4 acceptance scope is not yet implemented: catalog CRUD/image handling and comprehensive Integration/E2E scenarios remain outstanding. The following business rules remain authoritative; this note does not assert runtime verification.

## Business Rules

| Mã | Quy tắc |
|---|---|
| `BR-01` | SKU, giá và tồn thuộc từng biến thể màu/size. Chỉ biến thể hoạt động được mua; số lượng yêu cầu phải hợp lệ và không vượt tồn có thể giữ. |
| `BR-02` | Backend tính lại giá hàng, giảm giá coupon (khi coupon được triển khai), phí vận chuyển cố định và tổng đơn COD/PayOS. Không tin tổng do client gửi. Trong Slice 3, coupon được hoãn và discount là `0.00`; phí vận chuyển lấy từ `store_settings`. |
| `BR-03` | Khi tạo đơn, lưu snapshot nhận hàng và dòng hàng/giá để thay đổi catalog hoặc địa chỉ sau đó không làm đổi lịch sử đơn. |
| `BR-04` | Đặt hàng và trừ tồn phải nguyên tử. Cập nhật tồn chỉ thành công nếu đủ số lượng trong lúc khóa dòng biến thể. |
| `BR-05` | Khi coupon được triển khai, coupon phải đang hiệu lực và đạt điều kiện. `usage_limit` giới hạn tổng lượt; `usage_limit_per_user` giới hạn cho một người dùng. Kiểm tra và tăng `used_count` trong cùng transaction với tạo đơn. Coupon được hoãn khỏi Slice 3. |
| `BR-06` | Đơn đi theo trạng thái `pending` → `preparing` → `shipping` → `delivered`; khách chỉ gửi yêu cầu hủy từ `pending`, chuyển sang `cancel_requested`. Staff/Admin chỉ được duyệt thành `cancelled` hoặc từ chối về trạng thái nguồn đã ghi trong history (Slice 4 hiện là `pending`); lý do yêu cầu nằm trong dữ liệu/history đã lưu, note từ chối bắt buộc và được ghi vào history. Slice 4 không cho Staff/Admin hủy trực tiếp từ `pending`/`preparing`; không hủy từ `shipping`/`delivered`. Không đồng nhất trạng thái đơn và trạng thái thanh toán. |
| `BR-07` | Chỉ hoàn tồn khi yêu cầu hủy được Staff/Admin chấp nhận trước khi giao; hoàn đúng số lượng mỗi biến thể và chỉ một lần. Tồn vẫn được giữ khi khách gửi yêu cầu hủy hoặc khi yêu cầu bị từ chối. Chuyển trạng thái, ghi history và hoàn tồn khi duyệt phải nguyên tử hoặc có idempotency tương đương. Đơn đã giao không dùng luồng hủy để hoàn hàng. |
| `BR-08` | Yêu cầu đổi/trả chỉ được gửi trong 7 ngày sau `delivered_at`; yêu cầu có thể chọn từng `order_item`, kèm ảnh; đổi hàng có thể nêu `exchange_variant_id`. |
| `BR-09` | Với hoàn tiền COD, thông tin ngân hàng cần thiết được gắn với yêu cầu trả hàng và chỉ Admin/nhân viên có quyền xử lý được xem; ghi nhận số tiền và kết quả hoàn. |
| `BR-10` | Một dòng hàng đủ điều kiện chỉ được đánh giá một lần bởi chủ đơn; backend kiểm tra quan hệ người dùng–đơn–dòng hàng. |
| `BR-11` | Upload ảnh phải xác thực loại/nội dung/kích thước ở server, đổi tên an toàn, không thực thi file tải lên và giới hạn quyền truy cập; chỉ ghi metadata sau khi file lưu thành công. |
| `BR-12` | Với COD, chỉ được chuyển `payment_status` từ `unpaid` sang `paid` bằng thao tác riêng sau khi `order_status=delivered`. Chuyển đơn sang `delivered` không tự xác nhận đã thu tiền; không có đường chuyển `paid` về `unpaid`. |
| `BR-13` | PayOS chỉ được settlement bởi webhook có HMAC hợp lệ hoặc provider lookup đã xác minh, khớp chính xác attempt/đơn/số tiền và báo `PAID` đầy đủ. Return URL không phải bằng chứng; settlement không đổi `order_status`. Staff không được tự ghi PayOS thành paid. |
| `BR-14` | Mọi reconciliation expiry phải xác minh provider trước khi hủy/hoàn tồn. Provider uncertainty giữ đơn pending và tồn đã reserve; terminal non-paid verified mới được hủy và hoàn tồn đúng một lần. Late verified success trên đơn đã hủy được lưu để đối soát, không tự mở lại đơn hoặc tự hoàn tiền. |

## Sequence: đặt hàng COD

```mermaid
sequenceDiagram
    actor C as Customer
    participant UI as Storefront
    participant API as Backend API
    participant DB as MySQL
    C->>UI: Xem lại giỏ và chọn địa chỉ
    UI->>API: Preview với address id trên cart đã xác thực
    API->>DB: BEGIN
    API->>DB: Khóa cart, đọc dòng hàng / biến thể theo thứ tự variant
    DB-->>API: Biến thể, giá hiện tại, tồn kho
    API->>API: Tính subtotal, discount = 0, shipping từ store_settings, total và quote_token
    API-->>UI: Báo giá và quote_token
    C->>UI: Xác nhận lại báo giá
    UI->>API: Tạo đơn với address id + quote_token
    API->>DB: BEGIN; khóa cart và biến thể, tính lại quote
    API->>API: So sánh quote_token; mismatch trả 409 CHECKOUT_CHANGED
    API->>DB: Tạo orders + order_items snapshot
    API->>DB: Trừ product_variants.stock_quantity
    API->>DB: Ghi lịch sử pending và xóa cart items trong cùng transaction
    API->>DB: COMMIT
    API-->>UI: Mã đơn + trạng thái ban đầu + tổng COD
    UI-->>C: Hiển thị xác nhận đặt hàng
    Note over API,DB: Bất kỳ lỗi kiểm tra/ghi nào đều ROLLBACK toàn bộ
```

## State: `order_status`

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> preparing: Staff/Admin xác nhận
    preparing --> shipping: Bàn giao vận chuyển
    shipping --> delivered: Giao thành công
    pending --> cancel_requested: Customer yêu cầu hủy (Slice 3)
    cancel_requested --> cancelled: Staff/Admin duyệt yêu cầu (Slice 4)
    cancel_requested --> pending: Staff/Admin từ chối; khôi phục from_status đã lưu, note bắt buộc (Slice 4)
    delivered --> [*]
    cancelled --> [*]
```

Các chuyển trạng thái cần được giới hạn ở backend. Slice 4 không có đường hủy trực tiếp do Staff/Admin khởi tạo từ `pending`/`preparing`, và không có đường hủy từ `shipping`/`delivered`. Quyết định từ chối chỉ hợp lệ khi target khớp `from_status` đã lưu trong yêu cầu; hiện API chỉ nhận yêu cầu từ `pending`. `payment_status` là state machine riêng và tuân theo `BR-12`.

## State: `return_requests.status`

Các giá trị đúng theo `return_status_enum` trong DBML V1.2:

```mermaid
stateDiagram-v2
    [*] --> pending: Customer gửi yêu cầu
    pending --> approved: Staff/Admin chấp nhận
    pending --> rejected: Staff/Admin từ chối
    approved --> completed: Đổi hàng hoặc hoàn tiền hoàn tất
    rejected --> [*]
    completed --> [*]
```

## State transition matrix

| Trạng thái hiện tại | Hành động | Trạng thái mới | Người thực hiện | Tác động tồn kho/thanh toán |
|---|---|---|---|---|
| — | Tạo đơn COD/PayOS thành công | `pending` | Customer (qua backend) | Trừ tồn nguyên tử; coupon được tính lượt; thanh toán chưa thu; PayOS tạo attempt |
| `pending` | Xác nhận chuẩn bị | `preparing` | Staff/Admin | Không đổi tồn; không tự đánh dấu COD đã thu |
| `preparing` | Bàn giao vận chuyển | `shipping` | Staff/Admin | Không đổi tồn; tiền COD đang chờ thu |
| `shipping` | Xác nhận giao thành công | `delivered` | Staff/Admin/luồng giao nhận có quyền | Không hoàn tồn; không tự đổi payment status |
| `pending` | Customer gửi yêu cầu hủy | `cancel_requested` | Customer | Chưa hoàn tồn; lưu lý do vào `orders.cancel_reason` và history note |
| `cancel_requested` | Chấp nhận hủy | `cancelled` | Staff/Admin | Ghi history và hoàn tồn đúng một lần trong cùng transaction |
| `cancel_requested` | Từ chối, tiếp tục đơn | `from_status` đã ghi trong history (hiện là `pending`) | Staff/Admin | Note từ chối bắt buộc và ghi vào history; không đổi tồn/thanh toán |
| `delivered`, payment `unpaid` | Ghi nhận đã thu COD | payment `paid`; order status giữ `delivered` | Staff/Admin | Thao tác riêng sau giao thành công; không có reversal về `unpaid` |
| `pending`, PayOS attempt `pending` | Webhook/lookup khớp báo `PAID` | payment `paid`; order status giữ nguyên | PayOS verified event hoặc provider reconciliation | Ghi event/attempt idempotently; không tự chuyển fulfillment |
| `pending`, PayOS attempt hết hạn | Provider verified terminal non-paid | order `cancelled`; attempt terminal; payment status giữ chưa thu | Scheduled worker hoặc opportunistic reconciliation | Hoàn tồn đã reserve đúng một lần; uncertainty giữ pending |
| — | Gửi yêu cầu đổi/trả đủ điều kiện | `pending` | Customer | Không tự hoàn tồn; không tự hoàn tiền |
| `pending` | Chấp nhận yêu cầu | `approved` | Staff/Admin | Chưa tự hoàn tồn/hoàn tiền |
| `pending` | Từ chối yêu cầu | `rejected` | Staff/Admin | Không đổi tồn/thanh toán |
| `approved` | Xác nhận đổi/hoàn đã hoàn tất | `completed` | Staff/Admin | Cập nhật kết quả theo request type, ghi nhận đúng một lần |

## Ghi chú ranh giới

- `order_status` và `payment_status` không thay thế nhau.
- Chuyển trạng thái và side effect tồn kho phải cùng transaction hoặc có cơ chế idempotency tương đương.
- Mọi action bị từ chối do transition không hợp lệ phải trả lỗi có thể xử lý, không để trạng thái/tồn cập nhật một phần.
