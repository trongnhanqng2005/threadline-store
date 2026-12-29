# Ràng buộc kỹ thuật của threadline-store

Các mục **Bắt buộc** dưới đây là tiêu chí chất lượng của dự án. Không hạ thấp chúng để làm cho một thay đổi, kiểm thử hoặc CI chuyển sang xanh. Phân biệt chính sách mong muốn với những gì runner hiện kiểm tra được ở mục [Tình trạng kiểm tra hiện tại](#tình-trạng-kiểm-tra-hiện-tại).

## Stack và bảo mật kỹ thuật

- Backend dùng PHP 8.x thuần, Composer PSR-4 và một HTTP entry point tại `backend/public/index.php`. Cấm framework, Laravel và ORM. Triển khai trên Ubuntu Server với Nginx, PHP-FPM và MySQL 8.
- Thiết kế và sửa backend PHP bằng OOP, tuân thủ cả năm nguyên lý SOLID. Truy cập MySQL 8 qua PDO với `PDO::ATTR_EMULATE_PREPARES => false`; dùng prepared statements cho mọi truy vấn ứng dụng.
- Frontend dùng React, TypeScript, Vite, Tailwind CSS và shadcn/ui. Phát triển trên Windows với Laragon. Giữ đường dẫn và chữ hoa, chữ thường của tên tệp tương thích với Linux.
- `database/schema.dbml` là nguồn chuẩn duy nhất cho schema 3NF. Mọi thay đổi bảng phải đi kèm migration SQL đánh số tuần tự trong `database/migrations/`.
- API cần xác thực dùng JWT Bearer. Máy chủ luôn kiểm tra lại giá, tồn kho và coupon. Upload ảnh phải kiểm tra MIME thật bằng `finfo_file()`. Cấu hình web server phải chặn thực thi PHP bên dưới `/uploads/`.
- Không đưa secret vào source, tài liệu, log, artifact hoặc Git. `backend/.env` là cấu hình local bị ignore; không commit file này hay giá trị secret.

## Cơ sở dữ liệu Laragon local

Hai cơ sở dữ liệu local có vai trò cố định và không được dùng thay cho nhau:

| Database | Máy chủ | Vai trò và dữ liệu |
|---|---|---|
| `threadline_store` | Laragon MySQL tại `127.0.0.1:3306` | Cấu hình database dev/demo persistent phải nạp migration `001_init_schema.sql` và dữ liệu demo `002_seed_demo_data.sql`; sau khi khởi tạo có thể xem trong HeidiSQL. `backend/.env` của máy dev phải trỏ vào database này. |
| `threadline_store_test` | Cùng Laragon MySQL tại `127.0.0.1:3306` | Cấu hình database riêng cho PHPUnit Integration và Playwright E2E phải nạp migration `001_init_schema.sql`; chỉ nạp `002_seed_demo_data.sql` khi suite cần catalog demo. Các suite catalog/E2E hiện có dựa vào fixture demo. |

- **Cấm tuyệt đối** để kiểm thử tự động, fixture, lệnh setup/reset, migration thử nghiệm hoặc cleanup xóa, drop, truncate, reset hay làm mất dữ liệu trong `threadline_store`. Không chạy PHPUnit Integration hoặc Playwright E2E khi API/test process còn trỏ vào database này.
- Chỉ cho phép test ghi, cleanup hoặc reset trong `threadline_store_test`. Trước mỗi test run, xác minh cả API server lẫn process chạy test dùng host `127.0.0.1`, port `3306`, database `threadline_store_test`. Nếu target không rõ hoặc không xác minh được, dừng trước khi chạy test.
- `backend/.env` persistent giữ cấu hình dev `threadline_store`. Cấu hình test bằng environment variables chỉ trong các PowerShell process riêng cho API test và test runner; không đổi `.env` sang test database. Vite E2E phải proxy tới API test riêng, không tới API dev.
- Dev smoke test chỉ dùng API không ghi dữ liệu: GET health/catalog, request đăng ký sai dữ liệu để kiểm tra `422`, và email demo đã tồn tại để kiểm tra `409`. Chạy luồng tạo tài khoản thành công trên `threadline_store_test`, không tạo dữ liệu test mới trong database dev/demo.
- Khi cần xác minh lỗi mất kết nối database, chạy một PHP server riêng trên port khác bằng environment override chỉ trong process (ví dụ `DB_PORT=1`), rồi gọi API của server đó. Không dừng MySQL Laragon, không sửa `.env`, không thay đổi database dev và không dùng cấu hình tạm này cho server dev/test khác.

## Chất lượng kiểm thử và hành vi API

- Giữ đủ ba tầng kiểm thử: **Unit**, **Integration** và **E2E**. Integration ưu tiên HTTP qua API thật và MySQL thật; E2E dùng Playwright Chromium trên ứng dụng chạy thật; Unit kiểm tra kỹ logic thuần quan trọng như validator, chuẩn hóa dữ liệu, JWT helper, ánh xạ lỗi và phép tính giá/giảm giá/tồn kho. Không bỏ Unit vì Integration/E2E được ưu tiên.
- Cấm tắt, skip hoặc xóa test để vượt qua lỗi; cấm nới assertion, giảm phạm vi/độ nghiêm ngặt kiểm tra, hoặc thay MySQL thật bằng mock trong Integration/E2E để làm test hay CI xanh. Mock chỉ phù hợp với Unit khi nó cô lập một dependency; không được giả lập chính logic đang cần kiểm chứng.
- Trước khi báo hoàn tất một lát cắt, chạy đủ Unit, Integration và E2E trên đúng môi trường test; đồng thời smoke API trên `threadline_store` thật theo các giới hạn không ghi dữ liệu ở trên. Nếu một tầng chưa có test, runner không thực thi được, hoặc kết quả chưa được quan sát, báo rõ là khoảng trống; không gọi đó là pass.
- Không nuốt lỗi hoặc gộp mọi lỗi thành thông báo mơ hồ. Giữ các nhóm API phân biệt được: validation `422`, xung đột nghiệp vụ/dữ liệu trùng `409`, xác thực/phân quyền `401`/`403`, và lỗi server hoặc dependency `500`/`503`. Dùng `503` khi dịch vụ/dependency tạm không sẵn sàng và `500` cho lỗi server không dự kiến, phù hợp API contract. UI phải cho người dùng thông tin đúng với nhóm lỗi nhận được.

## Quyết định sản phẩm và UX

- Khi yêu cầu còn mơ hồ hoặc có nhiều phương án UX/kiến trúc đáng kể, dùng skill `interview-me` để làm rõ; không tự suy diễn câu trả lời. Trước khi triển khai một quyết định UX quan trọng hoặc thay quyết định kiến trúc đã chấp nhận, trình bày lựa chọn và hệ quả, rồi chờ người dùng chốt.
- ADR-005 hiện là quyết định **Accepted** cho Slice 2 về nơi lưu access token. Giữ quyết định này cho đến khi người dùng yêu cầu xem xét lại và phê duyệt thay đổi; không âm thầm mở lại hoặc sửa ADR-005 trong công việc khác.

## Tình trạng kiểm tra hiện tại

Các mục trên là chính sách dự án. Runner bảo vệ một số đường chạy PHPUnit Integration và Playwright E2E; guard không kiểm tra mọi lệnh SQL thủ công hay HTTP request tới server không guarded. Khi báo cáo, phân biệt rõ chính sách, lệnh đã chạy và những gì công cụ thực sự kiểm tra:

- `backend/phpunit.xml` khai báo `Integration` và `Unit`, nhưng suite mặc định là `Integration`; Integration bootstrap xác minh guarded API server và test database. `backend/phpunit.unit.xml` dùng Composer autoload trực tiếp nên Unit suite không cần MySQL/API server. `composer test:unit` chạy riêng Unit; `composer test:integration` chạy riêng Integration; `composer test` chọn cả hai. Chỉ kết quả PHPUnit quan sát được mới chứng minh test pass.
- `.github/workflows/ci.yml` cấu hình MySQL 8.4 disposable với database `threadline_store_test`, áp migration `001`, seed `002` và migration additive `003_cart_sync_receipts.sql` (chỉ thêm bảng receipt), rồi chạy PHP lint, Unit, Integration, frontend build và Playwright E2E. Local setup của `threadline_store_test` cũng áp migration `003` sau `001` và seed `002` nếu cần; không áp dụng yêu cầu đó lên database dev `threadline_store`, vốn vẫn bị cấm dùng cho test ghi/reset. CI khởi chạy hai guarded API process trên `18082` và `18083` cùng database, xác minh readiness JSON chính xác trên cả hai cho test cạnh tranh cart; E2E proxy vẫn dùng `18082`. CI không dùng Laragon databases. Workflow configuration tự nó không chứng minh GitHub Actions đã pass.
- `backend/tests/support/TestDatabaseGuard.php` yêu cầu host `127.0.0.1`, port `3306` và tên database chính xác `threadline_store_test`, xác nhận kết nối bằng `SELECT DATABASE()` và đòi readiness response từ guarded test router. Guarded router kiểm tra database trước request API; cart Integration xác minh readiness chính xác trên cả `127.0.0.1:18082` lẫn `127.0.0.1:18083`, còn Playwright kiểm tra endpoint `127.0.0.1:18082` và readiness payload trước E2E. Các guard này không bảo vệ SQL chạy thủ công hoặc server chạy trực tiếp không qua test router; người chạy vẫn phải đặt effective test target rõ ràng. `backend/.env.example` và fallback `backend/config/database.php` dùng database dev `threadline_store`; `backend/.env` persistent phải tiếp tục trỏ database dev.
- Nếu implementation/CI thay đổi các guard hoặc các bước pipeline, cập nhật giới hạn này theo source đang có; không hạ các chính sách database/test ở trên để hợp thức hóa một runner thiếu bảo vệ.
