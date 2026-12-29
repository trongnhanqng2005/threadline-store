# API Conventions — V1

## Versioning và REST

- Base path: `/api/v1`; production cùng origin của storefront, development đi qua Vite proxy `/api`.
- Dùng resource nouns số nhiều, HTTP semantics chuẩn. JSON request/response dùng `Content-Type: application/json; charset=utf-8`, trừ upload `multipart/form-data`.
- Field dùng `snake_case` để đồng nhất tên cột/enum trong `database/schema.dbml`; API không expose password hash, token hash hoặc dữ liệu nội bộ không cần thiết.
- ID là chuỗi số trong path/JSON để tránh mất chính xác `bigint` trong JavaScript. `decimal(12,2)` trả JSON number theo V1 contract; client không dùng float để tự tính tổng, chỉ hiển thị.
- Success dùng `200` khi đọc/cập nhật, `201` khi tạo resource, `204` chỉ khi endpoint nêu rõ không trả body. Error luôn có envelope thống nhất.

## Response envelope

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {}
}
```

Lỗi:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dữ liệu gửi lên chưa hợp lệ.",
    "details": { "fields": { "email": ["Email không hợp lệ."] } }
  },
  "meta": {}
}
```

`error.details` có thể là object rỗng; production không trả stack trace, SQL hay secret.

## Health check

`GET /api/v1/health` là endpoint hạ tầng công khai. Nó trả `200` với `data: { "status": "ok" }` sau khi `SELECT 1` qua PDO MySQL thành công. Nếu kết nối hoặc truy vấn MySQL thất bại, API trả `503 DATABASE_UNAVAILABLE` theo envelope chuẩn.

## JWT và quyền

- Private endpoint gửi `Authorization: Bearer <access_token>`.
- Role lưu trong `roles.code`: `customer`, `staff`, `admin`. `guest` là caller chưa xác thực, không phải role row.
- Không tin role từ request body. Backend xác minh JWT, role hiện hành/active user và quyền endpoint; ownership phải kiểm tra theo `users.id`.
- `POST /auth/logout` xóa token phía client. Schema V1.1 không có bảng session/revocation/refresh token; token bị đánh cắp còn hiệu lực tới expiry nếu user chưa bị khóa. `JWT_SECRET` phải có tối thiểu 32 bytes. Login không ghi nhớ mặc định 3600 giây (`JWT_TTL_SECONDS`, tối đa 3600); login ghi nhớ mặc định 604800 giây (`JWT_REMEMBER_TTL_SECONDS`, tối đa 604800) và TTL ghi nhớ phải lớn hơn TTL thường. Cả hai có thể cấu hình xuống từ mặc định nhưng không thể tăng quá giới hạn. Xem [Auth & Customer API](01-auth-and-customer.md) và [Operations](../operations/README.md).
- JWT không dùng cookie; vì vậy không bật CORS credentials. Production chỉ HTTPS.

## Phân trang, tìm kiếm, lọc, sắp xếp

List endpoint nhận `page` mặc định `1`, `limit` mặc định `20`, giới hạn `1..100`. Response `meta`:

```json
{"page":1,"limit":20,"total":87,"total_pages":5}
```

Tìm kiếm dùng `q`; filter và `sort_by` chỉ nhận allowlist endpoint công bố, `sort_order=asc|desc`. Invalid page/limit/sort/filter trả `422 VALIDATION_ERROR`. Pagination total là số item sau filter trước pagination. Catalog có thể không đảm bảo snapshot nhất quán giữa nhiều page nếu dữ liệu đổi trong lúc người dùng duyệt.

## Định dạng tiền và thời gian

- Giá/amount trong JSON là decimal string với hai chữ số thập phân (ví dụ `"125000.00"`) để giữ độ chính xác qua JavaScript; biểu diễn VND là do presentation layer định dạng.
- Timestamp trả ISO-8601 có timezone, ví dụ `2026-12-29T08:30:00+07:00`; request timestamp nếu có cũng phải ISO-8601. Các ngày nghiệp vụ dùng timezone `Asia/Ho_Chi_Minh` (UTC+07); mỗi PDO MySQL connection đặt session `time_zone` thành `+07:00` để so sánh ngày và đọc/ghi `TIMESTAMP` nhất quán giữa các môi trường.
- Date window report dùng `from`/`to` ISO-8601; `from <= to`.

## Upload ảnh

- Gửi `multipart/form-data`; field file nêu tại endpoint. Giới hạn bytes, MIME thực qua `finfo_file`, allowlist image format và giới hạn số file phải cấu hình ở server.
- Không chấp nhận tên file/path từ client làm storage path. Response trả `image_url`/resource metadata; Nginx phục vụ `/uploads/` tĩnh và chặn PHP execution.
- Upload lỗi trả `422 FILE_INVALID` hoặc `413 FILE_TOO_LARGE`; không lưu metadata khi file chưa lưu thành công.

## HTTP status và error codes

| HTTP | Dùng khi | Error codes thường gặp |
|---|---|---|
| `400` | JSON/multipart malformed hoặc request protocol sai | `BAD_REQUEST`, `MALFORMED_JSON` |
| `401` | Thiếu/hết hạn/sai JWT hoặc credential không hợp lệ | `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED` |
| `403` | Đã xác thực nhưng sai role/khóa tài khoản | `FORBIDDEN`, `ACCOUNT_LOCKED` |
| `404` | Resource không tồn tại hoặc không thuộc caller | `NOT_FOUND` |
| `405` | Route tồn tại nhưng không hỗ trợ phương thức | `METHOD_NOT_ALLOWED` |
| `409` | Trạng thái hiện tại/unique/quota conflict | `CONFLICT`, `DUPLICATE_EMAIL`, `DUPLICATE_PHONE`, `DUPLICATE_SKU`, `OUT_OF_STOCK`, `COUPON_LIMIT_REACHED`, `RETURN_WINDOW_CLOSED`, `INVALID_STATE_TRANSITION`, `REVIEW_ALREADY_EXISTS`, `VARIANT_COMBINATION_EXISTS`, `RESOURCE_IN_USE`, `SELF_ROLE_CHANGE_FORBIDDEN`, `LAST_ACTIVE_ADMIN_REQUIRED` |
| `413` | File vượt giới hạn | `FILE_TOO_LARGE` |
| `422` | Field hợp lệ về cú pháp nhưng sai validation/điều kiện nghiệp vụ | `VALIDATION_ERROR`, `COUPON_INVALID`, `REVIEW_NOT_ELIGIBLE`, `FILE_INVALID` |
| `500` | Lỗi ngoài dự kiến | `INTERNAL_ERROR` |
| `503` | Kết nối database tạm thời không sẵn sàng | `DATABASE_UNAVAILABLE` |

PDO connection failures (SQLSTATE class `08` hoặc MySQL driver codes `2002`, `2003`, `2006`, `2013`) map thành `503 DATABASE_UNAVAILABLE`. Các lỗi PDO khác và lỗi không dự kiến map thành `500 INTERNAL_ERROR`; response không lộ chi tiết SQL, exception hoặc secret.

Endpoint có thể dùng code chuyên biệt cùng status thay vì `NOT_FOUND`/`CONFLICT` chung: `ADDRESS_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `PRODUCT_NOT_FOUND`, `VARIANT_NOT_FOUND`, `ORDER_ITEM_NOT_FOUND`, `DUPLICATE_SLUG`, `DUPLICATE_COLOR`, `DUPLICATE_SIZE`, `DUPLICATE_COUPON`. Các code này giữ nguyên envelope và mapping status ở bảng trên.

## CORS và development proxy

- Vite proxy map `/api` tới backend dev. Request bình thường cùng origin frontend nên không cần browser CORS.
- API xử lý `OPTIONS` preflight khi có cross-origin client, chỉ allowlist origin theo env; cho phép `Authorization`, `Content-Type`, methods đã công bố; `Vary: Origin`; không `Access-Control-Allow-Credentials`.
- Production same-origin là mặc định. Không dùng wildcard origin cho bearer-authenticated production API.

## Tính nhất quán và idempotency

- Checkout và state-changing admin operations kiểm tra current state phía server; transition invalid trả `409 INVALID_STATE_TRANSITION`.
- Với endpoint create order, client có thể gửi `Idempotency-Key` UUID. Contract chỉ chấp nhận key nếu implementation lưu/claim/replay an toàn; schema V1.1 không có bảng idempotency. Trước khi triển khai, hoặc bổ sung persistence bằng schema change có ADR, hoặc không công bố key như đảm bảo replay-safe. Trong V1 API contract hiện **không yêu cầu Idempotency-Key**.
- Client không retry mutation tự động khi kết quả không rõ; GET có thể retry theo network policy.
