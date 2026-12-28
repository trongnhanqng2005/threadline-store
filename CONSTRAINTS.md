# Ràng buộc kỹ thuật của threadline-store

- Backend dùng PHP 8.x thuần, Composer PSR-4 và một HTTP entry point tại `backend/public/index.php`. Cấm framework, Laravel và ORM. Triển khai trên Ubuntu Server với Nginx, PHP-FPM và MySQL 8.
- Truy cập MySQL 8 qua PDO với `PDO::ATTR_EMULATE_PREPARES => false`. Dùng prepared statements cho tất cả truy vấn ứng dụng.
- Frontend dùng React, TypeScript, Vite, Tailwind CSS và shadcn/ui. Phát triển trên Windows với Laragon. Giữ đường dẫn và chữ hoa, chữ thường của tên tệp tương thích với Linux.
- `database/schema.dbml` là nguồn chuẩn duy nhất cho schema 3NF. Mọi thay đổi bảng phải đi kèm migration SQL đánh số tuần tự trong `database/migrations/`.
- API cần xác thực dùng JWT Bearer. Máy chủ luôn kiểm tra lại giá, tồn kho và coupon. Upload ảnh phải kiểm tra MIME thật bằng `finfo_file()`. Cấu hình web server phải chặn thực thi PHP bên dưới `/uploads/`.
- Ưu tiên integration test qua HTTP và MySQL thật, cùng E2E test Playwright trên trình duyệt thật. Chỉ dùng unit test khi cần kiểm chứng hàm tính toán thuần phức tạp.
