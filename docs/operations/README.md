# Operations

## Chạy storefront local trên Windows

Dùng terminal Laragon hoặc PowerShell có PHP 8.3+, Composer 2, MySQL 8 client và Node.js 20.19+ hoặc 22.12+. PHP cần bật `pdo_mysql`, `curl` và các extension do Composer yêu cầu. Chạy MySQL của Laragon trước. Dùng database riêng cho kiểm thử, ví dụ `threadline_test`.

Từ gốc dự án, nạp môi trường và cài dependency theo lockfile:

```powershell
. ./.codex/project-env.ps1
$env:COMPOSER_HOME = Join-Path (Resolve-Path .artifacts).Path 'composer-home'
$env:COMPOSER_CACHE_DIR = Join-Path (Resolve-Path .artifacts).Path 'composer-cache'
composer --working-dir=backend install
npm --prefix frontend ci
npm --prefix frontend exec -- playwright install chromium
```

Tạo database trống bằng tài khoản có quyền DDL, rồi chạy [migration 001](../../database/migrations/001_init_schema.sql) một lần từ gốc dự án. Thay `root` hoặc `3306` bằng thông tin máy local nếu cần.

```powershell
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p -e "CREATE DATABASE threadline_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci"
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_test -e "source database/migrations/001_init_schema.sql"
mysql --default-character-set=utf8mb4 -h 127.0.0.1 -P 3306 -u root -p threadline_test -e "source database/migrations/002_seed_demo_data.sql"
```

Chỉ chạy [seed 002](../../database/migrations/002_seed_demo_data.sql) trên database demo hoặc kiểm thử riêng. Có thể chạy lại 002 để nạp lại dữ liệu mẫu mà không tạo bản ghi trùng. Seed gồm 10 sản phẩm, ảnh WebP theo màu và biến thể hết hàng `TEE-INK-M`. Khi chạy lại, seed nâng cấp URL SVG gốc của ảnh demo sang WebP; URL ảnh tùy chỉnh và ảnh khác được giữ nguyên. Các upsert sản phẩm/biến thể vẫn áp dụng lại giá trị demo như trước. Hai tài khoản `admin@threadline.local` và `customer@threadline.local` dùng mật khẩu demo `ThreadlineDemo!2026` để đăng nhập local/test. Không nạp seed hoặc dùng credential demo trên production.

Chép `backend/.env.example` thành `backend/.env` và điền `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` và `DB_PASSWORD` bằng thông tin của database local. Tạo một `JWT_SECRET` ngẫu nhiên, riêng cho môi trường, tối thiểu 32 bytes; có thể tạo chuỗi hex bằng `openssl rand -hex 32`. Giá trị `JWT_SECRET=replace-me` trong file mẫu là placeholder không hợp lệ và sẽ làm ứng dụng từ chối khởi động. `JWT_TTL_SECONDS` là tùy chọn, mặc định 3600 giây. Không dùng lại secret giữa local, CI và production. Dùng tài khoản ứng dụng riêng với quyền tối thiểu.

Từ gốc dự án, tạo database kiểm thử riêng và nạp migration/seed như trên. PHPUnit integration gửi request qua HTTP và ghi user/address test vào MySQL thật; các hàng user tạo ngẫu nhiên còn lại sau test, nên dùng database có thể bỏ và không dùng production hay database có dữ liệu cần giữ. Dùng cùng cấu hình DB để xác minh kết nối PDO. Trong một terminal, chạy từ gốc dự án:

```powershell
$public = (Resolve-Path backend/public).Path
php -S 127.0.0.1:18080 -t $public (Join-Path $public 'index.php')
```

Trong terminal khác, chạy `npm --prefix frontend run dev` và mở `http://127.0.0.1:5173`. Vite proxy `/api` và `/uploads` đến `http://127.0.0.1:18080`. Nếu đổi cổng PHP, đặt `BACKEND_PROXY_TARGET` tương ứng trong `frontend/.env.local` và đặt `HEALTH_TEST_BASE_URL` cho PHPUnit.

## Kiểm tra

Giữ PHP và MySQL chạy. Từ gốc dự án, chạy:

```powershell
. ./.codex/project-env.ps1
composer --working-dir=backend test:integration
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```

PHPUnit chạy health, catalog và integration auth/profile/address qua HTTP với MySQL thật; auth tests tạo user và address records trên database, nên dùng database disposable. Test ẩn sản phẩm cần quyền SELECT, INSERT và DELETE để tạo rồi dọn các bản ghi tạm trong categories, products và product_variants. Playwright khởi động Vite trên cổng `4173` và kiểm tra Chromium E2E cho storefront và account flows. Cache và báo cáo nằm trong `.artifacts/`.

GitHub Actions chạy trên push vào `main` và PR hướng tới `main`: job dùng MySQL 8.4, sinh JWT secret tạm thời cho run, lint PHP, chạy integration tests, build frontend và chạy Playwright Chromium; report/log được lưu khi workflow thất bại. Xem [Spec Slice 2](../specs/slice-2-auth-addresses.md) và [Auth & Customer API](../api/01-auth-and-customer.md) để biết contract.

## Ranh giới triển khai

Khi triển khai thật, Nginx phục vụ build frontend (fallback về `index.html` cho `/products` và `/products/{slug}`), định tuyến `/api/` vào `backend/public/index.php` qua PHP-FPM và phục vụ `/uploads/` như tệp tĩnh. Cấu hình Nginx phải chặn truy cập hoặc thực thi PHP dưới `/uploads/`. Trước production rollout, cần chốt và triển khai kiểm soát chống thử credential tự động cho đăng nhập/đăng ký; API hiện chưa có rate limiting hoặc auth `429`. PHP development server chỉ dùng local. Tham chiếu [ràng buộc kỹ thuật](../../CONSTRAINTS.md) và [topology](../architecture/01-system-topology.md) khi thiết lập Ubuntu.
