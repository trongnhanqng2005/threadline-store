# Hướng dẫn làm việc cho threadline-store

## Bắt đầu công việc

- Đọc `docs/README.md` trước để xác định phạm vi rồi chỉ đọc các tài liệu liên quan trực tiếp đến nhiệm vụ.
- Luôn đọc `CONSTRAINTS.md` trước khi thiết kế hoặc sửa code. Áp dụng các ràng buộc cứng trong tệp này.
- Trong kế hoạch và báo cáo, phân biệt quyết định đã xác nhận, đề xuất mới và câu hỏi còn mở.

## Kiến trúc monorepo

- `backend/` cung cấp REST API bằng PHP thuần. Cấm dùng Laravel. Dùng Composer để autoload theo PSR-4. Kết nối MySQL qua PDO và dùng prepared statements cho truy vấn. `backend/public/index.php` là điểm vào HTTP duy nhất.
- Thiết kế và triển khai backend PHP bắt buộc dùng lập trình hướng đối tượng (OOP) và tuân thủ cả năm nguyên lý SOLID. Áp dụng yêu cầu này khi thiết kế mới, sửa mã và review backend.
- `frontend/` dùng React, TypeScript, Vite, Tailwind CSS và shadcn/ui.
- `database/` chứa các migration `.sql` được đánh số tuần tự.

## Môi trường

- Phát triển trên Windows với Laragon. Triển khai trên Ubuntu Server với Nginx, PHP-FPM và MySQL.
- Dùng đường dẫn tương thích với Windows và Linux. Tham chiếu đúng chữ hoa và chữ thường của tên tệp, thư mục và đường dẫn import vì Linux phân biệt chữ hoa và chữ thường.
- Lưu và chỉnh sửa cấu hình dự án trong kho này. Cấm chỉnh sửa hoặc cài đặt vào `~/.codex/` và `~/.agents/`.
- Lưu cache npm, trình duyệt Playwright, profile thử nghiệm, tệp tạm và đầu ra của skill trong `.artifacts/`. Dùng `npx -y` khi cần tải công cụ. Cấm cài npm ở phạm vi toàn cục.
- Trong PowerShell ngoài Codex, chạy `. ./.codex/project-env.ps1` từ gốc dự án trước khi chạy công cụ. Codex dùng môi trường trong `.codex/config.toml` cho workspace tin cậy. Nếu dự án đổi vị trí trên Windows, cập nhật các đường dẫn tuyệt đối trong tệp TOML. Chạy bộ E2E của dự án bằng `npm --prefix frontend run test:e2e`. Khi gọi Playwright CLI trực tiếp theo skill `playwright`, dùng wrapper đi kèm để giữ cache và trình duyệt trong dự án.

## Quy tắc bắt buộc về skill và MCP

### UI/UX và thiết kế

Mọi tác vụ thiết kế, triển khai hoặc review giao diện phải bắt đầu bằng skill `ui-ux-pro-max`. Chỉ bộ bảy skill từ [`nextlevelbuilder/ui-ux-pro-max-skill`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) được quyết định và triển khai UI/UX, layout, màu, typography, design tokens, component, styling, hình ảnh, thương hiệu và banner. Cấm dùng skill từ [`addyosmani/agent-skills`](https://github.com/addyosmani/agent-skills) hoặc bộ khác để quyết định, triển khai hoặc duyệt thẩm mỹ giao diện.

- Trước khi viết JSX hoặc CSS cho giao diện, đọc [Design System của dự án](docs/design/design-system.md). Khi làm trang mới hoặc đổi hướng thị giác, dùng `ui-ux-pro-max` với `--design-system` để đối chiếu hướng thiết kế với thương hiệu Threadline. Dùng `design-system` để ghi lại các quyết định cần bổ sung trong tài liệu hiện có, gồm phân cấp thị giác, typography, màu, spacing, hình ảnh, token, component, trạng thái và responsive. Hoàn tất bước này trước khi triển khai.
- Dùng `ui-styling` để triển khai theo Design System bằng Tailwind CSS và shadcn/ui, ưu tiên token ngữ nghĩa và component dùng chung. Sau khi triển khai, đối chiếu trên trình duyệt ở cả desktop và mobile. Kiểm tra bố cục, phân cấp thị giác, hình ảnh và các trạng thái tương tác có thể thấy. Dùng bộ UI UX Pro Max để quyết định các chỉnh sửa từ kết quả kiểm tra.
- Dùng `brand` cho nhận diện và giọng điệu thương hiệu, `banner-design` cho banner cửa hàng và chiến dịch, `slides` cho bài trình bày HTML. Dùng `design` để định hướng công việc cần nhiều chuyên môn trong bộ hoặc để xử lý logo, icon và tài sản nhận diện. Ưu tiên skill chuyên trách khi đầu ra đã rõ.

### Kiểm tra và chẩn đoán trình duyệt

1. Dùng `chrome-devtools` MCP trước để kiểm tra trang đang chạy, DOM, Console, Network, computed styles và hiệu năng. Chọn skill Chrome chuyên trách khi cần kiểm tra accessibility, LCP, cookie, bộ nhớ, kết nối hoặc trao đổi qua DevTools. Dùng `chrome-devtools-cli` khi tác vụ cần chạy từ terminal hoặc script.
2. Dùng `browser-testing-with-devtools` khi cần tái hiện hoặc kiểm tra hồi quy hành vi chức năng nhiều bước. Với review giao diện, dùng Chrome DevTools để thu thập bằng chứng và bộ UI UX Pro Max để đánh giá theo Design System.
3. Chỉ dùng `playwright` khi người dùng yêu cầu viết hoặc chạy kiểm thử E2E. Đây là skill chính cho yêu cầu E2E. Dùng DevTools hỗ trợ chẩn đoán khi cần.

Các skill ngoài bộ thiết kế chỉ được quan sát, đo đạc, đối chiếu và báo lỗi giao diện. Chuyển mọi quyết định hoặc thay đổi về UI/UX, màu sắc, bố cục, typography và styling cho skill chuyên trách trong bộ bảy. Quy tắc này cũng áp dụng với yêu cầu chỉnh CSS nhận qua DevTools.

### Đặc tả, triển khai và review

- Khi yêu cầu còn mơ hồ, dùng `interview-me` để làm rõ hoặc `idea-refine` để cân nhắc phương án. Dùng `spec-driven-development` chốt yêu cầu và tiêu chí nghiệm thu, rồi dùng `planning-and-task-breakdown` chia việc khi có nhiều bước phụ thuộc.
- Dùng `api-and-interface-design` cho hợp đồng API và ranh giới module. Dùng `incremental-implementation` để triển khai theo lát cắt. Dùng `test-driven-development` khi cần kiểm chứng logic backend, API hoặc hành vi chức năng. TDD là tùy chọn với logic frontend cần bảo vệ khỏi hồi quy. Thiết kế, bố cục, typography, token và styling dùng Design System và kiểm tra trực quan trên trình duyệt, không bắt buộc TDD hay test mới chỉ vì thay đổi thẩm mỹ. Dùng `debugging-and-error-recovery` để tìm nguyên nhân lỗi, `performance-optimization` cho hiệu năng tổng thể và `debug-optimize-lcp` khi cần đo riêng LCP trên trình duyệt.
- Dùng `code-review-and-quality` để review kỹ thuật và hành vi. Review thiết kế giao diện dùng bộ UI UX Pro Max và quy trình ở trên. Bổ sung `security-and-hardening` cho phần bảo mật và `doubt-driven-development` khi cần phản biện giả định có ảnh hưởng lớn. Dùng `code-simplification` khi phạm vi cho phép làm rõ mã mà vẫn giữ hành vi.
- Dùng `git-workflow-and-versioning` cho thao tác Git, `ci-cd-and-automation` cho pipeline và `shipping-and-launch` cho kiểm tra trước khi phát hành. Các skill này áp dụng theo yêu cầu công việc và theo giới hạn về UI ở trên.

## Báo cáo kết quả

- Ưu tiên integration test qua API backend và MySQL thật, cùng E2E test Playwright trên trình duyệt thật. Chỉ dùng unit test khi cần cho hàm tính toán thuần phức tạp.
- Khi thay đổi tính năng, hành vi người dùng, quy tắc nghiệp vụ, API, dữ liệu hoặc schema, hoặc cách chạy, test hay triển khai, cập nhật các tệp liên quan trong `docs/`. Cuối báo cáo hoàn thành, liệt kê các tài liệu đã sửa hoặc giải thích vì sao không cần sửa.
- Chỉ báo hoàn thành sau khi có bằng chứng kiểm tra thực tế phù hợp với thay đổi. Ví dụ, chạy `php -l` cho tệp PHP đã sửa, kiểm thử API khi sửa endpoint, hoặc kiểm tra build và Console khi sửa frontend.
- Ghi rõ phép kiểm tra đã chạy, kết quả và lý do cho mọi phần chưa thể xác minh.
