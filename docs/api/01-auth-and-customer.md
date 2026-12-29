# Auth & Customer API

Mọi response theo envelope ở [00 API Conventions](00-api-conventions.md). Path ID là chuỗi số. Các route `/me/*` chỉ trả dữ liệu thuộc principal đang xác thực.

Cột Success chứa JSON envelope đầy đủ; dữ liệu mô tả là ví dụ contract.

Trạng thái Slice 2: các endpoint đăng ký, đăng nhập, đăng xuất, hồ sơ và địa chỉ bên dưới đã có trong implementation. Endpoint quên/đặt lại mật khẩu qua email chưa được triển khai và nằm ngoài Slice 2.

| FR | Method + Path | Auth / Role | Params / Request Body | Success response | Lỗi phổ biến |
|---|---|---|---|---|---|
| `FR-CUS-01` | `POST /api/v1/auth/register` | Public / Guest | JSON `{ "full_name":"Lan Nguyen", "email":"lan@example.com", "phone":"0900000000", "password":"..." }`; phone optional/null; password at least 8 Unicode code points and at most 72 UTF-8 bytes | `201` `{"success":true,"data":{"user":{"id":"42","full_name":"Lan Nguyen","email":"lan@example.com","phone":"0900000000","role_code":"customer","status":"active"},"access_token":"<jwt>","token_type":"Bearer","expires_at":"2026-12-29T09:30:00+07:00"},"error":null,"meta":{}}` | `400 BAD_REQUEST`; `409 DUPLICATE_EMAIL`, `DUPLICATE_PHONE`; `422 VALIDATION_ERROR` |
| `FR-CUS-01` | `POST /api/v1/auth/login` | Public / Guest | JSON `{ "email":"lan@example.com", "password":"...", "remember_me":false }`; `remember_me` optional, strict JSON boolean, defaults false | `200` `{"success":true,"data":{"access_token":"<jwt>","token_type":"Bearer","expires_at":"2026-12-29T09:30:00+07:00","user":{"id":"42","full_name":"Lan Nguyen","role_code":"customer","status":"active"}},"error":null,"meta":{}}`; response fields are unchanged; expiry reflects configured short/remember TTL | `401 INVALID_CREDENTIALS`; `403 ACCOUNT_LOCKED`; wrong `remember_me` type `422 VALIDATION_ERROR`; `503 DATABASE_UNAVAILABLE`; unexpected server/database errors `500 INTERNAL_ERROR` |
| `FR-CUS-01` | `POST /api/v1/auth/logout` | Bearer / Customer, Staff, Admin | Body `{}`; client discards token after success | `200` `{"success":true,"data":{"logged_out":true},"error":null,"meta":{}}` | `401 UNAUTHENTICATED` |
| `FR-CUS-01` | `GET /api/v1/me` | Bearer / Customer, Staff, Admin | Không có | `200` `{"success":true,"data":{"id":"42","role_code":"customer","full_name":"Lan Nguyen","email":"lan@example.com","phone":null,"status":"active","created_at":"2026-12-29T08:30:00+07:00"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `403 ACCOUNT_LOCKED` |
| `FR-CUS-01` | `PATCH /api/v1/me` | Bearer / Customer, Staff, Admin | JSON partial `{ "full_name":"Lan N.", "phone":"0900000000" }`; chỉ field cho phép | `200` `{"success":true,"data":{"id":"42","full_name":"Lan N.","email":"lan@example.com","phone":"0900000000"},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `409 DUPLICATE_EMAIL`, `DUPLICATE_PHONE`; `422 VALIDATION_ERROR` |
| `FR-CUS-05` | `GET /api/v1/me/addresses` | Bearer / Customer | Query `page`, `limit` | `200` `{"success":true,"data":[{"id":"7","recipient_name":"Lan Nguyen","recipient_phone":"0900000000","province":"...","district":null,"ward":"...","street_address":"...","is_default":true}],"error":null,"meta":{"page":1,"limit":20,"total":1,"total_pages":1}}`, pagination in `meta` | `401 UNAUTHENTICATED`; `422 VALIDATION_ERROR` |
| `FR-CUS-05` | `POST /api/v1/me/addresses` | Bearer / Customer | JSON `{ "recipient_name":"Lan Nguyen", "recipient_phone":"0900000000", "province":"...", "district":null, "ward":"...", "street_address":"...", "is_default":true }` | `201` `{"success":true,"data":{"id":"7","recipient_name":"Lan Nguyen","recipient_phone":"0900000000","province":"...","district":null,"ward":"...","street_address":"...","is_default":true},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `422 VALIDATION_ERROR` |
| `FR-CUS-05` | `GET /api/v1/me/addresses/{address_id}` | Bearer / Customer | Path `address_id` | `200` `{"success":true,"data":{"id":"7","recipient_name":"Lan Nguyen","recipient_phone":"0900000000","province":"...","district":null,"ward":"...","street_address":"...","is_default":true},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |
| `FR-CUS-05` | `PATCH /api/v1/me/addresses/{address_id}` | Bearer / Customer | Path ID; JSON partial address fields | `200` `{"success":true,"data":{"id":"7","recipient_name":"Lan Nguyen","recipient_phone":"0900000000","province":"...","district":null,"ward":"...","street_address":"...","is_default":false},"error":null,"meta":{}}` | `401 UNAUTHENTICATED`; `404 NOT_FOUND`; `422 VALIDATION_ERROR` |
| `FR-CUS-05` | `PUT /api/v1/me/addresses/{address_id}/default` | Bearer / Customer | Path ID; body `{}` | `200` `{"success":true,"data":{"id":"7","is_default":true},"error":null,"meta":{}}`; other address defaults for the user become false atomically | `401 UNAUTHENTICATED`; `404 NOT_FOUND`; `409 CONFLICT` |
| `FR-CUS-05` | `DELETE /api/v1/me/addresses/{address_id}` | Bearer / Customer | Path ID | `200` `{"success":true,"data":{"deleted":true},"error":null,"meta":{}}`; cannot delete address of another user; existing orders retain address snapshots | `401 UNAUTHENTICATED`; `404 NOT_FOUND` |

## Quy tắc dữ liệu

- Register luôn gán role `customer`; client không được gửi `role_id`/`role_code` để tự nâng quyền.
- Login chỉ nhận JSON boolean cho `remember_me` tùy chọn; vắng mặt hoặc false chọn TTL ngắn, true chọn TTL dài. Giá trị mặc định là 3600 và 604800 giây; cấu hình triển khai có thể giảm `JWT_TTL_SECONDS` trong `1..3600` và `JWT_REMEMBER_TTL_SECONDS` trong `1..604800`, đồng thời TTL dài phải luôn lớn hơn TTL ngắn. Không bổ sung refresh token hoặc server-side revocation. Registration phát hành session TTL ngắn và không chọn storage ghi nhớ.
- Email unique theo `users.email`; phone nullable/unique theo schema. Password không bao giờ xuất trong response; backend lưu `password_hash` bằng PHP `password_hash()` với `PASSWORD_DEFAULT` (bcrypt trên PHP 8.3 của CI) và xác minh bằng `password_verify()`. Registration cần tối thiểu 8 Unicode code points và tối đa 72 UTF-8 bytes; giới hạn byte giữ đầu vào trong giới hạn bcrypt. Login yêu cầu password không rỗng và kiểm tra hash đã lưu.
- `district` được gửi `null` hoặc bỏ qua; `province`, `ward`, `street_address`, recipient fields bắt buộc theo schema.
- Chỉ một address/user được chọn default sau transaction. Xóa địa chỉ default đặt lại selection theo policy; orders không FK tới address và giữ snapshot.
- Unique “một default/user” không có composite index trong schema; service phải serialize thao tác chọn default bằng transaction/lock theo user.
- `password_resets` vẫn có trong schema, nhưng hai endpoint forgot/reset chưa được cung cấp trong API Slice 2.

Lỗi kết nối database trả `503 DATABASE_UNAVAILABLE`; lỗi SQL/application không dự kiến trả `500 INTERNAL_ERROR` an toàn. Response không chứa SQL, stack trace, credential hoặc chi tiết nội bộ khác.

## Kiểm soát đăng nhập trước production

Hiện chưa có rate limiting cho đăng ký/đăng nhập và API chưa trả `429` cho các route auth. Trước khi production rollout, cần chốt và triển khai một kiểm soát chống thử credential tự động; giới hạn, keying và contract phản hồi vẫn là quyết định mở. Slice 2 chưa định nghĩa hành vi `429`.
