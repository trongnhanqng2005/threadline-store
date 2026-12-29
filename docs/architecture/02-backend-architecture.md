# Backend Architecture

## Quyết định nền tảng

Backend V1 là **Modular Monolith**, PHP 8.x thuần, Composer PSR-4 (`App\` → `src/`), PDO/MySQL và một HTTP entrypoint duy nhất: `backend/public/index.php`. Không dùng Laravel. Module tách theo nghiệp vụ nhưng cùng deployable/runtime; không tạo ranh giới service/network riêng.

## Cây thư mục đích

```text
backend/
├── composer.json
├── composer.lock
├── .env.example
├── config/                       # app.php và database.php
├── public/
│   └── index.php                 # HTTP entrypoint duy nhất
├── src/
│   ├── Core/
│   │   ├── Database/             # PDO connection + transaction helper
│   │   ├── Exception/            # domain/http exceptions
│   │   ├── Http/                 # Request, JsonResponse, Router
│   │   ├── Middleware/           # Auth, RBAC, CORS
│   │   ├── Security/             # JWT verifier, password helpers
│   │   ├── Upload/               # FileUploader
│   │   ├── Validation/           # Validator + rules
│   │   └── ExceptionHandler.php  # central error boundary
│   └── Modules/
│       ├── Auth/{Controller,Service,Repository}/
│       ├── Customer/{Controller,Service,Repository}/
│       ├── Catalog/{Controller,Service,Repository}/
│       ├── Cart/{Controller,Service,Repository}/
│       ├── Coupon/{Controller,Service,Repository}/
│       ├── Order/{Controller,Service,Repository}/
│       ├── ReturnRequest/{Controller,Service,Repository}/
│       ├── Review/{Controller,Service,Repository}/
│       └── Admin/{Controller,Service,Repository}/
├── storage/
│   ├── logs/
│   └── uploads/                  # writable by PHP-FPM; outside public/
└── tests/                        # PHPUnit Integration/ và Unit/
```

Khung hiện tại giữ thư mục cho chín module và cài đặt Core tối thiểu cho health check. Các lớp Controller, Service, Repository, xác thực, validation, upload và transaction theo nghiệp vụ sẽ được triển khai khi có use case tương ứng.

## Layering and dependency rules

```mermaid
flowchart LR
    HTTP[HTTP Request] --> MW[Core Middleware]
    MW --> C[Module Controller]
    C --> S[Module Service]
    S --> R[Module Repository]
    R --> PDO[Core PDO Database]
    PDO --> DB[(MySQL)]
    S --> C2[Other module public Service interface]
```

- **Controller:** parse Request, invoke Validator, call one Service, map result to `JsonResponse`. No SQL/business rule.
- **Service:** nghiệp vụ, authorization context, transaction boundary và orchestration module. Không đọc `$_POST`/globals.
- **Repository:** SQL/PDO thuần cho aggregate/data access của module. Mọi input bind bằng prepared statement.
- Dependency direction: Controller → Service → Repository → Core Database. Module chỉ gọi public service contract của module khác; tránh repository gọi chéo module hoặc vòng dependency.
- Router chỉ đăng ký route tới controller và middleware; không chứa logic nghiệp vụ.

## Core contracts

### HTTP và response

`Request` chuẩn hóa method/path/query/headers/JSON body và client context. `Router` match route, ghép middleware rồi dispatch. `JsonResponse` là nơi duy nhất serialize JSON và set HTTP status/content type.

Envelope ổn định:

```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": {}
}
```

Lỗi dùng cùng keys: `success: false`, `data: null`, `error: { "code": "...", "message": "...", "details": {} }`, `meta: {}`. Không đưa stack trace, SQL, secret hoặc dữ liệu nhạy cảm ra response production. Chi tiết pagination đặt trong `meta` và chốt field names ở API contract.

`GET /api/v1/health` trả `200` khi truy vấn `SELECT 1` chạy qua PDO MySQL thành công và `503` khi MySQL không sẵn sàng. [Hướng dẫn vận hành local](../operations/README.md) mô tả cách chạy PHPUnit Integration qua HTTP và MySQL thật.

### Database

- `Database` tạo PDO connection từ env, đặt MySQL session `time_zone` thành `+07:00` theo business timezone `Asia/Ho_Chi_Minh`, và cung cấp transaction helper; Repository không tự tạo connection.
- Thiết lập tối thiểu: exception mode, associative fetch và `PDO::ATTR_EMULATE_PREPARES => false`.
- Charset là `utf8mb4`; mọi query có user input dùng bind parameters. Dynamic identifier/order phải lấy từ allowlist, vì placeholder không bind được tên cột.
- `Database::transaction()` đảm bảo commit/rollback một lần. Service sở hữu boundary cho checkout/hủy theo BR-04/BR-07.

### Middleware và lỗi

- **AuthMiddleware:** đọc `Authorization: Bearer <token>`, xác minh signature/expiry và dựng authenticated principal. Không tin role do client gửi.
- **RbacMiddleware:** kiểm tra role/action cần thiết (`customer`, `staff`, `admin`) trước controller; ownership check cho dữ liệu customer nằm ở service.
- **CorsMiddleware:** allowlist origin/method/header theo env, trả preflight `OPTIONS`, không cho credential cookie theo topology JWT.
- **ExceptionHandler:** map validation/auth/authorization/not-found/conflict/uncaught exceptions thành status + envelope; log server-side request ID, không log token/mật khẩu/ngân hàng đầy đủ.
- **Validator:** validate input ở boundary; Service vẫn kiểm tra invariant nghiệp vụ và Repository không làm validation người dùng.

### FileUploader

`FileUploader` nhận uploaded file đã parse, kiểm tra upload error/size và MIME thực bằng `finfo_file`, đối chiếu allowlist image type, tạo UUID filename, ghi trong `storage/uploads` và trả metadata/path nội bộ. Không dùng extension hoặc filename client làm căn cứ tin cậy. Chỉ cho phép ảnh cần cho `FR-ADM-03`/`BR-11` và yêu cầu ảnh đổi trả; không nhận PHP/SVG tùy tiện nếu chưa có sanitizer. Ghi metadata chỉ sau lưu file thành công; xử lý cleanup nếu DB transaction thất bại.

## 9 module nghiệp vụ

| Module | Trách nhiệm | Liên hệ yêu cầu |
|---|---|---|
| `Auth` | Đăng nhập, đăng ký, logout/revocation policy, reset password, token identity | `FR-CUS-01` |
| `Customer` | Hồ sơ, địa chỉ, lịch sử/chi tiết đơn thuộc user | `FR-CUS-01`, `FR-CUS-05`, `FR-CUS-07`, `FR-ADM-08` |
| `Catalog` | Danh mục, sản phẩm, variant, ảnh, tìm kiếm/lọc | `FR-CUS-02`, `FR-CUS-03`, `FR-ADM-02`, `FR-ADM-03`, `FR-ADM-04` |
| `Cart` | Cart và cart items; không coi giá client là giá chốt | `FR-CUS-04`, `BR-02` |
| `Coupon` | Kiểm tra coupon/usage và quản lý cấu hình coupon | `FR-ADM-09`, `BR-05` |
| `Order` | Checkout COD, order snapshots, order transitions/history, cancellation/restock | `FR-CUS-06`, `FR-CUS-07`, `FR-ADM-05`, `FR-ADM-06`, `BR-02`, `BR-03`, `BR-04`, `BR-05`, `BR-06`, `BR-07` |
| `ReturnRequest` | Yêu cầu đổi/trả, ảnh, item, hoàn COD và xử lý | `FR-CUS-09`, `FR-ADM-07`, `BR-08`, `BR-09`, `BR-11` |
| `Review` | Tạo/đọc/kiểm duyệt review và eligibility | `FR-CUS-08`, `FR-ADM-10`, `BR-10` |
| `Admin` | Dashboard, báo cáo, role/config và điều phối thao tác admin | `FR-ADM-01`, `FR-ADM-11` |

Module `Admin` không sao chép nghiệp vụ catalog/order/coupon. Admin controllers gọi service module sở hữu nghiệp vụ đó; Admin module sở hữu dashboard/report/config/role orchestration theo API contract.

## Luồng một request

```mermaid
sequenceDiagram
    participant N as Nginx
    participant E as public/index.php
    participant R as Core Router
    participant M as Auth/RBAC Middleware
    participant C as Module Controller
    participant V as Validator
    participant S as Module Service
    participant Repo as Module Repository
    participant DB as PDO/MySQL
    N->>E: FastCGI request
    E->>R: Build Request + dispatch
    R->>M: Route middleware
    M->>M: Verify bearer JWT + permission
    M->>C: Principal + Request
    C->>V: Validate request input
    C->>S: Invoke use case DTO/input
    S->>Repo: Read/write through prepared SQL
    Repo->>DB: PDO query
    DB-->>Repo: Rows / write result
    Repo-->>S: Repository result
    S-->>C: Use-case result
    C-->>E: JsonResponse envelope
    E-->>N: HTTP JSON response
```

## Composer dependencies tối thiểu được phép

| Package | Phạm vi | Dùng cho |
|---|---|---|
| `vlucas/phpdotenv` | runtime | Nạp env cục bộ; production secrets vẫn do deploy environment cấp |
| `firebase/php-jwt` | runtime | Encode/decode JWT bằng cấu hình thuật toán rõ ràng |
| `phpmailer/phpmailer` | runtime | Email reset password / thông báo nếu được cấu hình |
| `phpunit/phpunit` | dev | Unit/integration tests |

Không thêm framework hoặc dependency khác vào baseline nếu chưa có nhu cầu và review/ADR phù hợp. Version constraints được chốt khi khởi tạo Composer project, không ghi giả version trong tài liệu.
