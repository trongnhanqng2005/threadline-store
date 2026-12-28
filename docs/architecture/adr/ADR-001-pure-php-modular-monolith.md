# ADR-001: PHP thuần theo Modular Monolith

## Trạng thái

Accepted — hướng nền tảng được yêu cầu trong đặc tả kiến trúc V1.

## Ngày

2026-12-29

## Bối cảnh

V1 cần REST API cho một cửa hàng single-vendor, deploy trên Ubuntu/Nginx/PHP-FPM. Các luồng catalog, cart, order, coupon và after-sales có nhiều transaction liên module nhưng chưa có nhu cầu deploy/scale độc lập. `AGENTS.md` quy định PHP thuần, Composer PSR-4 và cấm Laravel.

## Quyết định

Dùng PHP 8.x thuần, Composer PSR-4 (`App\` → `src/`) và Modular Monolith. Một process/deployment có module nghiệp vụ; mỗi module theo Controller → Service → Repository. `backend/public/index.php` là HTTP entrypoint duy nhất.

## Phương án cân nhắc

- **Laravel:** hệ sinh thái phong phú nhưng bị cấm theo quy tắc dự án và thêm convention/framework ngoài mục tiêu V1.
- **Microservices:** tách deploy và scale nhưng tăng vận hành, network failure và phân tán transaction; chưa có nhu cầu V1.
- **PHP scripts không ranh giới module:** khởi đầu đơn giản nhưng làm khó kiểm soát trách nhiệm khi nghiệp vụ tăng.

## Hệ quả

- Cần tự định nghĩa rõ Core HTTP/security/database và conventions; không dựa vào framework lifecycle.
- Module có thể được kiểm tra/tổ chức độc lập nhưng cùng deploy; transaction checkout có thể dùng PDO transaction trong một database.
- Nếu sau này có tải hoặc ownership khác nhau, đánh giá trích module qua ADR mới thay vì tách sớm.
