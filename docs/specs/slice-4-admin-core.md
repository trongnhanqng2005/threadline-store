# Lát cắt 4 — Admin lõi

**Trạng thái:** Bản nháp đặc tả; phần điều hướng backoffice/storefront và refresh giao diện admin được triển khai trong branch `codex/admin-storefront-navigation`, chưa thay đổi trạng thái nghiệm thu tổng thể của Slice 4.
**Phạm vi:** Vận hành catalog và đơn hàng COD bởi Staff/Admin.
**Schema:** Dùng schema V1.1 hiện có; chưa thấy nhu cầu migration cho phạm vi này.

## 1. Mục tiêu

Staff và Admin có thể vận hành catalog và xử lý đơn COD từ backoffice. Mọi thao tác ghi phải được backend xác thực, kiểm tra transition dựa trên trạng thái hiện tại, và bảo toàn snapshot đơn hàng, lịch sử trạng thái cùng tồn kho.

## 2. Capability map đề xuất

| Mã capability | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `catalog-admin` | Danh mục, sản phẩm, biến thể và ảnh sản phẩm | Admin shell, auth, Catalog API |
| `order-operations` | Danh sách/chi tiết đơn, giao hàng, quyết định yêu cầu hủy và COD | Admin shell, auth, Order API |

Hai capability nghiệp vụ có thể kiểm thử riêng. Thứ tự đề xuất: Admin shell/auth trước; sau đó `catalog-admin` và `order-operations` có thể triển khai độc lập.

## 3. Trạng thái quyết định

### 3.1 Quyết định sản phẩm đã xác nhận

- Staff và Admin có cùng quyền vận hành trong lát cắt.
- COD chỉ chuyển `unpaid → paid` sau khi đơn đã `delivered`. Ghi nhận thu COD là thao tác riêng với chuyển trạng thái giao hàng.
- Yêu cầu hủy có thể được duyệt hoặc từ chối đúng một lần. Từ chối trả đơn về trạng thái trước yêu cầu; lý do phải được lưu trong lịch sử.
- Giữ danh sách màu và size hiện có; lát cắt không cung cấp CRUD màu/size.
- Có CRUD danh mục, sản phẩm, biến thể và vô hiệu hóa logic để giữ lịch sử.
- Ảnh hỗ trợ JPEG, PNG, WebP; tối đa 5 MiB mỗi file; form có xem trước, chọn ảnh chính và sắp xếp.
- Admin dùng sidebar desktop, menu mobile; danh sách dùng filter/search/pagination theo contract hiện có; trang chi tiết responsive.

### 3.2 Mặc định triển khai theo nguồn hiện hành

Đây là mặc định để giữ nhất quán với contract/tài liệu hiện có, không phải quyết định sản phẩm mới được xác nhận riêng:

- Khách chỉ gửi yêu cầu hủy từ `pending`, như Slice 3 API hiện quy định.
- Staff/Admin không hủy trực tiếp đơn đang `pending` hoặc `preparing`; `cancelled` chỉ là kết quả duyệt yêu cầu đang `cancel_requested`.
- Vô hiệu hóa category đang được tham chiếu trả `409 RESOURCE_IN_USE`, như Admin API đã ghi.
- Giữ nguyên filters/query và pagination đã công bố trong Admin API; không phát sinh filter/search API mới cho lát cắt.
- Giá/decimal trong các response Slice 4 dùng chuỗi theo ví dụ của Admin API và Slice 3.
- Không đặt thêm điều kiện publish sản phẩm ngoài validation/contract hiện hành.
- Không đặt giới hạn số ảnh; giới hạn 5 MiB áp dụng riêng cho từng ảnh.
- Mỗi sản phẩm có tối đa một ảnh chính trên toàn gallery, kể cả ảnh gắn theo màu. Khi xóa ảnh chính, chọn ảnh còn lại có `sort_order` nhỏ nhất, tie-break bằng `id` nhỏ nhất.
- Không hỗ trợ chuyển `paid → unpaid`; không tự đánh dấu paid khi cập nhật đơn thành delivered.
- Dùng `PATCH /api/v1/admin/orders/{order_id}/status` hiện có cho cả bước giao hàng và quyết định hủy. Không thêm endpoint quyết định hủy riêng trong lát cắt.

## 4. Phạm vi chức năng

### 4.1 Phân quyền và layout

- Route UI dùng prefix `/admin/*`, `AdminLayout` và route guard cho role `staff` hoặc `admin`.
- Login của Staff/Admin mặc định chuyển đến `/admin/orders`; `next` chỉ được giữ lại khi trỏ tới `/admin` hoặc một route `/admin/...`. Profile hiển thị nhãn vai trò tiếng Việt; account nav của Staff/Admin không liên kết đến địa chỉ và đơn mua customer.
- Tất cả API admin vẫn xác minh JWT Bearer và RBAC phía server. Client guard chỉ hỗ trợ điều hướng UI.
- Staff/Admin dùng chung quyền cho toàn bộ thao tác trong lát cắt.
- Desktop hiển thị sidebar điều hướng. Mobile có menu điều hướng có nhãn.
- Danh sách và chi tiết có trạng thái loading, empty, error và validation. Lỗi mutation giữ lại dữ liệu form để người dùng có thể sửa.
- Menu, filter, pagination, form và action dùng được bằng bàn phím, có nhãn và focus nhìn thấy.

### 4.2 Quản lý catalog

**Danh mục**

- Tạo, đọc danh sách/chi tiết, sửa tên/slug/parent/sort order/trạng thái active theo schema và API contract.
- `DELETE /api/v1/admin/categories/{category_id}` là vô hiệu hóa logic (`is_active=false`), không xóa vật lý.
- Nếu category còn được tham chiếu theo contract hiện có, trả `409 RESOURCE_IN_USE`.

**Sản phẩm**

- Tạo, đọc danh sách/chi tiết, sửa category/name/slug/description/status.
- Danh sách dùng các filter/query hiện có: `q`, `category_id`, `status`, `page`, `limit`.
- `DELETE /api/v1/admin/products/{product_id}` đặt `status=inactive`; không xóa order snapshots.
- Không bổ sung điều kiện publish mới trong lát cắt.

**Biến thể**

- Tạo, đọc danh sách biến thể của sản phẩm, sửa SKU/giá/tồn/active state.
- Chọn `color_id` và `size_id` từ dữ liệu hiện có; không tạo/sửa/xóa màu hoặc size.
- Duy trì uniqueness của SKU và tổ hợp `(product_id, color_id, size_id)`; conflict trả mã lỗi đã công bố.
- `DELETE /api/v1/admin/variants/{variant_id}` đặt `is_active=false`; không xóa order snapshots.
- Dùng các filter/pagination đã có trong API contract; không thêm query chưa công bố.

### 4.3 Ảnh sản phẩm

- Upload qua `multipart/form-data` field `file`; có thể gửi `color_id`, `is_primary`, `sort_order`.
- Chỉ chấp nhận MIME thật `image/jpeg`, `image/png`, `image/webp`, xác minh bằng `finfo_file()`. Tên/extension do client gửi không phải căn cứ tin cậy.
- Kích thước tối đa mỗi ảnh là 5 MiB (5 × 1024 × 1024 bytes). Nhiều ảnh được tải riêng; không đặt trần tổng số ảnh.
- UI xem trước file đã chọn trước khi gửi; preview không tạo record cho tới khi upload thành công.
- Chọn ảnh chính phải bỏ trạng thái chính của ảnh trước đó trong cùng sản phẩm.
- Khi sắp xếp, lưu `sort_order` và phản ánh đúng sau khi tải lại.
- Khi xóa ảnh chính, promote ảnh còn lại theo mặc định ở mục 3.2. Nếu không còn ảnh thì sản phẩm không có ảnh chính.
- File được lưu theo policy upload hiện có với tên an toàn; Nginx chỉ phục vụ tĩnh dưới `/uploads/`, chặn thực thi PHP.

### 4.4 Quản lý đơn và COD

**Danh sách/chi tiết**

- Danh sách đơn hỗ trợ `q` (order code/email/phone), `order_status`, `payment_status`, `from`, `to`, `page`, `limit`.
- Chi tiết hiển thị mã đơn, thông tin người nhận/địa chỉ snapshot, các order items snapshot, số tiền, phương thức/thanh toán và lịch sử trạng thái.
- Hiển thị lý do hủy của khách từ thông tin đã lưu; không yêu cầu người vận hành nhập lại lý do đó.

**Chuyển trạng thái giao hàng**

- Transition được phép: `pending → preparing → shipping → delivered`.
- `delivered_at` được gán khi chuyển sang `delivered`.
- Không cho Staff/Admin chuyển trực tiếp `pending` hoặc `preparing` sang `cancelled`.
- Không có transition từ `shipping` hoặc `delivered` sang `cancelled`.

**Duyệt hoặc từ chối yêu cầu hủy**

- Chỉ resolve khi trạng thái hiện tại là `cancel_requested`.
- Khách tạo yêu cầu từ `pending` qua API Slice 3. API ghi `orders.cancel_reason` và history event `pending → cancel_requested` kèm lý do.
- Duyệt bằng status PATCH với `order_status=cancelled`. Lý do khách lấy từ dữ liệu/historical event đã persisted; không thay thế bằng dữ liệu gửi lại từ UI.
- Từ chối bằng status PATCH với `order_status=pending` và `note` bắt buộc, không rỗng, tối đa 255 ký tự. Server xác nhận target khớp trạng thái nguồn lưu trong history event `cancel_requested`.
- Khi duyệt, server khóa order và các variant cần hoàn tồn, chuyển trạng thái, đặt `cancelled_at`, ghi actor/thời điểm/history trong transaction và hoàn đúng quantity đã trừ đúng một lần.
- Khi từ chối, server chuyển về trạng thái trước yêu cầu từ persisted history, ghi note từ chối, không đổi tồn.
- Mọi request resolve lặp hoặc request cạnh tranh sau lần resolve đầu trả conflict/trạng thái không hợp lệ; không thêm history decision thứ hai và không hoàn tồn lần hai.
- History event `cancel_requested` giữ lý do khách; history event khi từ chối giữ note bắt buộc của Staff/Admin. Với duyệt, có thể truyền `note` tùy chọn nếu cần ghi thêm ghi chú vận hành.

**Ghi nhận COD**

- Endpoint riêng hiện có: `PATCH /api/v1/admin/orders/{order_id}/payment-status`.
- Chỉ chấp nhận `unpaid → paid` khi order đã `delivered`. Trước đó trả `409 INVALID_STATE_TRANSITION`.
- `paid → unpaid` luôn bị từ chối. Thay đổi payment không đổi order status; đổi order status không tự đổi payment.
- DBML hiện không có payment history table; Slice 4 chỉ đổi `orders.payment_status` theo contract hiện tại, không tuyên bố có audit log thanh toán riêng.

### 4.5 Điều hướng và giao diện admin

- Sidebar desktop/mobile có nhận diện Threadline và nhãn ADMIN, link “Xem cửa hàng” về `/`, trạng thái route hiện tại bằng `aria-current="page"` và đóng menu mobile bằng Escape.
- Storefront header và account navigation chỉ hiện “Trang quản trị” sau khi auth state resolve thành `staff` hoặc `admin`; link mở `/admin/orders`. Không thêm role lookup/API request.
- Trang categories, products và orders dùng canvas stone nhẹ, bề mặt trắng và danh sách/table responsive, đồng thời giữ API, query/filter và phân trang hiện hành. Category GET chỉ công bố `parent_id`, `is_active`, `page`, `limit`, không có `q`; tìm kiếm category theo tên/slug vì vậy lọc client-side trên page đã tải, chỉ đưa parent của kết quả vào làm ngữ cảnh phân cấp và không tìm xuyên các trang. Trạng thái hiển thị bằng badge có nhãn văn bản ở desktop và mobile.
- Tạo/sửa danh mục dùng shadcn Dialog; filter và lookup dùng shadcn Select. Giữ keyboard/focus, Escape/nút đóng, form draft, pending/error/success và parent selection; lỗi giữ nguyên draft.
- E2E kiểm tra navigation, dialog/select, và badge ở các kích thước phù hợp; phải xác nhận target DB/API guard trước khi chạy theo mục 6. Chưa có bằng chứng runtime hoặc độc lập review/verifier trong đặc tả này.

## 5. API/data contract

- Base path `/api/v1`, JSON envelope và error envelope theo `docs/api/00-api-conventions.md`.
- Private routes dùng `Authorization: Bearer <access_token>`. Backend kiểm tra current user/role; không tin role trong request.
- ID `bigint` trong path/JSON là chuỗi số. Giá và decimal trong Slice 4 trả chuỗi theo ví dụ Admin API/Slice 3.
- Pagination metadata dùng `meta.page`, `limit`, `total`, `total_pages`.
- Validation input trả `422`; unauthenticated/forbidden trả `401/403`; tài nguyên thiếu trả `404`; duplicate/state conflict trả `409`; file quá cỡ trả `413`.
- Dùng endpoint và response fields hiện đã ghi trong `docs/api/05-admin-backoffice.md`, với các ràng buộc status/hủy/COD ở mục 4.4.
- Không có migration dự kiến: DBML đã có `categories`, `products`, `product_variants`, `product_images`, `orders.cancel_reason` và `order_status_histories.note/from_status/to_status`. Nếu implementation phát hiện cần thay đổi bảng, dừng và cập nhật spec/schema/migration theo quy trình; không sửa schema DBML để né constraint.

## 6. Work Order ban đầu

### Mục tiêu executor

Triển khai hai capability trên Admin shell hiện có, giữ contract trong đặc tả này, thêm kiểm thử đủ ba tầng và cập nhật docs có liên quan. Không mở rộng sang quản trị dashboard, khách hàng, coupon, returns, review, staff/roles hoặc settings.

### Phạm vi tệp dự kiến

- Backend: Catalog module cho category/product/variant/image; Order module cho list/detail/status/cancellation/payment. Controller chỉ parse request và gọi Service; nghiệp vụ, transaction và side effect tồn thuộc Service; SQL dùng Repository/PDO.
- Frontend: feature admin và `AdminLayout`/routes tương ứng; dùng API client, token/auth và query cache hiện có.
- Tests: Unit cho logic transition/decision; Integration HTTP + MySQL thật; E2E Chromium cho catalog và xử lý đơn.
- Docs: cập nhật `docs/api/05-admin-backoffice.md`, `docs/product/03-business-rules-and-flows.md`, trang design override Admin cần thiết và `docs/README.md` sau khi spec được duyệt/triển khai.

Đường dẫn chính xác phải được đối chiếu với source tree trước khi sửa; kiến trúc tài liệu không phải bằng chứng file implementation đã tồn tại.

### Ràng buộc cứng

- Backend PHP thuần OOP, SOLID, Composer PSR-4, PDO prepared statements, transaction cho transition và restock; không Laravel/ORM.
- `database/schema.dbml` là nguồn chuẩn schema. Mọi schema change phải có migration đánh số; không có migration mặc định cho lát cắt này.
- Upload kiểm MIME thật bằng `finfo_file()`; không nhận SVG/PHP; dữ liệu dưới `/uploads/` không được thực thi.
- Không thêm secrets, không ghi test vào database dev, không tắt/skip/nới test.
- Không trả dữ liệu nhạy cảm hoặc exception/SQL nội bộ qua API.

### Trình tự thực hiện và kiểm chứng ban đầu

1. Đọc lại constraints, docs liên quan, hiện trạng route/module/component và design system; xác nhận chính xác đường dẫn source.
2. Backend Unit: transition allowlist, restore state từ history, note bắt buộc khi reject, điều kiện COD, eligibility/idempotence của restock.
3. Backend Integration qua HTTP + MySQL thật: RBAC; CRUD/vô hiệu hóa; upload MIME/size; transition/order history; duyệt hủy cạnh tranh chỉ hoàn tồn một lần; COD trước delivered bị từ chối và sau delivered được cập nhật.
4. Frontend build và E2E Chromium: catalog CRUD/ảnh; order list/detail; status update; approve/reject cancellation; COD; xử lý lỗi và permission.
5. Kiểm tra tương tác/responsive ở 375, 768, 1024, 1100 và 1440px; không tràn ngang. Kiểm tra keyboard/focus, loading/error/empty state và Console.
6. Chạy API dev smoke chỉ đọc (health/catalog); không tạo dữ liệu trên `threadline_store`.
7. Review kỹ thuật và security ở hai lượt độc lập; ghi rõ mọi kiểm tra không chạy được.

### Lệnh kiểm tra dự kiến

```powershell
composer --working-dir=backend test:unit
composer --working-dir=backend test:integration
npm --prefix frontend run build
npm --prefix frontend run test:e2e
```

Dùng `php -l` cho từng file PHP đã sửa. Chỉ kết quả thực chạy mới được báo pass.

### Database guard bắt buộc

- `threadline_store` là dev/demo persistent; không chạy test ghi, cleanup, reset, truncate hoặc migration thử nghiệm vào DB này.
- Trước Integration/E2E xác minh API server và runner cùng dùng `127.0.0.1:3306/threadline_store_test`; không xác định chắc target thì dừng test.
- Dùng guarded router theo `docs/operations/README.md`; xác minh readiness chính xác trước test. Integration cạnh tranh cần hai guarded API process `18082` và `18083`, cùng database test, và xác nhận readiness trên cả hai.
- E2E proxy tới guarded API `18082`, không tới API dev `18080`.
- Unit không cần DB/API.
- Mọi test fixture/reset chỉ chạy trong `threadline_store_test`.

## 7. Out of scope

- Dashboard và báo cáo.
- Customer management, staff/role management và settings.
- Coupon, return/refund, review moderation.
- CRUD màu/size.
- Thanh toán online, tích hợp vận chuyển và tự động sync trạng thái với bên giao hàng.
- Hủy trực tiếp bởi Staff/Admin ngoài quyết định trên yêu cầu hủy của khách.
- Payment audit history riêng; schema hiện không có bảng tương ứng.

## 8. Tài liệu nguồn và việc cần đối chiếu

### Nguồn đã đọc

- `AGENTS.md`, `CONSTRAINTS.md`, `docs/README.md`.
- Product: `docs/product/01-vision-and-scope.md`, `02-functional-requirements.md`, `03-business-rules-and-flows.md`.
- API: `docs/api/00-api-conventions.md`, `02-catalog-and-cart.md`, `03-checkout-coupons-and-orders.md`, `05-admin-backoffice.md`.
- Architecture: `docs/architecture/01-system-topology.md`, `02-backend-architecture.md`, `03-frontend-architecture.md`.
- Slice 3: `docs/specs/slice-3-cart-checkout.md`.
- Data: `database/schema.dbml`, `docs/database/02-data-dictionary.md`.
- Design: `docs/design/design-system.md`, `design-system/threadline-store/MASTER.md`, `pages/admin-products.md`, `pages/admin-orders.md`.
- Test/database operations: `docs/operations/README.md`.

### Contract reconciliation cần làm trong implementation

1. Implementation phải khớp contract Admin API đã được ghi rõ: no direct cancellation; approve chỉ từ `cancel_requested`; reject chỉ về trạng thái nguồn trong persisted history và bắt buộc `note`; COD chỉ `unpaid → paid` khi `delivered`.
2. Cập nhật Business Rules để khớp policy lát cắt (pending-only customer cancellation, không direct staff cancellation, COD rule).
3. Cập nhật Product FR-ADM-03/04/05/06 acceptance theo scope đã triển khai.
4. Reconcile decimal type trong API conventions với Admin/Slice 3 contract, dùng decimal string cho Slice 4.
5. Với UI, tuân thủ luồng bắt buộc trong `AGENTS.md`: dùng `ui-ux-pro-max` trước quyết định giao diện; trước JSX/CSS đọc design system, Master, page overrides, package và components; chạy CLI persist theo quy tắc, chạy UX và stack query riêng; ghi checklist interaction/state vào page override; triển khai theo `ui-styling`; có Design Reviewer độc lập và kiểm tra desktop/mobile. Không dùng tài liệu override hiện tại làm bằng chứng rằng sidebar/mobile interaction đã được thiết kế/review.
