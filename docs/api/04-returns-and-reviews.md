# Returns & Reviews API

Yêu cầu đổi/trả được tạo trong 7 ngày sau `orders.delivered_at`; chỉ chọn `order_items` thuộc đơn của customer. Enum values theo DBML: `return_type_enum = exchange|refund`, `return_status_enum = pending|approved|rejected|completed`, `review_status_enum = visible|hidden`.

Cột Success chứa JSON envelope đầy đủ; dữ liệu mô tả là ví dụ contract.

## Return requests

| FR | Method + Path | Auth / Role | Params / Request Body | Success response | Lỗi phổ biến |
|---|---|---|---|---|---|
| `FR-CUS-09` | `POST /api/v1/me/orders/{order_id}/return-requests` | Bearer / Customer | `multipart/form-data`: `request_type=exchange|refund`, `reason`, `items` JSON string array `[{"order_item_id":"11001","exchange_variant_id":"902","quantity":1}]`, optional `refund_bank_name`, `refund_account_number`, `refund_account_name`, optional repeated `images[]` | `201` `{"success":true,"data":{"id":"501","order_id":"10001","request_type":"exchange","reason":"Sai size","status":"pending","items":[{"id":"601","order_item_id":"11001","exchange_variant_id":"902","quantity":1}],"images":[{"id":"701","image_url":"/uploads/uuid.jpg"}],"created_at":"2026-12-29T08:30:00+07:00"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND`; `409 RETURN_WINDOW_CLOSED`; `413 FILE_TOO_LARGE`; `422 VALIDATION_ERROR`, `FILE_INVALID` |
| `FR-CUS-09` | `GET /api/v1/me/return-requests` | Bearer / Customer | Query `status=pending|approved|rejected|completed`, `page`, `limit` | `200` `{"success":true,"data":[{"id":"501","order_id":"10001","request_type":"refund","status":"pending","reason":"...","created_at":"2026-12-29T08:30:00+07:00"}],"error":null,"meta":{"page":1,"limit":20,"total":1,"total_pages":1}}`, pagination in `meta` | `401 UNAUTHENTICATED`; `422 VALIDATION_ERROR` |
| `FR-CUS-09` | `GET /api/v1/me/return-requests/{return_request_id}` | Bearer / Customer | Path ID | `200` `{"success":true,"data":{"id":"501","order_id":"10001","request_type":"refund","status":"approved","reason":"...","admin_note":null,"refund_amount":"120000.00","refund_bank_name":"...","refund_account_number":"...","refund_account_name":"...","refunded_at":null,"resolved_at":null,"items":[{"id":"601","order_item_id":"11001","exchange_variant_id":null,"quantity":1,"resolution_note":null}],"images":[]},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |

## Reviews

| FR | Method + Path | Auth / Role | Params / Request Body | Success response | Lỗi phổ biến |
|---|---|---|---|---|---|
| `FR-CUS-08` | `POST /api/v1/me/reviews` | Bearer / Customer | JSON `{ "order_item_id":"11001", "rating":5, "comment":"Chất vải tốt" }` | `201` `{"success":true,"data":{"id":"801","order_item_id":"11001","product_id":"101","user_id":"42","rating":5,"comment":"Chất vải tốt","status":"visible","created_at":"2026-12-29T08:30:00+07:00"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 ORDER_ITEM_NOT_FOUND`; `409 REVIEW_ALREADY_EXISTS`; `422 REVIEW_NOT_ELIGIBLE`, `VALIDATION_ERROR` |
| `FR-CUS-08` | `GET /api/v1/products/{product_id}/reviews` | Public / Guest, Customer | Query `rating`, `sort_by=created_at|rating`, `sort_order`, `page`, `limit` | `200` `{"success":true,"data":[{"id":"801","order_item_id":"11001","product_id":"101","user_id":"42","rating":5,"comment":"Chất vải tốt","status":"visible","created_at":"2026-12-29T08:30:00+07:00"}],"error":null,"meta":{"page":1,"limit":20,"total":1,"total_pages":1}}`, pagination in `meta` | `404 PRODUCT_NOT_FOUND`; `422 VALIDATION_ERROR` |

## Validation và privacy

- `request_type=exchange`: mỗi item có thể có `exchange_variant_id`; variant phải tồn tại/active và tương thích với product đã mua. `refund` không yêu cầu exchange variant.
- `refund_*` fields được nhận khi request_type là `refund`; sensitive account number chỉ trả cho chính customer và staff/admin có quyền xử lý. Không ghi giá trị đầy đủ vào logs.
- Tất cả item phải thuộc order đã giao của customer, quantity không vượt số lượng đã mua trừ lượng đã được xử lý ở yêu cầu khác. Vượt thời hạn dựa trên `delivered_at` trả `409 RETURN_WINDOW_CLOSED`.
- Có thể đính ảnh trong cùng multipart request; file checks theo [00 API Conventions](00-api-conventions.md). `return_request_images` chỉ lưu metadata sau khi file được lưu an toàn.
- Review eligibility: order item thuộc customer, parent order `delivered`, mỗi item tối đa một review (unique `reviews.order_item_id`); rating integer `1..5`. Public list chỉ trả `status=visible`.
- Schema không có field delete/retract review hoặc return request; contract không công bố delete endpoint.
