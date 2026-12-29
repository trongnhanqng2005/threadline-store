# Spec: Lát cắt 2 — Tài khoản & Sổ địa chỉ

## Trạng thái và căn cứ

Trạng thái: implementation của Slice 2 đã có trên nhánh `feat/auth-and-addresses`, bắt đầu từ commit `94f7173`; QA, security và design review độc lập đang tiến hành. Tiêu chí nghiệm thu và phát hành vẫn chờ bằng chứng kiểm tra/review.

Nguồn hợp đồng: [API Auth & Customer](../api/01-auth-and-customer.md), [API conventions](../api/00-api-conventions.md), `database/schema.dbml` (nguồn chuẩn schema), [Backend Architecture](../architecture/02-backend-architecture.md), [Frontend Architecture](../architecture/03-frontend-architecture.md), `CONSTRAINTS.md` và FR-CUS-01/05.

### Quyết định đã có trong tài liệu

- Role đăng ký luôn là `customer`; `users.email` unique, `users.phone` nullable/unique; mật khẩu chỉ lưu dạng hash.
- Private API dùng JWT Bearer. Logout hiện là xóa token phía client; schema chưa có session/revocation/refresh-token storage.
- `/me` cho Customer, Staff và Admin; sổ địa chỉ chỉ cho Customer. Tài nguyên địa chỉ phải thuộc principal hiện tại.
- `district` nullable theo DBML và migration 001; các trường nhận hàng, `province`, `ward` và `street_address` còn lại bắt buộc.
- Schema không có unique constraint cho một địa chỉ mặc định trên mỗi user. Việc đặt mặc định phải được tuần tự hóa trong transaction.

### Quyết định cụ thể cho lát cắt này

- Logout không thu hồi JWT ở máy chủ. Client gọi logout khi token còn dùng được rồi xóa token cục bộ; một bản sao token đã bị lấy cắp vẫn có thể dùng tới `exp` nếu user chưa bị khóa.
- Để giữ đăng nhập sau reload trong cùng tab mà không thêm refresh-token/schema, frontend lưu access token trong `sessionStorage` cùng `expires_at`. Đây là ngoại lệ có chủ đích so với quyết định memory-only lịch sử ở ADR-003; không dùng `localStorage`. Khi API trả 401 hoặc logout, xóa token và auth state. ADR-005 ghi nhận thay đổi lưu token này; token trong `sessionStorage` vẫn đọc được bởi JavaScript cùng origin và chịu rủi ro XSS.
- Invariant default là **tối đa một** địa chỉ mặc định trên mỗi user; có thể không có địa chỉ mặc định. Tạo địa chỉ không đặt `is_default` hoặc đặt false thì giữ false; đặt true sẽ bỏ mặc định cũ và chọn địa chỉ mới atomically. PATCH bỏ qua `is_default` thì giữ nguyên; true chọn địa chỉ đó; false bỏ chọn địa chỉ đó và có thể để user không có default. Xóa địa chỉ mặc định không tự chọn địa chỉ khác. `PUT .../default` là thao tác rõ ràng để chọn một địa chỉ.
- Mọi mutation có thể thay đổi default phải khóa hàng `users` của principal bằng transaction trước khi đọc/sửa địa chỉ. Sau đó truy vấn địa chỉ theo cả `id` và `user_id`; không dựa vào một lần đọc không khóa rồi mới xác minh ownership.
- Không cần migration cho lát cắt này: các cột/enum/FK cần thiết đã có trong DBML và migration 001. Không sửa schema chỉ để thêm unique index default; row lock theo user bảo vệ invariant.

## Mục tiêu

Khách có thể tạo tài khoản, đăng nhập, xem/cập nhật hồ sơ và quản lý sổ địa chỉ của mình. API xác thực bằng JWT Bearer; UI khôi phục phiên trong cùng tab sau reload và xóa phiên khi logout hoặc khi token bị từ chối.

## Phạm vi

### Bao gồm

- Đăng ký tài khoản customer, đăng nhập, logout, lấy hồ sơ hiện tại và cập nhật hồ sơ.
- Xác minh JWT, kiểm tra role/trạng thái user hiện hành, bảo vệ route và xử lý lỗi 401 tập trung.
- CRUD địa chỉ, chọn/bỏ chọn mặc định, nullable `district`, phân trang danh sách và chống IDOR.
- Cấu hình `JWT_SECRET` và TTL ở backend; cấu hình secret kiểm thử trong GitHub Actions CI.
- UI đăng nhập/đăng ký, Header Tài khoản, route tài khoản được bảo vệ, hồ sơ và sổ địa chỉ.
- Cập nhật API/architecture/operations docs có liên quan khi triển khai.

### Ngoài phạm vi

- Quên/đặt lại mật khẩu gửi SMTP, refresh token, blacklist/revocation ở máy chủ.
- Đổi email, đổi mật khẩu, xác minh email/SĐT, OAuth hoặc quản trị tài khoản/role.
- Thay đổi schema, migration, cookie session hoặc API không liệt kê trong contract bên dưới.

## Hợp đồng API

Tất cả endpoint giữ response envelope và HTTP/error mapping trong `docs/api/00-api-conventions.md`. ID `bigint` trả dạng chuỗi số. Không trả `password`, `password_hash`, signing secret hay token nội bộ.

| Method + path | Quyền | Contract |
|---|---|---|
| `POST /api/v1/auth/register` | Public | Nhận `full_name`, `email`, `password`; `phone` tùy chọn/null. Password có tối thiểu 8 Unicode code points và tối đa 72 UTF-8 bytes; dùng `password_hash()` với `PASSWORD_DEFAULT` (bcrypt trên PHP 8.3 của CI). Server gán role `customer`, status `active`, hash mật khẩu và trả `201` cùng user + access token. Email/SĐT trùng trả `409 DUPLICATE_EMAIL` / `DUPLICATE_PHONE`; sai input trả `422 VALIDATION_ERROR`. Không nhận role từ client. |
| `POST /api/v1/auth/login` | Public | Nhận email/password. Tài khoản active + password hợp lệ trả `200` với token/user. Sai thông tin trả `401 INVALID_CREDENTIALS`; user `locked` trả `403 ACCOUNT_LOCKED`. |
| `POST /api/v1/auth/logout` | Bearer, mọi role | Token hợp lệ trả `200 {logged_out:true}`. Không revoke token ở server; client xóa token cục bộ. Thiếu/sai/hết hạn token trả `401`. |
| `GET /api/v1/me` | Bearer, mọi role | Trả profile của principal; không nhận user ID từ client. Locked account trả `403 ACCOUNT_LOCKED`. |
| `PATCH /api/v1/me` | Bearer, mọi role | Nhận partial `full_name`, `email`, `phone`. Email/SĐT trùng trả `409 DUPLICATE_EMAIL` / `DUPLICATE_PHONE`; input không hợp lệ trả `422`. |
| `GET /api/v1/me/addresses?page=&limit=` | Customer | Chỉ liệt kê địa chỉ của principal; page/limit theo API conventions (mặc định 1/20, limit 1–100), pagination trong `meta`. |
| `POST /api/v1/me/addresses` | Customer | Nhận `recipient_name`, `recipient_phone`, `province`, `district`, `ward`, `street_address`, `is_default`. `district` có thể null hoặc vắng mặt; lúc tạo, vắng mặt được lưu null. `is_default` vắng mặt mặc định false. Trả `201`. |
| `GET /api/v1/me/addresses/{address_id}` | Customer | Trả địa chỉ thuộc principal. Không tồn tại hoặc thuộc user khác trả `404 NOT_FOUND`. |
| `PATCH /api/v1/me/addresses/{address_id}` | Customer | Partial update các trường nhận hàng/địa giới/`is_default`; district vắng mặt là giữ nguyên, `null` là xóa giá trị. Không tồn tại/không thuộc principal trả `404 NOT_FOUND`. |
| `PUT /api/v1/me/addresses/{address_id}/default` | Customer | Chọn địa chỉ thuộc principal làm mặc định; transaction bỏ chọn mọi địa chỉ khác của user. Trả `200` với ID và `is_default:true`; foreign/missing ID trả `404 NOT_FOUND`. |
| `DELETE /api/v1/me/addresses/{address_id}` | Customer | Xóa địa chỉ thuộc principal, trả `200 {deleted:true}`. Foreign/missing ID trả `404 NOT_FOUND`; order snapshots hiện có không bị thay đổi. |

### Xác thực và lỗi

- Dùng `firebase/php-jwt` đã có trong `backend/composer.json`; không thêm dependency trùng. Ký và verify bằng một thuật toán được cấu hình cố định trong code (HS256), không chấp nhận thuật toán do token tự chọn.
- JWT tối thiểu có `sub` (user ID), `iat`, `exp`; API trả `token_type: "Bearer"` và `expires_at` ISO-8601 có timezone. TTL cấu hình qua `JWT_TTL_SECONDS`, mặc định 3600 giây.
- `JWT_SECRET` lấy từ môi trường và phải dài tối thiểu 32 bytes; dùng secret ngẫu nhiên, duy nhất theo môi trường ở local/production. Giá trị mẫu `replace-me` trong `.env.example` không đủ độ dài nên app từ chối khởi động khi chưa thay. CI sinh secret tạm thời riêng cho mỗi run. `JWT_TTL_SECONDS` là tùy chọn, mặc định 3600 giây. Không hardcode secret trong source hoặc log.
- AuthMiddleware xác minh header Bearer, chữ ký, thuật toán và expiry, sau đó tải user/role hiện hành từ DB. Không tin role claim/body. Tài khoản bị khóa sau khi phát hành token cũng không được gọi route private: trả `403 ACCOUNT_LOCKED`.
- Thiếu token hoặc token sai chữ ký trả `401 UNAUTHENTICATED`; token hết hạn trả `401 TOKEN_EXPIRED`; role không đủ trả `403 FORBIDDEN`. Giữ envelope thống nhất.
- Tất cả query dùng PDO prepared statements. Email/SĐT duplicate phải được xử lý cả trường hợp va chạm unique constraint khi có request đồng thời.

### Dữ liệu và quyền sở hữu địa chỉ

- `users.role_id` tham chiếu role `customer`; status mặc định `active`; `password_hash` được tạo bằng `password_hash()` với `PASSWORD_DEFAULT` (bcrypt trên PHP 8.3 của CI) và xác minh bằng `password_verify()`. Validation password đăng ký đếm Unicode code points và UTF-8 bytes; login yêu cầu password không rỗng rồi xác minh hash.
- Email bắt buộc và unique; phone là tùy chọn/null, unique khi có giá trị. Hồ sơ cho phép cập nhật email nhưng không có bước xác minh email trong slice này. Trong request update, trường vắng mặt giữ nguyên; phone null xóa số điện thoại. Không chấp nhận role fields.
- `user_addresses.user_id` luôn lấy từ principal, không lấy từ payload. Mọi SELECT/UPDATE/DELETE theo path ID phải đồng thời giới hạn `id = :address_id AND user_id = :principal_id`; foreign ID trả cùng 404 như ID không tồn tại để tránh dò tài nguyên.
- `province`, `ward`, `street_address`, `recipient_name`, `recipient_phone` bắt buộc theo schema. `district` nullable hỗ trợ cả địa giới hai cấp và ba cấp.
- Default transaction: khóa row user (`SELECT ... FOR UPDATE`), xác minh address ownership trong cùng transaction, rồi clear/set cờ default và commit. Lỗi phải rollback. Không dùng check-then-write ngoài transaction vì schema không có unique index tương ứng.

## Frontend và giao diện

- Trước JSX/CSS, tạo override `--page` riêng cho auth và account/addresses theo quy trình `ui-ux-pro-max-skill`; kế thừa `design-system/threadline-store/MASTER.md`, không ghi đè MASTER. Design Reviewer độc lập phải duyệt override trước khi triển khai UI.
- Kích hoạt Tài khoản ở Header; có form đăng nhập/đăng ký; route protected cho Hồ sơ và Sổ địa chỉ; API client gắn `Authorization: Bearer <token>` và chuẩn hóa lỗi envelope.
- Khôi phục phiên từ `sessionStorage` khi tab reload; hydrate user bằng `GET /me` trước khi render route bảo vệ. Khi 401/expiry, xóa token, xóa auth state và điều hướng đăng nhập. Logout gọi API rồi xóa cục bộ.
- Form địa chỉ gửi `district: null` khi để trống; hiển thị `null` như không có district. Người dùng có thể đặt default bằng endpoint chuyên biệt; trạng thái danh sách phản ánh invariant default của API.
- UI xử lý loading, lỗi validation/API, empty state, trạng thái logged out và thao tác mutation pending. Giữ phong cách, font tiếng Việt và token đã duyệt trong MASTER.

## Trạng thái implementation và bước phát hành

- Backend auth/profile và address CRUD đã có; integration suite có case cho duplicate email/SĐT, login locked, JWT, profile, default address, district nullable và foreign-owner IDOR.
- Frontend auth, profile, address flows và `sessionStorage` đã có; auth/account page overrides nằm riêng dưới `design-system/threadline-store/pages/`. Design review độc lập đang tiến hành.
- CI đã cấu hình MySQL 8.4, secret JWT tạm thời, PHP lint, PHPUnit integration, frontend build và Playwright Chromium. Chạy các lệnh dưới đây và ghi kết quả thực tế trước khi xem các tiêu chí nghiệm thu là đạt.
- Sau khi test và review độc lập pass, sửa blocker/high finding rồi chạy lại kiểm tra liên quan; thực hiện simplify, kiểm tra diff và chỉ ship sau GO riêng. Không merge PR vào `main` trong Slice 2.

CI/local verification commands:

```powershell
Get-ChildItem backend -Recurse -Filter *.php | ForEach-Object { php -l $_.FullName }
composer --working-dir=backend test:integration
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```

Integration/E2E phải dùng MySQL 8.4 thật và dữ liệu test tách riêng; test không được phụ thuộc seed production. Browser review kiểm tra desktop 1440/1100 px và mobile 375 px, gồm typography tiếng Việt, tràn ngang, Console/Network và trạng thái form.

## Tiêu chí nghiệm thu

1. Mọi endpoint trong contract trả đúng envelope/status/field; registration không thể tự chọn role; password/hash không lộ; locked user bị chặn khi login và ở private routes.
2. JWT ký bằng secret môi trường, kiểm tra algorithm/signature/expiry và user hiện hành; logout xóa phiên ở client theo contract đã nêu.
3. Hồ sơ chỉ sửa field cho phép. Địa chỉ xử lý district null đúng schema; mọi thao tác theo ID chặn IDOR; transaction giữ tối đa một default cho mỗi user.
4. UI giữ phiên sau reload trong cùng tab, xóa phiên sau logout/401, và bảo vệ account routes; các luồng auth/profile/address hoạt động qua API thật.
5. PHP lint, PHPUnit Integration trên MySQL 8.4, frontend build, Playwright E2E và kiểm tra giao diện desktop/mobile pass; CI GitHub Actions pass; docs API/architecture/operations đồng bộ.
6. Code/security review độc lập không có finding Blocking/High; Design Reviewer xác nhận override và giao diện khớp MASTER; các fix liên quan được verifier chạy lại.

## Ranh giới

- Luôn giữ PHP thuần/OOP, PSR-4, SOLID, PDO/prepared statements, response envelope, route ID dạng string, kiểm tra server-side và DBML làm nguồn schema.
- Không thêm session/revocation table, refresh token, email reset, email-edit, migration hoặc dependency framework trong slice này.
- Mọi thay đổi ngoài endpoint/behavior trên phải cập nhật spec/API docs trước khi implementation.

## Quyết định đã chốt và điểm mở trước production

- **Password đăng ký đã chốt:** tối thiểu 8 Unicode code points và tối đa 72 UTF-8 bytes; backend dùng PHP `password_hash()` với `PASSWORD_DEFAULT` (bcrypt trên PHP 8.3 của CI). Login chỉ yêu cầu giá trị không rỗng và xác minh bằng `password_verify()`.
- **Kiểm soát thử credential production còn mở:** hiện chưa có rate limiting cho đăng ký/đăng nhập và chưa có hành vi auth `429`. Trước production rollout cần chốt và triển khai kiểm soát chống thử credential tự động, gồm giới hạn, keying và contract phản hồi. Không thêm endpoint/error `429` vào Slice 2.
