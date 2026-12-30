# Sản phẩm và danh mục — Page Override

**Inherits:** [MASTER.md](../MASTER.md) | **Scope:** Backoffice quản lý sản phẩm, danh mục, biến thể và hình ảnh.

## Quyết định đã xác nhận

- Staff và Admin dùng cùng các thao tác của hai trang này. Backend vẫn xác thực phiên và quyền cho từng request; giao diện không thay thế RBAC.
- Sản phẩm dùng danh mục, màu và kích cỡ hiện có; lát cắt không tạo/sửa/xóa màu hoặc size. Biến thể chọn color/size lookup và lưu SKU, giá, tồn kho, trạng thái hoạt động.
- Ảnh chọn file có thể gắn với một màu hiện có hoặc để màu trống thành ảnh dùng chung. Mỗi sản phẩm có tối đa một ảnh chính trên toàn gallery; xóa ảnh chính sẽ chọn ảnh còn lại có `sort_order` nhỏ nhất, tie-break `id` nhỏ nhất.
- Mỗi lần tải chọn một file có MIME thật `image/jpeg`, `image/png` hoặc `image/webp`, tối đa 5 MiB (5 × 1024 × 1024 bytes) cho từng ảnh. Không đặt giới hạn tổng số ảnh. Chuẩn đầy đủ ở [Slice 4, mục 4.3](../../../docs/specs/slice-4-admin-core.md) và quy ước upload ở [API conventions](../../../docs/api/00-api-conventions.md).
- Sản phẩm và danh mục được vô hiệu hóa logic; không xóa lịch sử đơn hàng.

## Kế thừa thiết kế chung

- Giữ màu trắng, stone và ink, typography Lora cho tiêu đề và system sans cho nội dung, góc vuông, bề mặt phẳng, focus ring và chuyển động theo MASTER. Không thêm màu trạng thái hoặc token riêng cho admin.
- Dùng app shell gọn cho tác vụ nội bộ: sidebar điều hướng cố định trên desktop, vùng nội dung rộng cho bảng và form. Ở màn hình hẹp, dùng nút disclosure có tên “Mở menu quản trị”/“Đóng menu quản trị”, `aria-expanded` và `aria-controls`; nội dung là landmark điều hướng có tên, không gán ARIA `menu` cho navigation thông thường. Escape đóng menu, chọn liên kết điều hướng và đóng menu, focus quay về trigger khi đóng.
- Trang dùng tiêu đề và mô tả ngắn, thanh công cụ, bộ lọc và bảng dữ liệu. Không dùng hero quảng bá, KPI trang trí hay card nổi.
- Giữ page gutter và nhịp spacing theo MASTER. Cho phép bảng chiếm bề rộng làm việc; trên điện thoại chuyển sang danh sách dòng gọn thay vì cuộn ngang toàn trang.

## Cấu trúc và luồng

### Danh sách sản phẩm

- Thanh đầu trang gồm breadcrumb “Quản trị”, tiêu đề “Sản phẩm” và nút “Thêm sản phẩm”. Liên kết “Danh mục” dẫn đến phần quản lý danh mục trong cùng vùng quản trị.
- Bộ lọc gồm tìm theo tên/slug, danh mục và trạng thái `draft`, `active`, `inactive`. Áp dụng lọc sẽ đưa trang về trang đầu và đồng bộ query để tải lại hoặc quay lại vẫn giữ ngữ cảnh.
- Bảng desktop hiển thị tên, slug, danh mục, trạng thái và thao tác. Chỉ hiển thị dữ liệu endpoint cung cấp; không gọi từng sản phẩm để bổ sung ảnh hay số biến thể. Mỗi hàng có liên kết rõ ràng để mở chỉnh sửa.
- Mobile hiển thị các trường chính theo cụm dọc, giữ trạng thái bằng chữ và để thao tác trong nút có nhãn. Bộ lọc mở bằng nút có tên vào dialog modal có heading, `aria-modal` và focus được quản lý; Escape/nút đóng bỏ thay đổi nháp và trả focus về trigger. “Đặt lại” xóa filter nháp; “Áp dụng” cập nhật URL/query, đưa page về 1 rồi đóng dialog. Nút filter nêu số filter đang áp dụng.
- Hiển thị tổng số và phân trang từ `meta`; khi đổi bộ lọc, kết quả rỗng có nút xóa bộ lọc. Loading giữ kích thước bảng/list để tránh nhảy bố cục.

### Tạo và sửa sản phẩm

- Form chia thành các nhóm “Thông tin sản phẩm”, “Biến thể” và “Hình ảnh”. Với sản phẩm mới, lưu thông tin sản phẩm trước để có ID; sau đó mới tải ảnh và cập nhật ảnh chính/thứ tự.
- Thông tin gồm tên, slug, danh mục hiện có, mô tả và trạng thái. Các trạng thái hiển thị bằng nhãn chữ.
- Mỗi dòng biến thể chọn màu và kích cỡ từ lookup hiện có, rồi nhập SKU, giá, tồn và trạng thái hoạt động. Nút thêm biến thể luôn có nhãn; thiếu lookup, SKU/tổ hợp trùng, giá/tồn không hợp lệ và lỗi `422` được gắn với dòng/trường tương ứng. Không cho nhập màu/kích cỡ tùy ý trong form sản phẩm.
- Trình tải ảnh có selector màu tùy chọn: “Ảnh dùng chung” là lựa chọn trống hợp lệ; khi chọn màu, chỉ dùng màu lookup có sẵn. Danh sách hiển thị preview ổn định, màu liên quan hoặc “Dùng chung”, trạng thái ảnh chính, thứ tự và nút thao tác có tên. Ảnh chính là duy nhất toàn sản phẩm, không phải một ảnh chính cho mỗi màu. Chọn ảnh chính bỏ cờ ảnh cũ; khi xóa ảnh chính, server promote ảnh có sort order thấp nhất rồi ID thấp nhất; gallery trống thì không còn ảnh chính.
- Mỗi request nhận một file. Client cho phép MIME/extension JPEG, PNG, WebP và kích thước không vượt 5 × 1024 × 1024 bytes; server xác minh nội dung thật bằng `finfo_file()` theo [API conventions](../../../docs/api/00-api-conventions.md). Preview chỉ là trạng thái cục bộ trước khi upload thành công. Giữ giá trị form khi lỗi mạng/validation có thể sửa.
- Nút lưu cho biết trạng thái đang gửi và chặn submit lặp. Sau thành công, thông báo trạng thái và giữ người dùng trong ngữ cảnh sản phẩm vừa sửa. Lỗi trùng slug, SKU hoặc tổ hợp biến thể nằm cạnh trường tương ứng; lỗi `401`/`403` giải thích quyền truy cập.
- Vô hiệu hóa sản phẩm yêu cầu xác nhận và nêu rõ sản phẩm bị ẩn khỏi storefront, còn snapshot đơn hàng được giữ. Nếu API trả `409`, giữ form/dữ liệu và hiển thị nguyên nhân cạnh thao tác.

### Danh mục

- Danh sách danh mục hiển thị tên, slug, danh mục cha nếu có, thứ tự, trạng thái và thao tác sửa/vô hiệu hóa. Có lọc theo cha và trạng thái, cùng phân trang theo API.
- Form tạo/sửa gồm tên, slug, danh mục cha hiện có, thứ tự và trạng thái. Lỗi slug trùng hiển thị ngay cạnh slug.
- Vô hiệu hóa có xác nhận. Nếu danh mục đang được tham chiếu và API trả `409 RESOURCE_IN_USE`, giữ nguyên danh mục và thông báo vì sao thao tác chưa hoàn tất.

## Trạng thái và kiểm tra tương tác

- Kiểm tra tải đầu, tải lại, lỗi mạng có nút thử lại, danh sách rỗng, không có kết quả lọc, phân trang, lỗi quyền `401`/`403`, bản ghi `404`, xung đột `409` và validation `422`.
- Kiểm tra menu mobile bằng trigger, `aria-expanded`/`aria-controls`, Escape, chọn liên kết, focus return, landmark navigation và `aria-current`; không dùng role `menu`/`menuitem` cho điều hướng trang.
- Kiểm tra filter dialog mobile: tên/heading, focus vào dialog, modal focus containment, Escape và nút đóng bỏ draft, Reset, Apply cập nhật URL/page, focus return, count filter đang áp dụng, bàn phím và screen reader.
- Kiểm tra form validation: thiếu tên/slug/category, slug trùng, category không còn tồn tại, thiếu color/size cho variant, SKU/tổ hợp trùng, giá/tồn không hợp lệ, lỗi `409`/`422`, lỗi mạng và giữ dữ liệu.
- Kiểm tra ảnh dùng chung khi không chọn màu, liên kết màu hiện có, không bắt buộc selector; JPEG/PNG/WebP ở đúng giới hạn 5 × 1024 × 1024 bytes; từ chối quá giới hạn, MIME không hợp lệ/mismatch extension, lỗi `413`/`422`; preview, upload pending/error/success, global primary switch, sort order và promotion xác định sau khi xóa ảnh chính.
- Mọi điều khiển tương tác có nhãn, target tối thiểu 44×44px và cách nhau ít nhất 8px. Trạng thái không dựa riêng vào màu; tôn trọng `prefers-reduced-motion`.
- Review tại 375, 768, 1024, 1100 và 1440px; xác nhận không tràn ngang, tiếng Việt không vỡ dấu và form/bảng vẫn đọc được.

## Bằng chứng CLI và cách áp dụng

- Đã persist bằng query `apparel product catalog admin variants inventory`. Pattern trả về là app shell với sidebar, bảng có lọc và vùng chi tiết; phù hợp cấu trúc vận hành ở trên. CLI gợi ý slate/green và Inter; các màu/phông đó không được dùng vì trái MASTER.
- Query `admin product image upload validation preview` với `--domain ux` trả về: tối ưu kích thước/định dạng ảnh (High), scale ảnh responsive (Medium), giảm asset nặng (Medium). Áp dụng preview có khung kích thước ổn định và ảnh hiển thị vừa vùng; không thay đổi allowlist file đã xác nhận.
- Query `React admin product catalog form upload state` với `--stack react` trả về: state cục bộ cho form (Medium), khởi tạo state tốn kém theo hàm (Medium), trạng thái submit bằng `useActionState` (High). Khi triển khai, thể hiện pending/result của form và tránh state dẫn xuất không cần thiết.
- Search chỉ là nguồn gợi ý. Palette, font và quy tắc master hiện có tiếp tục là chuẩn.

## Đề xuất mới và câu hỏi còn mở

- Hợp đồng thao tác sản phẩm/danh mục/biến thể/ảnh nằm tại [Admin Backoffice API](../../../docs/api/05-admin-backoffice.md); các quyết định phạm vi catalog và quy tắc ảnh nằm trong [Slice 4, mục 3–4.3](../../../docs/specs/slice-4-admin-core.md). Triển khai UI phải theo các nguồn này, không thêm CRUD màu/size, field hay request chưa được mô tả.

## Navigation và UI handoff cho lượt triển khai

- Trong admin shell, wordmark sans Threadline và badge chữ “ADMIN” đứng cùng khu nhận diện; sidebar có active state theo token hiện có và `aria-current="page"`. “Xem cửa hàng” luôn về `/`, dùng link có nhãn ở desktop và mobile.
- Kế thừa canvas stone nhẹ/card trắng, hairline, góc vuông, flat surface, Lora heading và system sans UI từ MASTER. Không dùng palette/font CLI gợi ý, không thêm màu trạng thái/token admin. Status badge phải chứa nhãn tiếng Việt; màu là bổ trợ.
- Danh sách sản phẩm dùng table semantic với header, search, shadcn Select cho category/status nếu các query API hiện hỗ trợ, status badge và pagination. Search/query serialization chỉ theo hành vi hiện có; không tạo tham số hoặc request API mới. Mobile chuyển sang cụm row/card dọc, filter mở dialog có quản lý focus, không cuộn ngang trang.
- “+ Thêm sản phẩm” mở form theo lifecycle hiện tại; form chia thông tin, variants, images. Nếu API yêu cầu lưu record trước upload ảnh thì giữ trình tự đó. Tên sản phẩm liên quan được autocomplete chỉ từ dữ liệu/lookup hiện có; debounce khi tìm, hiển thị loading/empty/error, chọn kết quả bằng bàn phím và không gọi N+1 product requests. Nếu cảnh báo hiện tại liên quan autocomplete tên sản phẩm, sửa bằng việc nêu label/helper và giá trị lựa chọn rõ ràng, giữ validation/API contract, không đổi sang nhập liệu tự do.
- Form create/edit hiển thị label, field validation cạnh input, pending disable double-submit, thành công thông báo và giữ context, lỗi mạng/`401`/`403`/`404`/`409`/`422` giữ dữ liệu có thể sửa. Sheet/Dialog có heading, Escape, nút đóng, focus containment/return nếu modal.
- Acceptance additions: chụp route `/admin/products` ở 1440/1100/375; tại 375 không horizontal overflow, controls ≥44px, status readable bằng text, keyboard search/Select/dialog/row action hoạt động. Kiểm tra cụ thể autocomplete warning và ghi lại cảnh báo nếu không tái hiện được.

### CLI evidence cho handoff

- Persist query `admin apparel product catalog` qua `--design-system --persist --page admin-products`; aggregate trả App Shell nhưng đề xuất palette/font khác Master nên chỉ giữ layout shell.
- UX query `admin products table filters responsive` trả table handling/mobile alternatives (Medium), horizontal overflow (High), viewport meta (High). Áp dụng card/stack layout đã chốt để đáp ứng yêu cầu overflow 0.
- Icons query `accessible icon button label` (retry khi query đầu `admin data table action icon labels` trả 0) trả contextual icon semantics: decorative icon ẩn, icon-only action có accessible name. Dùng Lucide React theo package dependency, không đổi thư viện.
- React query `React admin product autocomplete state` gợi ý local input state, action transitions và typed change handlers. Giữ state gọn theo component và dùng typed handlers; không buộc chuyển sang React Actions nếu code/API chưa cần.
