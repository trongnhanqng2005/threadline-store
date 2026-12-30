Read CONSTRAINTS.md before writing code. Do not weaken it to make a change pass.

# Hướng dẫn làm việc cho threadline-store

## Bắt đầu công việc

- Đọc `docs/README.md` trước để xác định phạm vi rồi chỉ đọc các tài liệu liên quan trực tiếp đến nhiệm vụ.
- Luôn đọc `CONSTRAINTS.md` trước khi thiết kế hoặc sửa code. Áp dụng các ràng buộc cứng trong tệp này.
- Trong kế hoạch và báo cáo, phân biệt quyết định đã xác nhận, đề xuất mới và câu hỏi còn mở.

### Work Order và ủy quyền

- Orchestrator thuần điều phối: đọc tài liệu cần thiết, phân rã công việc, viết Work Order, giao đúng phạm vi, kiểm tra bằng chứng/diff và tổng hợp báo cáo; không tự nhận thay vai trò executor, reviewer hoặc verifier.
- Mọi Work Order phải có đúng năm phần: **(1) mục tiêu; (2) phạm vi và file cần đọc/sửa; (3) điều cấm và ràng buộc; (4) các bước; (5) nghiệm thu và bằng chứng cần trả về**. Nêu rõ skill bắt buộc, model/effort yêu cầu, quyền đọc/sửa, cách kiểm chứng và điều kiện dừng phù hợp.
- Tối đa ba subagent hoạt động song song. Giao quyền sở hữu file tách biệt; không để nhiều agent cùng sửa một file. Dùng subagent cho phần độc lập như discovery, review hoặc kiểm chứng khi giúp tăng chất lượng/tốc độ; không ủy quyền phần phụ thuộc chặt.
- Phân vai **Author ≠ Reviewer ≠ Verifier**. Reviewer độc lập phản biện thay đổi; verifier độc lập kiểm tra kết quả và bằng chứng. Nếu runtime không hỗ trợ model/effort được yêu cầu hoặc không cung cấp vai trò độc lập, nêu rõ giới hạn và không tự nhận đã xác minh.
- Áp dụng **Zero Blind Trust**: orchestrator đọc diff cuối, đối chiếu từng thay đổi với Work Order, kiểm tra bằng chứng thay vì tin báo cáo của executor. Nếu phát hiện vấn đề, gửi Remediation Work Order cho đúng chủ sở hữu file, nêu vị trí, bằng chứng, sửa đổi cần thiết và cách nghiệm thu; sau đó kiểm tra lại.
- Luồng OpenCode CLI được phép dùng `openai/gpt-6-luna#high` qua Bridge Codex `gpt-6-luna` cho công việc triển khai TSX/CSS/shadcn, Data Table, Sheet/Dialog, điều hướng, Playwright, bản nháp docs và refactor nhỏ. Codex subagent `gpt-6-luna` dùng cho discovery, spec, UI/UX, sửa lỗi phức tạp, review/verification độc lập, DevTools và Git. Không giả định subagent kế thừa model chính.
- Work Order và báo cáo ghi model/effort yêu cầu. Chỉ ghi model/effort thực tế nếu runtime metadata cho phép quan sát; nếu không, ghi rõ metadata không khả dụng và không suy đoán.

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

- Trước khi viết JSX hoặc CSS, đọc [Design System của dự án](docs/design/design-system.md), `frontend/package.json`, `design-system/threadline-store/MASTER.md`, override của trang nếu có và component liên quan. Kế thừa Master hiện có; không ghi đè quyết định thiết kế đã lưu.
- Mọi trang mới hoặc sửa phải hoàn tất đủ năm bước trước khi chốt UI:
  1. **Analyze:** kiểm tra stack/package, Master, page override và component hiện có.
  2. **Inherit:** đối chiếu hướng thiết kế với `design-system/threadline-store/MASTER.md`; Master là nguồn chuẩn chung.
  3. **Persist page override:** từ project root chạy CLI thực tế `.agents/skills/ui-ux-pro-max/scripts/search.py` với query vị trí, `--design-system --persist --page "<ten-trang>" --project-name "Threadline Store" --output-dir $projectRoot`. Ví dụ:
     ```powershell
     $projectRoot = (Resolve-Path .).Path
     python .agents/skills/ui-ux-pro-max/scripts/search.py "clothing storefront account registration responsive form" --design-system --persist --page "auth" --project-name "Threadline Store" --output-dir $projectRoot
     ```
     CLI xác nhận `--page` cần `--persist`, các cờ lưu cần `--design-system`; file Master/page đã tồn tại sẽ được bỏ qua nếu không có `--force`. Không dùng `--force` nếu chưa được người dùng cho phép.
  4. **UX evidence:** chạy ba truy vấn riêng cho UX, icon và React; CLI không cho kết hợp `--domain` với `--stack`:
     ```powershell
     python .agents/skills/ui-ux-pro-max/scripts/search.py "accessible auth form validation focus" --domain ux
     python .agents/skills/ui-ux-pro-max/scripts/search.py "account registration user profile" --domain icons
     python .agents/skills/ui-ux-pro-max/scripts/search.py "React auth form state validation" --stack react
     ```
     Ghi checklist UX cụ thể và kết quả truy vấn vào `design-system/threadline-store/pages/<ten-trang>.md`; checklist phải bao gồm trạng thái và tương tác của trang, không chỉ các quy tắc chung.
  5. **Implement and review:** chỉ sau khi page override được reviewer duyệt mới triển khai bằng `ui-styling` và shadcn/ui theo token/component hiện có. Design Reviewer độc lập dùng Chrome DevTools kiểm tra tương tác thực ở 1440px, 1100px và 375px, đối chiếu checklist, keyboard/focus, validation/error/loading state, tính nhất quán thương hiệu và Console. Console sạch không thay thế review tương tác.
- Dùng `design-system` để ghi lại quyết định cần bổ sung trong tài liệu hiện có: phân cấp thị giác, typography, màu, spacing, hình ảnh, token, component, trạng thái và responsive. Dùng `brand` cho nhận diện/giọng điệu, `banner-design` cho banner chiến dịch, `slides` cho bài trình bày HTML, và `design` cho công việc cần nhiều chuyên môn trong bộ hoặc xử lý logo/icon. Các skill ngoài bộ bảy chỉ được quan sát/đo/đối chiếu lỗi giao diện, không quyết định thẩm mỹ.

### Kiểm tra và chẩn đoán trình duyệt

1. Dùng `chrome-devtools` MCP trước để kiểm tra trang đang chạy, DOM, Console, Network, computed styles và hiệu năng. Chọn skill Chrome chuyên trách khi cần kiểm tra accessibility, LCP, cookie, bộ nhớ, kết nối hoặc trao đổi qua DevTools. Dùng `chrome-devtools-cli` khi tác vụ cần chạy từ terminal hoặc script.
2. Dùng `browser-testing-with-devtools` khi cần tái hiện hoặc kiểm tra hồi quy hành vi chức năng nhiều bước. Với review giao diện, dùng Chrome DevTools để thu thập bằng chứng và bộ UI UX Pro Max để đánh giá theo Design System.
3. Chỉ dùng `playwright` khi người dùng yêu cầu viết hoặc chạy kiểm thử E2E. Đây là skill chính cho yêu cầu E2E. Dùng DevTools hỗ trợ chẩn đoán khi cần.

Các skill ngoài bộ thiết kế chỉ được quan sát, đo đạc, đối chiếu và báo lỗi giao diện. Chuyển mọi quyết định hoặc thay đổi về UI/UX, màu sắc, bố cục, typography và styling cho skill chuyên trách trong bộ bảy. Quy tắc này cũng áp dụng với yêu cầu chỉnh CSS nhận qua DevTools.

### Đặc tả, triển khai và review

- Trong repo chỉ dùng đúng hai bộ skill: `addyosmani/agent-skills` và `nextlevelbuilder/ui-ux-pro-max-skill`. Gọi skill thực tế tương ứng trong `.agents/skills/`; không dùng tên collection hoặc slash command không tồn tại như skill. Chỉ bộ bảy skill UI/UX của `nextlevelbuilder/ui-ux-pro-max-skill` được quyết định và triển khai giao diện; skill engineering chỉ định nghĩa yêu cầu/hành vi kỹ thuật.
- Với feature/bug code, theo trình tự: đọc `CONSTRAINTS.md` → `interview-me` khi còn điểm mơ hồ/quyết định UX cần người dùng chốt → `spec-driven-development` → `planning-and-task-breakdown` (nếu nhiều bước, viết Work Order đủ năm phần trước khi giao) → `incremental-implementation` → `code-simplification` → chạy đủ Unit + Integration + E2E theo database/test policy → review kỹ thuật bằng `code-review-and-quality` và rà bảo mật bằng `security-and-hardening` ở hai lượt độc lập → `shipping-and-launch` khi chuẩn bị phát hành.
- Dùng `api-and-interface-design` cho hợp đồng API và ranh giới module. Dùng `test-driven-development` khi cần kiểm chứng logic backend/API/hành vi chức năng. TDD là tùy chọn với logic frontend cần bảo vệ khỏi hồi quy; không yêu cầu test mới chỉ vì thay đổi thẩm mỹ. Dùng `debugging-and-error-recovery` để tìm nguyên nhân lỗi, `performance-optimization` cho hiệu năng tổng thể và `debug-optimize-lcp` khi cần đo riêng LCP trên trình duyệt.
- Dùng `doubt-driven-development` khi cần phản biện giả định có ảnh hưởng lớn. Dùng `git-workflow-and-versioning` cho thao tác Git, `ci-cd-and-automation` cho pipeline. Khi hướng dẫn cleanup branch/worktree trong Git skill xung đột với chính sách repo này, `AGENTS.md` được ưu tiên: giữ feature branch local và remote sau merge; không tự merge hoặc xóa branch/worktree, chỉ thực hiện theo lệnh rõ ràng của người dùng. Các skill này áp dụng theo yêu cầu công việc và theo giới hạn về UI ở trên.

## Báo cáo kết quả

- Giữ đủ Unit, Integration (HTTP + MySQL thật) và E2E (Playwright Chromium) cho lát cắt. Đặc biệt thêm Unit test kỹ cho logic thuần quan trọng; không thay đổi chuẩn này theo suite hiện có.
- Khi thay đổi tính năng, hành vi người dùng, quy tắc nghiệp vụ, API, dữ liệu hoặc schema, hoặc cách chạy, test hay triển khai, cập nhật các tệp liên quan trong `docs/`. Cuối báo cáo hoàn thành, liệt kê các tài liệu đã sửa hoặc giải thích vì sao không cần sửa.
- Chỉ báo hoàn thành sau khi có bằng chứng kiểm tra thực tế phù hợp với thay đổi. Ví dụ, chạy `php -l` cho tệp PHP đã sửa, kiểm thử API khi sửa endpoint, hoặc kiểm tra build và Console khi sửa frontend.
- Ghi rõ phép kiểm tra đã chạy, kết quả và lý do cho mọi phần chưa thể xác minh.
- Dùng hướng dẫn database/test separation trong `CONSTRAINTS.md` và `docs/operations/README.md`. Không coi sự tồn tại của lệnh Composer/CI là bằng chứng rằng Unit đã chạy hoặc test đang dùng database an toàn.
