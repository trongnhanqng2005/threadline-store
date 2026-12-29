# Business Rules & Flows — V1

## Business Rules

| Mã | Quy tắc |
|---|---|
| `BR-01` | SKU, giá và tồn thuộc từng biến thể màu/size. Chỉ biến thể hoạt động được mua; số lượng yêu cầu phải hợp lệ và không vượt tồn có thể giữ. |
| `BR-02` | Backend tính lại giá hàng, giảm giá coupon (khi coupon được triển khai), phí vận chuyển cố định và tổng COD. Không tin tổng do client gửi. Trong Slice 3, coupon được hoãn và discount là `0.00`; phí vận chuyển lấy từ `store_settings`. |
| `BR-03` | Khi tạo đơn, lưu snapshot nhận hàng và dòng hàng/giá để thay đổi catalog hoặc địa chỉ sau đó không làm đổi lịch sử đơn. |
| `BR-04` | Đặt hàng và trừ tồn phải nguyên tử. Cập nhật tồn chỉ thành công nếu đủ số lượng trong lúc khóa dòng biến thể. |
| `BR-05` | Khi coupon được triển khai, coupon phải đang hiệu lực và đạt điều kiện. `usage_limit` giới hạn tổng lượt; `usage_limit_per_user` giới hạn cho một người dùng. Kiểm tra và tăng `used_count` trong cùng transaction với tạo đơn. Coupon được hoãn khỏi Slice 3. |
| `BR-06` | Đơn đi theo trạng thái `pending` → `preparing` → `shipping` → `delivered`; yêu cầu hủy dùng `cancel_requested`, quyết định cuối có thể là `cancelled` nếu chuyển trạng thái hợp lệ. Trong Slice 3, khách chỉ có thể yêu cầu hủy khi đơn `pending`; duyệt/từ chối của nhân viên thuộc phạm vi sau. Không đồng nhất trạng thái đơn và trạng thái thanh toán. |
| `BR-07` | Chỉ hoàn tồn khi hủy được chấp nhận trước khi giao; hoàn đúng số lượng mỗi biến thể và chỉ một lần. Tồn vẫn được giữ khi khách gửi yêu cầu hủy. Duyệt hủy và hoàn tồn chưa thuộc Slice 3. Đơn đã giao không dùng luồng hủy để hoàn hàng. |
| `BR-08` | Yêu cầu đổi/trả chỉ được gửi trong 7 ngày sau `delivered_at`; yêu cầu có thể chọn từng `order_item`, kèm ảnh; đổi hàng có thể nêu `exchange_variant_id`. |
| `BR-09` | Với hoàn tiền COD, thông tin ngân hàng cần thiết được gắn với yêu cầu trả hàng và chỉ Admin/nhân viên có quyền xử lý được xem; ghi nhận số tiền và kết quả hoàn. |
| `BR-10` | Một dòng hàng đủ điều kiện chỉ được đánh giá một lần bởi chủ đơn; backend kiểm tra quan hệ người dùng–đơn–dòng hàng. |
| `BR-11` | Upload ảnh phải xác thực loại/nội dung/kích thước ở server, đổi tên an toàn, không thực thi file tải lên và giới hạn quyền truy cập; chỉ ghi metadata sau khi file lưu thành công. |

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
    preparing --> cancel_requested: Customer yêu cầu theo policy (ngoài Slice 3)
    cancel_requested --> cancelled: Staff/Admin chấp thuận / hủy
    cancel_requested --> pending: Staff/Admin từ chối yêu cầu (đơn đang pending)
    cancel_requested --> preparing: Staff/Admin từ chối yêu cầu (đơn đang preparing)
    pending --> cancelled: Staff/Admin hủy hợp lệ
    preparing --> cancelled: Staff/Admin hủy trước giao
    delivered --> [*]
    cancelled --> [*]
```

Các chuyển trạng thái cần được giới hạn ở backend. Không có đường chuyển hủy từ `shipping`/`delivered` trong V1 mặc định; nếu cần ngoại lệ phải bổ sung quy tắc. `payment_status` là state machine riêng; thời điểm xác nhận tiền COD cần được chốt với chính sách đối soát.

## State: `return_requests.status`

Các giá trị đúng theo `return_status_enum` trong DBML V1.1:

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
| — | Tạo đơn COD thành công | `pending` | Customer (qua backend) | Trừ tồn nguyên tử; coupon được tính lượt; thanh toán chưa thu |
| `pending` | Xác nhận chuẩn bị | `preparing` | Staff/Admin | Không đổi tồn; không tự đánh dấu COD đã thu |
| `preparing` | Bàn giao vận chuyển | `shipping` | Staff/Admin | Không đổi tồn; tiền COD đang chờ thu |
| `shipping` | Xác nhận giao thành công | `delivered` | Staff/Admin/luồng giao nhận có quyền | Không hoàn tồn; cập nhật payment riêng theo chính sách COD |
| `pending` hoặc `preparing` | Customer gửi yêu cầu hủy | `cancel_requested` | Customer | Chưa hoàn tồn ở bước gửi yêu cầu |
| `cancel_requested` | Chấp nhận hủy | `cancelled` | Staff/Admin | Hoàn tồn đúng một lần; không thu COD nếu chưa giao |
| `cancel_requested` | Từ chối, tiếp tục đơn | trạng thái trước khi yêu cầu | Staff/Admin | Không đổi tồn/thanh toán |
| — | Gửi yêu cầu đổi/trả đủ điều kiện | `pending` | Customer | Không tự hoàn tồn; không tự hoàn tiền |
| `pending` | Chấp nhận yêu cầu | `approved` | Staff/Admin | Chưa tự hoàn tồn/hoàn tiền |
| `pending` | Từ chối yêu cầu | `rejected` | Staff/Admin | Không đổi tồn/thanh toán |
| `approved` | Xác nhận đổi/hoàn đã hoàn tất | `completed` | Staff/Admin | Cập nhật kết quả theo request type, ghi nhận đúng một lần |

## Ghi chú ranh giới

- `order_status` và `payment_status` không thay thế nhau.
- Chuyển trạng thái và side effect tồn kho phải cùng transaction hoặc có cơ chế idempotency tương đương.
- Mọi action bị từ chối do transition không hợp lệ phải trả lỗi có thể xử lý, không để trạng thái/tồn cập nhật một phần.
