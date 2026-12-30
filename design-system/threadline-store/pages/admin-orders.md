# Đơn hàng quản trị — Page Override

**Inherits:** [MASTER.md](../MASTER.md) | **Scope:** Tra cứu, xem chi tiết và xử lý trạng thái đơn hàng COD trong backoffice.

## Quyết định đã xác nhận

- Staff và Admin có cùng affordance trên trang đơn hàng theo quyền vận hành đã xác nhận. Backend tiếp tục xác thực phiên, quyền và transition cho mỗi thao tác.
- Danh sách dùng query đã công bố trong [Admin Backoffice API](../../../docs/api/05-admin-backoffice.md): tìm kiếm, lọc trạng thái đơn/thanh toán, khoảng ngày và phân trang. Nhân viên mở đơn để xem snapshot và lịch sử.
- Tiến trình giao hàng là `pending` → `preparing` → `shipping` → `delivered`. Chỉ ghi nhận COD đã thu khi đơn đã `delivered`; payment status vẫn hiển thị tách biệt với order status.
- Luồng duyệt/từ chối và COD theo [Slice 4, mục 4.4](../../../docs/specs/slice-4-admin-core.md), dùng các route hiện có trong [Admin Backoffice API](../../../docs/api/05-admin-backoffice.md). Khách chỉ gửi yêu cầu hủy từ `pending` theo [Slice 3 API](../../../docs/api/03-checkout-coupons-and-orders.md).
- Trên mobile, chọn một đơn chuyển từ danh sách sang màn chi tiết; thao tác quay lại giữ nguyên tìm kiếm, bộ lọc và trang hiện tại.

## Kế thừa thiết kế chung

- Dùng palette trắng/stone/ink, system sans cho dữ liệu, Lora cho tiêu đề trang, geometry vuông, bề mặt phẳng, 1px separators và focus ring theo MASTER. Không thêm màu thương hiệu hoặc bộ token admin riêng.
- Sidebar desktop chứa điều hướng quản trị và đánh dấu mục hiện tại bằng chữ/trạng thái ngữ nghĩa. Trên mobile, dùng nút disclosure có tên “Mở menu quản trị”/“Đóng menu quản trị”, `aria-expanded` và `aria-controls`; nội dung là landmark điều hướng có tên, không gán ARIA `menu` cho navigation thông thường. Escape đóng menu, chọn liên kết điều hướng và đóng menu, focus quay về trigger khi đóng.
- Mật độ thông tin ưu tiên quét nhanh: tiêu đề, filter bar, bảng/list, rồi vùng chi tiết. Tránh dashboard card, KPI trang trí và menu hành động chỉ xuất hiện khi hover.
- Giữ trang trong content width và gutters MASTER. Trên viewport hẹp, đổi bảng thành danh sách đơn dọc; không buộc toàn trang cuộn ngang.

## Danh sách đơn

- Heading “Đơn hàng” và bộ lọc đặt ngay trên kết quả. Search chấp nhận mã đơn, email hoặc số điện thoại. Filter gồm trạng thái đơn, trạng thái thanh toán, `from` và `to`; mỗi filter có tên hiển thị và thao tác xóa/reset.
- Bảng desktop dùng các cột có thể quét: mã đơn và ngày tạo, tổng tiền, trạng thái đơn, trạng thái thanh toán, liên kết/nút “Xem chi tiết”. Không hiển thị tên/số điện thoại khách nếu endpoint list không trả trường đó.
- Trạng thái đơn và thanh toán đều có nhãn chữ. Trạng thái chỉ có ý nghĩa điều hướng trong đúng filter; không dùng màu làm tín hiệu duy nhất.
- Pagination phản ánh `meta` từ API. Search/filter/page được ghi vào URL để refresh/back giữ truy vấn. Khi query thay đổi, đặt page về 1.
- Desktop giữ filter hiển thị cạnh search. Trên mobile, nút “Lọc đơn hàng” có `aria-expanded`/`aria-controls` và mở dialog modal có tên/heading; focus vào dialog và được giữ bên trong. Nút đóng hoặc Escape bỏ filter draft; “Đặt lại” xóa draft; “Áp dụng” commit order/payment status và `from`/`to`, cập nhật URL, về page 1 rồi đóng dialog. Focus quay lại trigger khi đóng; nút lọc nêu số filter đang áp dụng. Search `q` có nhãn riêng và cập nhật query theo debounce.
- Loading giữ khung bảng/list; empty toàn hệ thống và empty theo filter có nội dung riêng. Lỗi tải có nút thử lại; không xóa bộ lọc đang có khi request thất bại.
- Trên mobile, mỗi đơn là một cụm có mã, thời điểm, tổng, hai trạng thái và nút rõ ràng để mở chi tiết. Chọn mã/hành động mở route chi tiết thay cho panel hẹp cạnh danh sách.

## Chi tiết và xử lý đơn

- Màn chi tiết có đường quay lại danh sách, mã đơn, thời điểm, nhãn order/payment status, snapshot người nhận/địa chỉ, các dòng hàng, subtotal, discount, shipping, total, phương thức COD và status history.
- Khi status là `pending`, hành động tiếp theo là xác nhận chuẩn bị (`preparing`). Khi là `preparing`, hành động tiếp là bàn giao vận chuyển (`shipping`). Khi là `shipping`, hành động tiếp là xác nhận giao (`delivered`). Chỉ hiển thị hành động hợp lệ tiếp theo; không cho bỏ qua bước hoặc mở lại trạng thái cuối.
- Chỉ `cancel_requested` có thể được resolve. Hiển thị lý do khách đã lưu trong order/history; không yêu cầu nhập lại hoặc thay bằng dữ liệu UI. Slice 4 quy định khách yêu cầu từ `pending` qua [Slice 3 cancellation API](../../../docs/api/03-checkout-coupons-and-orders.md).
- “Duyệt hủy” dùng `PATCH /api/v1/admin/orders/{order_id}/status` với `order_status=cancelled` theo Slice 4 và Admin API. Xác nhận trước khi gửi; chỉ sau success mới hiển thị đã hủy. Backend hoàn tồn đúng một lần theo transition đã lưu.
- “Từ chối yêu cầu” dùng cùng status PATCH với `order_status=pending` và `note` bắt buộc, không rỗng, tối đa 255 ký tự. Báo lỗi cạnh textarea; giữ note khi request lỗi có thể sửa. Server xác nhận target khớp trạng thái nguồn persisted; sau success, hiển thị trạng thái do server trả và lý do từ chối trong lịch sử.
- Khi order status là `delivered` và payment status là `unpaid`, hiển thị nút “Xác nhận đã thu COD”. Gửi `PATCH /api/v1/admin/orders/{order_id}/payment-status` với `payment_status=paid` theo Admin API; đây là mutation riêng. Slice 4 quy định chỉ `unpaid → paid` sau `delivered`, không cho `paid → unpaid`, và chuyển sang delivered không tự đánh dấu paid. Trước delivered, API trả conflict; UI giải thích đơn chưa thể ghi nhận COD.
- Các submit mutation có pending state và chặn kích hoạt lặp. Lỗi `409 INVALID_STATE_TRANSITION` báo dữ liệu đã đổi, tải lại chi tiết và yêu cầu nhân viên kiểm tra trạng thái mới. Lỗi `422` gắn với trường/hành động; `401`/`403` báo phiên/quyền; `404` cho biết đơn không còn khả dụng.
- Sau mutation thành công, thông báo kết quả ngắn bằng vùng status, tải dữ liệu đơn và history mới, rồi giữ focus ở tiêu đề trạng thái hoặc vùng thông báo để người dùng tiếp tục đọc.

## Trạng thái và kiểm tra tương tác

- Kiểm tra tải danh sách/chi tiết, retry, empty, search theo từng loại khóa, filter đơn/payment/ngày, pagination, URL/back state, 404 và session/quyền hết hạn. Kiểm tra filter dialog mobile: heading/names, focus entry/containment, Escape/nút đóng bỏ draft, Reset, Apply commit URL/page, focus return, count filter, keyboard và screen reader.
- Kiểm tra server validation cho query status/date (`422`) hiển thị cạnh filter tương ứng mà vẫn giữ query hiện tại; không tự xóa filter khi request lỗi.
- Kiểm tra từng bước `pending` → `preparing` → `shipping` → `delivered`; không hiển thị transition sai; payment tách biệt; COD chỉ mở hành động thu sau khi đã delivered.
- Kiểm tra `cancel_requested` phát sinh từ yêu cầu khách ở `pending`: hiển thị lý do persisted, duyệt có xác nhận/transition `cancelled`, từ chối note rỗng/chỉ khoảng trắng, note dài 255 và 256 ký tự, từ chối hợp lệ về `pending`, pending state, double-submit, retry lỗi mạng và 409 khi đã được resolve cạnh tranh. Xác nhận restock chỉ báo sau khi backend thành công.
- Kiểm tra COD `unpaid → paid` chỉ sau `delivered`, trước đó nhận `409`, delivered không tự ghi paid, và không có thao tác `paid → unpaid`.
- Keyboard: đến mọi filter/nút/hàng bằng Tab, kích hoạt bằng Enter/Space, focus visible, modal/dialog giữ focus và trả focus đúng nơi, đóng mobile menu bằng nút rõ ràng. Screen reader nhận tên hành động, trạng thái, validation và kết quả async.
- Target tối thiểu 44×44px, khoảng cách thao tác ít nhất 8px, không có hover-only control và tôn trọng reduced motion. Kiểm tra 375, 768, 1024, 1100, 1440px; không tràn ngang và tiếng Việt đọc rõ.
- Slice 4 UI verification: ở 1100px, bốn filter reflow thành hai cột không chồng lấn; bảng có header ngữ nghĩa hiển thị từ desktop, còn mobile dùng order cards. Status/payment labels dùng tiếng Việt và mọi amount dùng formatter VND hiện có. Escape, nút Đóng và click backdrop bỏ status/date draft, trả focus về nút lọc; q đang debounce vẫn được giữ và cập nhật URL.

## Bằng chứng CLI và cách áp dụng

- Đã persist bằng query `ecommerce order operations tracking cancellation`. Pattern trả về là app shell với sidebar, filterable table và detail panel; phần cấu trúc được áp dụng, trong khi danh sách mobile chuyển route chi tiết theo yêu cầu đã xác nhận. Palette cam/xanh và Russo One/Chakra Petch do CLI gợi ý bị loại vì trái MASTER.
- Query `order cancellation confirmation reason status timeline` với `--domain ux` trả về: xác nhận thành công rõ ràng (Medium), giữ cơ chế trợ giúp nhất quán (Medium), xác nhận trước thao tác không thể đảo ngược (High). Áp dụng thông báo thành công và xác nhận duyệt hủy; quy tắc vị trí trợ giúp kế thừa shell chung.
- Query `React order management filter detail pagination state` với `--stack react` trả về: tránh effect cho dữ liệu dẫn xuất (High), debounce nhập tìm kiếm (Medium), quản lý focus trong dialog (High). Khi triển khai, debounce search, tránh state dẫn xuất dư thừa và quản lý focus của dialog.
- Follow-up query `responsive admin filter bar and desktop order table` được chạy với `--design-system --persist --page admin-orders`; Master đã tồn tại nên CLI không ghi đè. Query UX riêng `responsive admin order filter bar and 1100px table` trả về table handling (Medium), consistency của help (Medium) và reflow của chip collection (High); kết quả table/mobile được áp dụng theo quyết định card trên mobile đã chốt, các mục không có mặt trên trang không áp dụng. Query React riêng `React semantic admin order table responsive filter grid` trả về semantic HTML (High), debounce search (Medium) và tránh effect không cần thiết (High); bảng dùng table markup và q giữ debounce.
- Search là bằng chứng gợi ý về UX/React; nó không thay đổi palette, font, quyền hoặc hành vi API đã chốt.

## Nguồn hành vi

- Hành vi giao hàng, resolve yêu cầu hủy, restock và COD kế thừa [Slice 4 — Admin lõi, mục 3.1–4.4](../../../docs/specs/slice-4-admin-core.md).
- Dùng đúng route/body/status đã ghi trong [Admin Backoffice API](../../../docs/api/05-admin-backoffice.md): status PATCH hiện có cho vận hành/duyệt/từ chối và payment-status PATCH hiện có cho COD. Không thêm endpoint hoặc response field trong page override.
- API order detail đã công bố `cancel_reason` và `status_history`; hiển thị lý do khách từ dữ liệu đã lưu, không yêu cầu nhân viên gửi lại. Customer request chỉ từ `pending` theo [Slice 3 API](../../../docs/api/03-checkout-coupons-and-orders.md).

## Navigation và UI handoff cho lượt triển khai

- Trong admin shell, wordmark sans Threadline và badge chữ “ADMIN” đứng cùng khu nhận diện; sidebar active state dùng token hiện hữu và `aria-current="page"`. Link “Xem cửa hàng” ở desktop/mobile dẫn về `/`.
- Kế thừa canvas stone nhẹ/card trắng, hairline, góc vuông, surface phẳng, Lora cho heading và system sans cho dữ liệu. Không dùng palette/font CLI aggregate, không thêm màu/token admin. Order status và payment status là hai badge có nhãn chữ riêng; khác nhau về nghĩa ngay cả khi không nhìn màu.
- Desktop table có header ngữ nghĩa, search theo field đang được API hỗ trợ, shadcn Select order/payment status, date filters, action/link có nhãn và pagination. Giữ query contract hiện hữu (`q`, `order_status`, `payment_status`, `from`, `to`, `page`) cùng debounce/reset semantics; không thêm API request/field. Mobile dùng order cards; filter modal giữ draft/Apply/Reset/Escape/focus behavior đã mô tả ở trên, không horizontal overflow.
- Chi tiết đơn trình bày snapshot và status history trước nhóm hành động. Mutation pending khóa submit lặp; success hiển thị status, refetch dữ liệu và giữ focus hợp lý; lỗi `401`/`403`/`404`/`409`/`422` và network vẫn phân biệt. Các confirm và transition COD/cancel không đổi.
- Acceptance additions: chụp `/admin/orders` ở 1440/1100/375; tại 1100 toolbar/table không chồng, tại 375 filter/card usable; không overflow. Kiểm tra table/select/modal keyboard, labels, focus, 2 status badge, page/query/back preservation và pending/error/success.

### CLI evidence cho handoff

- Persist query `admin order processing list status` qua `--design-system --persist --page admin-orders`; aggregate gợi ý App Shell, palette/font khác MASTER bị loại.
- UX query `admin orders table status filters` trả table responsive handling (Medium), form submit feedback (High), và contextual live badge updates (High). Áp dụng cards trên mobile, submit feedback, status bằng nhãn và thông báo có ngữ cảnh.
- Icons query `accessible icon button label` (retry sau query đầu `order status badge icons`) gợi ý contextual semantics, accessible names và decorative icon hidden. Dùng Lucide hiện có, giữ visible text cho trạng thái.
- React query `React order filters query state` gợi ý state cục bộ, async transition và typed handlers; triển khai theo component hiện có, không tạo state abstraction không cần.
