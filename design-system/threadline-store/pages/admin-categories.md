# Danh mục quản trị — Page Override

**Inherits:** [MASTER.md](../MASTER.md) | **Scope:** Danh sách phân cấp và tạo/sửa danh mục trong backoffice.

## Đã xác nhận

- Chỉ Admin/Staff truy cập các route quản trị; backend vẫn là nguồn xác thực phiên và RBAC.
- Danh mục có tên, slug, danh mục cha tùy chọn, thứ tự và trạng thái. Tôn trọng shape, validation, phân trang và mã lỗi của API hiện hữu; không sửa API.
- Danh sách desktop là data table có header ngữ nghĩa. Hàng con thể hiện quan hệ cha-con bằng tên/indentation có nhãn; không dựa riêng vào màu hoặc icon. Mobile dùng các dòng/card dọc, không tràn ngang.
- Có nút “+ Thêm danh mục”. Tạo/sửa mở cùng form trong shadcn Sheet hoặc Dialog; trên viewport hẹp form chiếm gần toàn chiều rộng và có tiêu đề, nút đóng, nút hủy và nút lưu rõ ràng. Mở sửa điền dữ liệu hiện tại; đóng/hủy bỏ draft; thành công đóng form, thông báo và làm mới danh sách. Lỗi giữ draft để sửa tiếp.
- Bảng có ô tìm kiếm, shadcn Select lọc cha và trạng thái, nhãn trạng thái bằng chữ, và phân trang theo `meta` API. Giữ nguyên các tham số query mà route đang hỗ trợ; khi đổi filter/search reset page về 1 nếu hành vi API/UI hiện tại làm vậy. Không thêm filter API mới. Xóa lọc có thể dùng nút reset.
- Vô hiệu hóa cần xác nhận; khi API trả `409 RESOURCE_IN_USE`, giữ nguyên dòng và báo nguyên nhân cạnh thông báo thao tác.

## Hợp đồng form và trạng thái

- Trường bắt buộc và validation theo endpoint hiện hữu: tên/slug, danh mục cha hợp lệ nếu chọn, thứ tự không âm và trạng thái. Lỗi `422` nằm sát field tương ứng; duplicate slug nêu rõ xung đột. `401`/`403`, `404`, `409`, lỗi mạng và lỗi server có thông điệp riêng, không bị gộp thành lỗi chung.
- Submit khóa submit lặp và hiển thị pending; lỗi không xóa nhập liệu. Sau success hiển thị thông báo ngắn, cập nhật bảng và giữ focus trong ngữ cảnh phù hợp.
- Loading giữ kích thước vùng bảng; empty hệ thống và không kết quả lọc phân biệt được; lỗi tải có nút thử lại.
- Tất cả field có label hiển thị, Select dùng bàn phím, icon Lucide có nhãn khi là điều khiển; icon trang trí `aria-hidden`. Sheet/Dialog có heading, tên truy cập được, focus ban đầu hợp lý, focus containment khi modal, đóng bằng Escape/nút đóng và trả focus về trigger.
- Active nav dùng `aria-current="page"`; lỗi dùng `role="alert"`, kết quả async dùng status text. Không dùng màu làm tín hiệu duy nhất.

## Hướng thiết kế kế thừa

- Kế thừa monochrome tokens, Lora cho heading, sans hệ thống cho UI/dữ liệu, canvas stone nhẹ và bề mặt card trắng, border hairline/control, góc vuông, flat elevation và focus ring của MASTER. Không thêm token/palette admin; không dùng màu, font hay bóng do aggregate CLI gợi ý.
- App shell dùng wordmark Threadline sans ở sidebar/topbar và badge chữ “ADMIN” cho khu quản trị. Nav có trạng thái active dễ nhận biết bằng nền/viền theo token hiện có cùng `aria-current`; không hiển thị badge này như trạng thái quyền người dùng.
- Dùng Lucide React nhất quán với dependency hiện có; icon hỗ trợ quét nhanh, kèm text label trên hành động quan trọng. Data table gồm header, search, shadcn Select, trạng thái, pagination và action có tên.
- Canvas nền stone rất nhẹ, card/table surface trắng, đường phân cách mảnh. Không thêm KPI, hero hay dashboard trang trí.
- Desktop 1440/1100: sidebar cố định, bảng rộng, toolbar gọn và form Sheet/Dialog vừa đủ. 375: sidebar thành disclosure có `aria-expanded`/`aria-controls`, Escape đóng và focus trả trigger; bộ lọc xếp dọc, bảng chuyển dòng/card; không cuộn ngang toàn trang. Kiểm tra cả 768/1024.
- Target tương tác tối thiểu 44×44px, cách nhau từ 8px; hover không làm layout nhảy, transition 150–220ms và tôn trọng reduced motion. Mục tiêu không có horizontal overflow ở mọi kích thước kiểm tra.

## Checklist UX nghiệm thu

- [ ] Tại 1440px: wordmark, badge ADMIN, sidebar, active nav, heading, “+ Thêm danh mục”, search, Select, table headers, rows phân cấp, trạng thái và pagination hiển thị rõ.
- [ ] Tại 1100px: toolbar/filter reflow không chồng; table vẫn đọc; form dialog/sheet không che heading hoặc focus.
- [ ] Tại 375px: navigation disclosure vận hành bằng bàn phím; filter stack; rows dễ quét; form dùng viewport; không horizontal overflow.
- [ ] Thử mở/đóng form, Escape, focus return, create/edit fill, cancel, submit pending, thành công, lỗi field, lỗi API và giữ draft.
- [ ] Thử search/filter/reset/page, empty/error/retry, phân cấp cha-con, vô hiệu hóa/cancel và conflict `409`.
- [ ] Tab/Shift+Tab/Enter/Space; focus rõ và không bị sticky header che; labels, alert/status, `aria-current` và tên icon điều khiển đọc được.
- [ ] Kiểm tra route `/admin/categories` ở 1440, 1100, 375; chụp screenshot từng viewport và lưu theo quy ước artifact dự án.

## UI Pro Max evidence và reconciliation

- Persist CLI: `admin apparel category hierarchy` + `--design-system --persist --page admin-categories`; App Shell / Filterable Data Table, Minimalism & Swiss Style. CLI đề xuất green/orange và Outfit/Work Sans; loại vì trái MASTER.
- UX query `admin category hierarchy accessible form states` trả breadcrumb chỉ cần cho depth 3+, heading hierarchy và accessible names cho icon button. Áp dụng heading tuần tự, nhãn điều khiển; chỉ dùng breadcrumb nếu route hierarchy thực tế có từ 3 cấp.
- Icons query `accessible icon button label` (retry sau khi `admin data table action icon labels` trả 0) gợi ý semantics theo ngữ cảnh, icon trang trí `aria-hidden`, icon-only control có accessible name. Chọn Lucide theo dependency dự án; không đổi thư viện theo kết quả CLI.
- React query `React category form state lifecycle` gợi ý local state cho input đơn giản, lazy initialization nếu tính toán khởi tạo nặng, và theo dõi trạng thái action. Dùng state tối thiểu theo component hiện hữu; kết quả CLI không bắt buộc chuyển form sang một API state mới.
- Search là evidence gợi ý. MASTER, API contract và hành vi route hiện có có ưu tiên cao hơn.

## Còn mở

- Chưa có review hình ảnh trình duyệt ở các kích thước nêu trên; checklist là tiêu chí cho lượt triển khai và reviewer độc lập.
- Nếu endpoint hiện tại không hỗ trợ lọc/search nào trong checklist UI chung, giữ đúng endpoint/behavior thực tế và báo phần đó là gap thay vì tự mở rộng API.
