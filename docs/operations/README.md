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

Chỉ chạy [seed 002](../../database/migrations/002_seed_demo_data.sql) trên database demo hoặc kiểm thử riêng. Có thể chạy lại 002 để nạp lại dữ liệu mẫu mà không tạo bản ghi trùng. Seed gồm 10 sản phẩm, ảnh WebP theo màu và biến thể hết hàng `TEE-INK-M`. Khi chạy lại, seed nâng cấp URL SVG gốc của ảnh demo sang WebP; URL ảnh tùy chỉnh và ảnh khác được giữ nguyên. Các upsert sản phẩm/biến thể vẫn áp dụng lại giá trị demo như trước. Hai tài khoản `admin@threadline.local` và `customer@threadline.local` dùng mật khẩu demo `ThreadlineDemo!2026`. Chưa có chức năng đăng nhập. Không nạp seed lên production.

Chép `backend/.env.example` thành `backend/.env` và điền `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME` và `DB_PASSWORD` bằng thông tin của database local. Dùng tài khoản ứng dụng riêng với quyền tối thiểu. PHPUnit dùng cùng cấu hình DB để xác minh kết nối PDO. Trong một terminal, chạy từ gốc dự án:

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

PHPUnit kiểm tra health và API catalog qua HTTP với MySQL thật. Dùng cùng database kiểm thử cho PHPUnit và PHP server. Test ẩn sản phẩm cần quyền SELECT, INSERT và DELETE để tạo rồi dọn các bản ghi tạm trong categories, products và product_variants. Playwright khởi động Vite trên cổng `4173` và kiểm tra luồng chọn sản phẩm, màu, size và trạng thái hết hàng trên Chromium. Cache và báo cáo nằm trong `.artifacts/`. GitHub Actions chạy trên push vào `main` và PR hướng tới `main`, lưu báo cáo và log nếu thất bại.

## Ranh giới triển khai

Khi triển khai thật, Nginx phục vụ build frontend (fallback về `index.html` cho `/products` và `/products/{slug}`), định tuyến `/api/` vào `backend/public/index.php` qua PHP-FPM và phục vụ `/uploads/` như tệp tĩnh. Cấu hình Nginx phải chặn truy cập hoặc thực thi PHP dưới `/uploads/`. PHP development server chỉ dùng local. Tham chiếu [ràng buộc kỹ thuật](../../CONSTRAINTS.md) và [topology](../architecture/01-system-topology.md) khi thiết lập Ubuntu.
