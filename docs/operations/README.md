# Operations

## MySQL local trên Laragon

Cấu hình Laragon local phải có hai database riêng trong MySQL tại `127.0.0.1:3306`:

| Database | Mục đích | Nội dung |
|---|---|---|
| `threadline_store` | Dev/demo persistent | Khi khởi tạo nạp `001_init_schema.sql` và `002_seed_demo_data.sql`; các migration ứng dụng sau đó được áp dụng một lần theo thứ tự, hiện gồm `003_cart_sync_receipts.sql` và `004_payos_payments.sql`. Đây là database cho server dev. |
| `threadline_store_test` | PHPUnit Integration và Playwright E2E | Khi khởi tạo nạp `001_init_schema.sql`, seed `002_seed_demo_data.sql` cho catalog/E2E fixtures, rồi `003_cart_sync_receipts.sql` và `004_payos_payments.sql`; suite auth-only không cần catalog seed. CI áp dụng `001`–`004` theo thứ tự. |

Không trỏ test vào `threadline_store`: Integration test tạo user/address, còn test visibility tạo và xóa fixture catalog. Playwright cũng đi qua API và có thể ghi dữ liệu. Nếu không xác nhận được effective database của cả API server và test runner là `threadline_store_test`, không chạy suite. Không dùng test command, reset, truncate hay cleanup trên database dev/demo.

Từ gốc dự án, trước hết xác nhận MySQL của Laragon đang chạy trên port `3306`. Chỉ chạy `CREATE DATABASE` cho database chưa tồn tại. Trên `threadline_store`, chỉ chạy migration/seed khi khởi tạo database rỗng lần đầu; không chạy lại migration trên schema đã khởi tạo. Không xóa/recreate database này để sửa lỗi hoặc làm test xanh.

Các bước dưới đây mô tả cấu hình cần thiết; kiểm tra hiện trạng trước khi chạy lệnh khởi tạo.

```powershell
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p -e "CREATE DATABASE threadline_store CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_store -e "source database/migrations/001_init_schema.sql"
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_store -e "source database/migrations/002_seed_demo_data.sql"
```

Khởi tạo database test riêng bằng migration `001`:

```powershell
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p -e "CREATE DATABASE threadline_store_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_store_test -e "source database/migrations/001_init_schema.sql"
```

Nạp seed `002` nếu suite cần catalog demo, sau đó áp migration `003_cart_sync_receipts.sql` vào database test:

```powershell
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_store_test -e "source database/migrations/003_cart_sync_receipts.sql"
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_store_test -e "source database/migrations/004_payos_payments.sql"
```

Trên database hiện hữu, áp `004_payos_payments.sql` đúng một lần sau `003`; không chạy lại migration đã áp dụng. Migrate production theo cùng thứ tự có maintenance/backup plan và rollback code plan trước khi bật PayOS.

Nạp fixture catalog vào database test riêng khi chạy suite catalog/E2E:

```powershell
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_store_test -e "source database/migrations/002_seed_demo_data.sql"
```

Migration schema `003_cart_sync_receipts.sql` cần được áp dụng đúng một lần trên database test và các database ứng dụng đã có schema `001`; không chạy lại `001`/`002` trên database hiện hữu. Worker của lát cắt không tự áp migration local.

Seed `002` chỉ dùng cho database demo/test. Upsert giúp chạy lại không tạo dòng seed trùng, nhưng sẽ áp lại giá trị demo lên sản phẩm và biến thể do seed quản lý; không chạy lại tùy tiện nếu đã chỉnh tay dữ liệu demo. Seed gồm 10 sản phẩm, ảnh sản phẩm WebP và biến thể hết hàng `TEE-INK-M`. Seed đổi URL ảnh SVG gốc của demo sang WebP, nhưng giữ URL ảnh tùy chỉnh. Seed tạo hai account `admin@threadline.local` và `customer@threadline.local`; credential demo chỉ dùng local/test, tuyệt đối không dùng trên production. Catalog Integration tests và storefront E2E cần dữ liệu demo trong `threadline_store_test`; suite auth-only có thể dùng schema không seed. Chỉ reset hoặc seed lại `threadline_store_test`, sau khi xác nhận đúng tên database trong lệnh và cấu hình test đang chạy.

Chỉ chép `backend/.env.example` thành `backend/.env` khi chưa có `.env` local. File mẫu và fallback trong `backend/config/database.php` dùng database dev `threadline_store`; giữ `backend/.env` ở database này. Tạo `JWT_SECRET` riêng cho local, ngẫu nhiên và tối thiểu 32 bytes (có thể tạo chuỗi hex bằng `openssl rand -hex 32`); không dùng lại secret giữa local, CI và production. `JWT_TTL_SECONDS` mặc định là 3600 giây, tối đa 3600; `JWT_REMEMBER_TTL_SECONDS` mặc định là 604800 giây, tối đa 604800 và phải lớn hơn TTL thường. Cấu hình triển khai có thể giảm cả hai TTL. Dùng DB account có quyền tối thiểu cho đúng database; không dùng root cho ứng dụng. Không commit `.env` hay secret.

### PayOS local mock and manual 2,000₫ checkout

For automated local verification, `scripts/verify.ps1` sets `APP_ENV=test`, `PAYOS_DRIVER=mock`, and the shared fake checksum `PAYOS_CHECKSUM_KEY=threadline-test-payos-checksum` only in its process tree. CI sets the same values. Tests must not contact PayOS. The test database still uses MySQL; the mock replaces only the provider boundary.

For a no-charge preparation check, use the dev database and a disposable local catalog setup, leave `PAYOS_DRIVER` unset, and stop before submitting an order. PayOS driver configuration is only needed when an order is created; checkout preview reads the cart/address and computes the quote without creating an order or contacting a provider. In Checkout, select the 2,000₫ variant and PayOS, then inspect the server-generated preview total. The amount to expect from PayOS is exactly the displayed `total_amount` (2,000₫ × quantity + current shipping fee − applicable discount); do not assume it is 2,000₫. Do not set `PAYOS_DRIVER=mock` against the persistent dev database; the mock is for automated verification on `threadline_store_test` only. Do not use the test database for a manual provider transaction.

For a deliberate real provider check, use the dev database and only continue after reviewing the exact preview total:

1. In Admin, set one active product variant to **2,000₫** and ensure its stock is available. The checkout total is 2,000₫ plus the configured shipping fee (and any applicable discount), so verify the payment amount against the displayed order total, not the unit price alone.
2. In the ignored local `backend/.env`, select the real driver and configure the three PayOS credentials `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, and `PAYOS_CHECKSUM_KEY`. Set both `PAYOS_RETURN_URL` and `PAYOS_CANCEL_URL` to `http://127.0.0.1:<frontend-port>/account/orders/{orderId}/payment?source=payos`; the backend substitutes the literal `{orderId}` before signing the request. Never copy credentials into tracked docs or source.
3. Start the local dev API on `127.0.0.1:18080` as described below. In another terminal, expose only that API port with a temporary HTTP tunnel. Cloudflare Quick Tunnel command: `cloudflared tunnel --url http://127.0.0.1:18080`; the command prints a temporary `https://<name>.trycloudflare.com` address. The equivalent ngrok command is `ngrok http 18080`. Register the printed public URL plus `/api/v1/payments/payos/webhook` as the PayOS webhook endpoint. The browser return/cancel URLs stay on the local frontend; only the webhook needs a public tunnel URL. Keep the tunnel and local API running only for this manual run. See [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) and [ngrok HTTP endpoints](https://ngrok.com/docs/gateway/endpoints/http) for the official command forms.
4. Submit one PayOS checkout only if you intend to make a real charge, and verify the amount on the provider page matches the exact preview `total_amount`. Complete the provider payment, then confirm that the verified webhook changes payment status while the order fulfillment status remains unchanged. Check customer and Admin payment history for the matching attempt/event.

To start the dev API for the tunnel, use the local dev environment and keep the persistent `.env` pointed at `threadline_store`:

```powershell
$public = (Resolve-Path backend/public).Path
php -S 127.0.0.1:18080 -t $public (Join-Path $public 'index.php')
```

After a real payment, rollback means disabling PayOS/new checkout traffic and reverting application code only after preserving database rows. Keep the order, attempt, and provider events for reconciliation; do not reset/drop tables, delete history, or roll back migration 004. Resolve a provider-confirmed late/duplicate payment through provider operations and staff reconciliation; never restore inventory or issue a refund merely because code was reverted. Maintain a database backup and a forward-compatible schema/code rollback plan before production enablement.

Expiry reconciliation entry point: `php backend/scripts/expire-payments.php [--limit=1..1000]`. Schedule this command with Windows Task Scheduler for Laragon development or Cron on Ubuntu, using the application environment and DB account for that environment. Run it at a regular short interval; it must reconcile the provider before canceling an expired order or restoring reserved stock. Do not schedule it against `threadline_store_test` or share production credentials with local jobs.

The expiry worker and the staff reconciliation queue have separate roles. The scheduled worker checks provider state for expired pending PayOS payments and may cancel/restock only after a verified terminal non-paid result; uncertainty leaves the order pending and inventory reserved for a later run. A verified full `PAID` result updates payment state while leaving fulfillment status unchanged. Staff uses the Admin reconciliation queue to review evidence and record `evidence_source` (`payos_dashboard` or `payos_support`), payment reference, and note after attesting that the evidence was checked. The authenticated actor is recorded by the server. This audit action does not itself settle PayOS or release inventory. An active provider link or verified paid status blocks manual resolution; provider lookup may return `409` or `503`, which leaves the form values available for follow-up. If the case disappears or changes during review, the UI reports `404`/`409` and refreshes server state. After a case is closed as unpaid, staff can select **Kiểm tra lại với PayOS** to call `POST /api/v1/admin/orders/{order_id}/payments/reconciliation/check` with no body. A verified late receipt moves the case to `late_paid`; an unknown result leaves the closed status and evidence audit unchanged; `503` leaves saved state untouched. If verified funds arrive after manual closure, the case status becomes `late_paid` with `late_paid_at`, returns to the queue for investigation, and retains the original evidence audit; keep the order cancelled and do not reopen it or issue an automatic refund. Keep provider/webhook history for investigation; do not infer settlement from a staff note, customer return URL, or scheduled job invocation alone.

## Cài dependency trên Windows

Dùng terminal Laragon hoặc PowerShell có PHP 8.3+, Composer 2, MySQL 8 client và Node.js 20.19+ hoặc 22.12+. PHP cần bật `pdo_mysql`, `curl` và các extension do Composer yêu cầu. Từ gốc dự án, có thể dot-source `.codex/project-env.ps1` nếu file local đó tồn tại để đặt cache trong `.artifacts/`; bước này tùy chọn và không cần cho clone sạch. Cài dependency:

```powershell
New-Item -ItemType Directory -Path .artifacts -Force | Out-Null
$artifactRoot = (Resolve-Path .artifacts).Path
$env:COMPOSER_HOME = Join-Path $artifactRoot 'composer-home'
$env:COMPOSER_CACHE_DIR = Join-Path $artifactRoot 'composer-cache'
$env:npm_config_cache = Join-Path $artifactRoot 'npm-cache'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $artifactRoot 'playwright-browsers'
composer --working-dir=backend install
npm --prefix frontend ci
npm --prefix frontend exec -- playwright install chromium
```

### Entry point kiểm tra local

Từ PowerShell tại project root, chạy `scripts/verify.ps1` để thực hiện PHP lint, PHPUnit Unit, PHPUnit Integration, frontend build và Playwright Chromium E2E theo thứ tự. Cần cài sẵn dependency bằng các bước trên. Script dùng Composer/npm/temp artifacts dưới `.artifacts/verify/` và Chromium dưới `.artifacts/playwright-browsers`, không cần `.codex/project-env.ps1`. Target test bắt buộc là `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_DATABASE=threadline_store_test`. Test app dùng credential DML trong `backend/.env.test.local`, được `TestDatabaseGuard` nạp trong process PHP; không dùng root hoặc credential từ `backend/.env` cho test. Orchestrator đặt `APP_ENV=test`, `PAYOS_DRIVER=mock` và checksum test chung `PAYOS_CHECKSUM_KEY=threadline-test-payos-checksum` trong process verify; checksum này chỉ dành cho kiểm thử, không phải provider credential.

Wrapper chạy Playwright với hai Chromium workers để giữ tải local ổn định; timeout, retries và assertions của suite không đổi.

Trước mọi thao tác trên DB, script dùng `TestDatabaseGuard` để mở PDO và xác nhận `SELECT DATABASE()` đúng database test. Nó từ chối DB/API environment xung đột, chạy trùng `verify.ps1`, PHPUnit/Playwright/guarded API process khác, và dừng nếu một trong hai cổng `18082`/`18083` đã có listener; script chỉ dùng và dọn các API process do chính nó khởi chạy. Sau khi khởi chạy, nó đòi readiness JSON chính xác trên cả hai cổng. Vite E2E chạy mode `e2e`, proxy cố định tới API test `18082`.

Mặc định script không reset schema hay seed lại dữ liệu: nó chỉ tiếp tục nếu PDO guard thấy đủ schema, sản phẩm demo `ao-thun-relax`, variant `TEE-INK-S`, ảnh và hai account demo. Dùng `-ResetDb` để tạo lại test data sạch khi cần run tái lập; không chạy default suite trên database đã bị test run ngắt quãng làm bẩn. Reset cần một account riêng có quyền DDL trên `threadline_store_test`; không cấp quyền DDL cho test app account. Chỉ đặt hai biến riêng trong PowerShell cho lần reset, bằng secure input, rồi xóa chúng sau khi lệnh kết thúc:

```powershell
$env:THREADLINE_RESET_DB_USERNAME = Read-Host 'MySQL account with DDL rights only on threadline_store_test'
$resetPassword = Read-Host 'Password for the test-only reset account' -AsSecureString
$resetPasswordText = [System.Net.NetworkCredential]::new('', $resetPassword).Password
if ($resetPasswordText.Length -gt 0) {
    $env:THREADLINE_RESET_DB_PASSWORD = $resetPasswordText
} else {
    Remove-Item Env:THREADLINE_RESET_DB_PASSWORD -ErrorAction SilentlyContinue
}
$resetPasswordText = $null
try {
    ./scripts/verify.ps1 -ResetDb
} finally {
    Remove-Item Env:THREADLINE_RESET_DB_USERNAME, Env:THREADLINE_RESET_DB_PASSWORD -ErrorAction SilentlyContinue
    $resetPassword.Dispose()
}
```

An unset or empty `THREADLINE_RESET_DB_PASSWORD` means the reset account is passwordless; the script clears any inherited `MYSQL_PWD` before its check. Reset verifies `SELECT DATABASE()` equals exactly `threadline_store_test` through the reset account before any `DROP TABLE`. It checks migrations `001`, `002`, `003`, and `004` exist before dropping tables, then applies them in order. The explicit MySQL CLI uses `--default-character-set=utf8mb4` so Vietnamese fixture text is decoded consistently on Windows. Its other safeguards are `--no-defaults`, `--no-login-paths`, TCP, and explicit host/port/database; when present, the password travels only in the process environment, never in command arguments. `MYSQL_PWD` is restored immediately after reset whether it succeeds or fails. The guarded PDO schema/fixture preflight uses PHP single-quoted SQL strings with escaped apostrophes for Windows PowerShell 5.1 native argument handling. Never use `-ResetDb` on `threadline_store`.

## Chạy và smoke API trên database dev

Chạy MySQL Laragon và bảo đảm `backend/.env` trỏ vào `threadline_store`. Trong một PowerShell từ gốc dự án, khởi động API dev:

```powershell
$public = (Resolve-Path backend/public).Path
php -S 127.0.0.1:18080 -t $public (Join-Path $public 'index.php')
```

Trong terminal khác, chạy Vite và mở `http://127.0.0.1:5173`:

```powershell
npm --prefix frontend run dev
```

Mặc định Vite proxy `/api` và `/uploads` đến `http://127.0.0.1:18080`; `BACKEND_PROXY_TARGET` có thể đổi target bằng `frontend/.env.local` hoặc process environment.

Smoke test cho mỗi lát cắt dùng API dev thật nhưng không ghi dữ liệu:

```powershell
curl.exe -i http://127.0.0.1:18080/api/v1/health
curl.exe -i http://127.0.0.1:18080/api/v1/products
```

Kiểm tra lỗi validation bằng đăng ký với body sai để nhận `422`; kiểm tra email trùng bằng email demo có sẵn `customer@threadline.local` để nhận `409`. Dùng cấu trúc body trong [Auth & Customer API](../api/01-auth-and-customer.md). Không đăng ký một tài khoản mới trong `threadline_store` để smoke test; luồng ghi thành công thuộc test database.

Để xác minh API phản hồi khi database không truy cập được, xác nhận một port HTTP còn trống rồi mở **một server process riêng** trên port đó (ví dụ `18083`) với override chỉ trong PowerShell process đó. Lệnh này không sửa `.env` và không dừng MySQL:

```powershell
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '1'
$env:DB_DATABASE = 'threadline_store'
$public = (Resolve-Path backend/public).Path
php -S 127.0.0.1:18083 -t $public (Join-Path $public 'index.php')
# Ctrl+C chỉ dừng PHP. Sau đó xóa override bên dưới hoặc đóng shell riêng này.
Remove-Item Env:DB_HOST, Env:DB_PORT, Env:DB_DATABASE -ErrorAction SilentlyContinue
```

Từ terminal khác gọi `curl.exe -i http://127.0.0.1:18083/api/v1/products`. Không có kết nối MySQL trả `503 DATABASE_UNAVAILABLE`; lỗi SQL/application ngoài nhóm connection trả safe `500 INTERNAL_ERROR`. `Ctrl+C` chỉ dừng server PHP; các environment override vẫn còn trong shell cho đến khi xóa bằng các lệnh trên hoặc đóng shell. Không dùng port/config lỗi này cho test server.

## Guard và PHPUnit Unit/Integration

`composer test:unit` chạy `backend/phpunit.unit.xml`, dùng `vendor/autoload.php` làm bootstrap và không kết nối database. Các Unit test kiểm tra validator/chuẩn hóa dữ liệu, JWT helper/TTL và exception mapping. Không cần DB test credentials hoặc API server cho Unit.

Integration dùng MySQL thật. `CatalogApiTest` cần seed demo; auth/address tests ghi test rows; `ProductVisibilityTest` tạo và cleanup catalog fixture. Chỉ chạy Integration với `threadline_store_test`. Composer `test:integration` gọi `backend/tests/run-tests.php`: wrapper nạp scoped test environment, rồi kiểm tra API readiness và gọi `Tests\Support\TestDatabaseGuard` trước khi mở PHPUnit. Guard yêu cầu host chính xác `127.0.0.1`, port `3306`, database đúng tuyệt đối `threadline_store_test`, mở PDO và xác nhận `SELECT DATABASE()`. PHPUnit bootstrap lặp lại readiness và kết nối test DB. Mọi target khác, bao gồm DB dev, bị từ chối.

`backend/.env` giữ target dev. Đặt `DB_HOST`, `DB_PORT`, `DB_DATABASE` đúng test target trong từng PowerShell process riêng cho API test server và PHPUnit runner; runner kiểm tra process target trước khi nạp local test environment rồi xác minh effective config sau đó. Không sửa `.env` để chạy test. Username/password có thể đến từ environment của process hoặc `backend/.env.test.local` bị ignore; không ghi DB password hoặc secret vào lệnh/tài liệu. Dùng database account riêng có quyền DML tối thiểu chỉ trên `threadline_store_test`; account chạy ứng dụng/test không cần quyền DDL.

Trong PowerShell API riêng, đặt test DB target `127.0.0.1:3306/threadline_store_test`, credentials và `HEALTH_TEST_BASE_URL=http://127.0.0.1:18082`, rồi khởi chạy guarded router (không chạy trực tiếp `public/index.php`):

```powershell
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '3306'
$env:DB_DATABASE = 'threadline_store_test'
$env:DB_USERNAME = Read-Host 'Username app account chỉ có quyền trên threadline_store_test'
$testDbPassword = Read-Host 'Password test database' -AsSecureString
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $testDbPassword).Password
$env:HEALTH_TEST_BASE_URL = 'http://127.0.0.1:18082'
$public = (Resolve-Path backend/public).Path
$router = (Resolve-Path backend/tests/support/test-router.php).Path
php -S 127.0.0.1:18082 -t $public $router
```

Guard đọc tùy chọn DB credentials từ `backend/.env.test.local` nếu chúng chưa có trong process environment; file này local, bị ignore và không được commit. Target host/port/database vẫn phải đúng test target; runner từ chối process target sai và tiếp tục từ chối effective config sai sau khi nạp local test environment. Router path `/__test/ready` chỉ trả ready sau khi `TestDatabaseGuard::connect()` xác minh đúng test database; mỗi API request kiểm tra lại DB trước khi route đến `backend/public/index.php`.

Cart Integration có test gửi đồng thời hai request đặt hàng đến hai API process để kiểm tra cạnh tranh cập nhật tồn kho. Vì vậy, trong PowerShell thứ hai, chạy một guarded router khác với cùng DB target và credentials nhưng trên port `18083`; không đổi `backend/.env`:

```powershell
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '3306'
$env:DB_DATABASE = 'threadline_store_test'
$env:DB_USERNAME = Read-Host 'Username app account chỉ có quyền trên threadline_store_test'
$testDbPassword = Read-Host 'Password test database' -AsSecureString
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', $testDbPassword).Password
# Do not set HEALTH_TEST_BASE_URL in the secondary server process; it must
# remain unset here because the PHPUnit runner uses the primary server on 18082.
$public = (Resolve-Path backend/public).Path
$router = (Resolve-Path backend/tests/support/test-router.php).Path
php -S 127.0.0.1:18083 -t $public $router
```

Trước khi chạy Integration, xác nhận cả hai endpoint `http://127.0.0.1:18082/__test/ready` và `http://127.0.0.1:18083/__test/ready` trả chính xác `{"status":"ready","database":"threadline_store_test"}`. Giữ cả hai process chạy trong suốt suite. Lệnh PHPUnit vẫn dùng `HEALTH_TEST_BASE_URL=http://127.0.0.1:18082`; test cart tự kiểm tra readiness của cả hai endpoint trước khi gửi requests đồng thời. Process phụ tồn tại để hai request thực sự đi qua hai HTTP server độc lập trong khi cùng khóa/ghi trên một MySQL test database, không nhằm tạo thêm database hay thay thế E2E server.

Trong PowerShell PHPUnit riêng đặt cùng `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `HEALTH_TEST_BASE_URL` hoặc dùng file local test-only đã nêu, rồi chạy:

```powershell
composer --working-dir=backend test:integration
```

Guard dừng trước mutation của suite nếu xác minh database hoặc API readiness thất bại. Dừng API server bằng Ctrl+C khi xong, sau đó đóng shell hoặc xóa environment test-only. Không dừng Laragon MySQL để giả lập lỗi kết nối.

Chạy hai tầng PHP bằng lệnh riêng:

```powershell
composer --working-dir=backend test:unit
composer --working-dir=backend test:integration
```

`composer test` gọi guarded runner cho `Integration,Unit`; composer script chạy riêng `test:integration` cũng gọi guarded runner. `composer test:unit` gọi thẳng PHPUnit với `phpunit.unit.xml`, không cần DB/API. CI chạy Unit và Integration như hai step riêng.

## Playwright E2E với API test riêng

Giữ guarded backend test server ở `127.0.0.1:18082` và xác nhận process của nó dùng đúng DB target ở trên. Playwright config xác thực URL/port và nhận readiness proof `{"status":"ready","database":"threadline_store_test"}` trước khi chạy test. Vite `e2e` mode proxy API và uploads đến endpoint guarded cố định này, không dùng dev proxy target. Chạy:

```powershell
npm --prefix frontend run test:e2e
```

Playwright khởi động Vite trên `127.0.0.1:4173` bằng Chromium, không reuse server Vite có sẵn và ghi report/cache vào `.artifacts/`. Auth E2E tắt trace để token Bearer không bị ghi vào trace artifact. API server phải chạy sẵn trên `18082`; không proxy E2E tới API dev `18080`.

## CI hiện tại và giới hạn guard

`.github/workflows/ci.yml` tạo MySQL 8.4 disposable với database `threadline_store_test`, chạy PHP lint và Unit, áp migration `001` + seed `002` + migration `003`, chạy hai guarded router trên `18082` và `18083` cùng database, xác minh readiness JSON chính xác của cả hai, rồi chạy Integration, frontend build và Chromium E2E qua proxy vẫn cố định ở `18082`. Cả hai process đều được dừng ở cleanup và log được giữ trong `.artifacts/ci/` để upload khi job thất bại. CI dùng giá trị test-only cùng database tạm, không dùng dữ liệu Laragon. Cấu hình CI không phải bằng chứng run đã pass; chỉ báo kết quả Actions đã quan sát.

Runner guard bảo vệ các đường chạy PHPUnit Integration và E2E; guard không kiểm soát SQL thủ công hoặc request gửi thẳng tới server không guarded. Giữ `backend/.env` ở `threadline_store`, chỉ dùng guarded router đã hướng dẫn cho test, và xác minh target effective khi tự chạy server hoặc lệnh database.

## Ranh giới triển khai production

Khi triển khai thật, Nginx phục vụ build frontend (fallback về `index.html` cho `/products` và `/products/{slug}`), định tuyến `/api/` vào `backend/public/index.php` qua PHP-FPM và phục vụ `/uploads/` như tệp tĩnh. Catalog upload mặc định lưu tại `backend/storage/uploads` (có thể đặt đường dẫn tuyệt đối khác bằng `UPLOAD_STORAGE_PATH`), luôn ở ngoài `backend/public`; PHP cần `upload_max_filesize` ít nhất 5 MiB và `post_max_size` lớn hơn giới hạn file (ví dụ `6M`/`7M`). Nginx phải ánh xạ chính xác thư mục này, không chấp nhận tên/path file từ request và tuyệt đối không chuyển PHP bên dưới `/uploads/` sang PHP-FPM. Ví dụ khi release nằm tại `/srv/threadline`:

Đặt các location sau ở cấp cao nhất trong cùng `server {}`. Đây là pattern production chuẩn cho upload và API: regex từ chối script trong `/uploads/` đứng trước generic PHP handler; `/uploads/` là plain prefix cố ý để regex còn được kiểm tra. Không dùng `^~` cho prefix này vì Nginx sẽ bỏ qua regex location cấp server. Static location chỉ đọc từ upload storage, `try_files` kết thúc bằng `=404`, không có PHP-FPM hoặc fallback vào app.

```nginx
location ~* ^/uploads/.*\.(?:php[0-9]?|phtml|phar)(?:/|$) {
    return 404;
}

location /uploads/ {
    alias /srv/threadline/backend/storage/uploads/;
    autoindex off;
    try_files $uri =404;
    add_header X-Content-Type-Options nosniff always;
}

location ~ \.php$ {
    return 404;
}

location /api/ {
    try_files $uri @api_front_controller;
}

location @api_front_controller {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME /srv/threadline/backend/public/index.php;
    fastcgi_param SCRIPT_NAME /index.php;
    fastcgi_pass unix:/run/php/php-fpm.sock;
}
```

Thay alias bằng đúng đường dẫn tuyệt đối mà `UPLOAD_STORAGE_PATH` cấu hình, vẫn nằm ngoài `backend/public`. Chỉ file ảnh do upload service đặt tên UUID và kiểm MIME thật mới được phục vụ. Với file không tồn tại, static location trả `404`; không được chuyển sang front controller. API `/api/` chỉ chuyển tới `backend/public/index.php`, là PHP entry point duy nhất. Nginx location precedence được mô tả trong [tài liệu Nginx về `location`](https://nginx.org/en/docs/http/ngx_http_core_module.html#location); `alias` map URI prefix sang storage path và `try_files ... =404` kết thúc bằng status code, không internal redirect ([`alias`](https://nginx.org/en/docs/http/ngx_http_core_module.html#alias), [`try_files`](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)).

### Kiểm tra cấu hình trước deploy

1. Thay alias và PHP-FPM socket bằng path/socket của release đích; xác nhận alias trỏ đúng upload directory ngoài document root và Nginx chỉ cần quyền đọc.
2. Trên host có Nginx, chạy `sudo nginx -t`; nếu syntax check fail thì không reload.
3. Chạy `sudo nginx -T` và kiểm tra effective `server {}`: upload-specific regex đứng trước generic PHP deny, `/uploads/` là plain prefix, static location chỉ có alias/`try_files ... =404` và không có `fastcgi_pass`, `proxy_pass`, named fallback hay fallback tới `index.php`. Xác nhận `/api/` gọi đúng named location tới `backend/public/index.php`.
4. Sau khi cấu hình hợp lệ và review đúng release path, reload theo quy trình deploy; kiểm tra một ảnh hợp lệ đã upload trả đúng MIME cùng `X-Content-Type-Options: nosniff`, và đường dẫn file không tồn tại trả `404`.

Repository không có Nginx deployment config để kiểm thử tại đây; các bước trên là yêu cầu validation khi có cấu hình release thực tế. Không báo `nginx -t` pass cho tới khi chạy lệnh trên cấu hình đích. Trước production rollout, cần chốt và triển khai kiểm soát chống thử credential tự động cho đăng nhập/đăng ký; API hiện chưa có rate limiting hoặc auth `429`. PHP development server chỉ dùng local. Tham chiếu [topology](../architecture/01-system-topology.md) khi thiết lập Ubuntu.
