# Đặc tả: Lát cắt 1 — Demo Data, Design System và Catalog V1

**Trạng thái:** Đã duyệt, làm nguồn chuẩn cho lát cắt 1.

**Nguồn:** `docs/product/01-vision-and-scope.md`, `docs/product/02-functional-requirements.md`, `docs/product/03-business-rules-and-flows.md`, `docs/api/02-catalog-and-cart.md`, `database/schema.dbml`, `CONSTRAINTS.md`.

## Phạm vi năng lực

Lát cắt gồm các năng lực kiểm thử riêng được. Dữ liệu và API là đầu vào của storefront; Design System có thể làm song song với backend.

| Năng lực | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `demo-catalog-data` | Seed idempotent cho dữ liệu catalog, role/tài khoản demo và settings công khai | Schema V1.1 |
| `public-catalog-api` | Đọc category, lookup, product list/detail và public store settings theo contract | Schema V1.1, dữ liệu demo |
| `design-system` | Token, component/state guidance và brand direction cho storefront | — |
| `storefront-catalog` | Trang home, product list, product detail kết nối API thật | `public-catalog-api`, `design-system` |

Các năng lực này không mở rộng thành Auth, giỏ hàng hay checkout.

## Giả định

1. Phạm vi là storefront web responsive cho Guest; API đọc catalog/settings không cần JWT.
2. Dữ liệu demo chỉ được nạp vào local/test. Không dùng tài khoản demo làm credential production.
3. Lát cắt có thể gọi API giỏ hàng ở bước sau; hiện tại nút thêm giỏ chỉ báo chưa khả dụng và không ghi dữ liệu.
4. Schema V1.1 giữ nguyên. Seed chỉ dùng bảng/cột đã có trong `database/schema.dbml`.
5. Ảnh sản phẩm dùng asset cục bộ ổn định, được lưu dưới `frontend/public/images/` và tham chiếu bằng URL cùng origin.

## Mục tiêu

Khách có thể khám phá sản phẩm quần áo từ trang chủ, lọc catalog và xem chi tiết theo màu/size. Giá, SKU, ảnh và tồn kho được lấy từ API; biến thể hết hàng hiển thị đúng trạng thái và không thể chọn mua. Mục tiêu là hoàn tất trải nghiệm duyệt catalog trên dữ liệu MySQL thật, không dùng mock catalog ở frontend.

## Ranh giới và yêu cầu

### Dữ liệu demo

- Tạo đủ `roles` với `code` `customer`, `staff`, `admin`; tạo một tài khoản demo admin và một customer. Seed idempotent khi chạy lại sau migration 001.
- Hai tài khoản dùng email `admin@threadline.local` và `customer@threadline.local`, cùng mật khẩu demo local/test `ThreadlineDemo!2026`. `password_hash` là hash PHP tạo bằng `password_hash()`; ghi rõ credential trong tài liệu chạy local/test, không lưu password dạng rõ trong DB và không dùng credential này ở production.
- Seed `store_settings` với đủ sáu key public: `store_name`, `store_phone`, `store_email`, `store_address`, `shipping_flat_fee`, `return_policy`. API chỉ trả đúng allowlist này; không expose `updated_by_user_id` hay settings nội bộ.
- Tạo danh mục cha-con cho quần áo; màu có mã hex hợp lệ; size có thứ tự hiển thị phù hợp. Tạo **10 sản phẩm** quần áo hiện đại thuộc các nhóm áo, quần và váy.
- Danh sách demo: Áo thun Relax, Sơ mi Oxford, Polo dệt kim, Hoodie Zip, Bomber nhẹ, Jeans Straight, Chinos, Short Twill, Váy Midi và Cardigan Crop. Danh mục cha-con nhóm theo loại hàng tương ứng.
- Mỗi sản phẩm có variant theo màu/size, SKU duy nhất, giá và trạng thái hoạt động hợp lệ. Tập dữ liệu phải có variant còn hàng và ít nhất một variant hoạt động với `stock_quantity = 0`; các tổ hợp `(product_id, color_id, size_id)` không trùng.
- Mỗi sản phẩm có asset WebP cục bộ; mỗi màu có variant phải có ít nhất một ảnh riêng với `color_id` tương ứng. Ảnh chung dùng `color_id = null` là tùy chọn, không thay ảnh theo màu. Các URL phải tải được khi demo offline/CI. Seed 002 chỉ nâng cấp URL SVG gốc đã biết sang WebP và giữ nguyên URL ảnh tùy chỉnh.

### API công khai

Giữ response envelope và field naming theo `docs/api/00-api-conventions.md`; ID `bigint` trả dạng string, tiền là decimal string hai chữ số. Catalog chỉ trả product `active`, category `is_active`, và variant `is_active`; variant tồn bằng 0 vẫn được trả ở detail để UI biểu diễn hết hàng.

| Endpoint | Hành vi cần có |
|---|---|
| `GET /api/v1/categories` | Trả category public đang active; hỗ trợ `tree=true` và `parent_id` như contract. |
| `GET /api/v1/colors` | Trả màu đang dùng trong sản phẩm active. |
| `GET /api/v1/sizes` | Trả lookup size theo thứ tự `sort_order`/`name` được contract cho phép. |
| `GET /api/v1/products` | Tìm `q`; lọc `category_id`, `color_id`, `size_id`, `min_price`, `max_price`; category cha bao gồm sản phẩm trong mọi category con. Color/size cùng truy vấn phải khớp trên cùng một variant. Sắp xếp `name`, `created_at`, `price`; `price` dùng `price_min`, tie-break bằng `id ASC`. Phân trang `page`, `limit` (mặc định 1/20, giới hạn 1–100). Trả `primary_image_url`, `price_min`, `price_max` và `meta` pagination. |
| `GET /api/v1/products/{product_id}` | Giữ contract hiện hành cho detail theo ID; trả product, ảnh theo màu/chung và tất cả variant active gồm SKU, màu, size, price, stock. Product không tồn tại hoặc không public trả 404 envelope chuẩn. |
| `GET /api/v1/products/slug/{slug}` | Tra cứu detail theo slug cho deep link storefront; cùng response detail với endpoint ID. Slug không tồn tại hoặc không public trả 404 envelope chuẩn. |
| `GET /api/v1/storefront/settings` | Trả đúng sáu key `store_name`, `store_phone`, `store_email`, `store_address`, `shipping_flat_fee`, `return_policy` từ DB, không yêu cầu auth. |

Request sai `page`, `limit`, filter hoặc sort trả `422 VALIDATION_ERROR`; API không lộ SQL, stack trace hay secrets. Tất cả SQL ứng dụng dùng PDO prepared statements, và truy vấn list/detail tránh N+1 không cần thiết.

### Màn hình storefront

- **Trang chủ (`/`)**: hero có ảnh/asset cục bộ; category nổi bật; nhóm sản phẩm mới nhất lấy qua API theo `created_at DESC`; dải thông tin COD, đổi trả và phí ship lấy từ settings phù hợp; footer lấy thông tin cửa hàng từ API. Không hardcode catalog hoặc phí ship.
- **Danh sách sản phẩm (`/products`)**: tìm kiếm, lọc category/color/size/giá, sắp xếp và phân trang theo query API. Có trạng thái loading, empty, error và reset filter; URL phản ánh được trạng thái truy vấn để refresh/back hoạt động.
- **Chi tiết sản phẩm (`/products/{slug}`)**: tải detail qua lookup slug; slug không tồn tại hiển thị trạng thái 404. Đổi màu cập nhật gallery theo `product_images.color_id`; mỗi màu có asset riêng. Chọn size/variant cập nhật SKU, giá và tồn. Variant stock 0 hoặc không active không thể chọn mua; nút thêm giỏ thể hiện rõ là chưa có trong lát cắt này và không giả lập thành công.
- Cả ba màn hình dùng Design System được ghi tại `docs/design/design-system.md`, token trong `frontend/src/styles/`, và responsive cho mobile/desktop. Bảo đảm điều khiển bàn phím, focus dễ thấy, thông báo trạng thái có ngữ nghĩa và tương phản văn bản tối thiểu WCAG AA. Trạng thái disabled/out-of-stock không chỉ dựa vào màu.
- Quyết định UI/UX và styling tuân thủ bộ skill UI được dự án cho phép; dùng `ui-ux-pro-max`, `design-system`, `brand`, `ui-styling`, `banner-design` cho phạm vi tương ứng. UI hoàn chỉnh cần Design Reviewer độc lập PASS.

### Tech stack và quy ước code

- Backend: PHP 8.3+, Composer PSR-4, MySQL 8/PDO; HTTP entrypoint duy nhất `backend/public/index.php`; Catalog theo `Controller → Service → Repository`, OOP/SOLID, SQL bind parameter.
- Frontend: React 19, TypeScript, Vite, Tailwind CSS và shadcn/ui; server state qua TanStack Query; API client/envelope dùng chung. Không thêm dependency cho đến khi có lý do và được duyệt.
- Database: MySQL 8, schema chuẩn là `database/schema.dbml`; không sửa schema ở lát cắt này. Mọi thay đổi schema nếu phát sinh phải có migration tuần tự và cập nhật DBML/docs trước khi code.
- Giữ style hiện hành: component/export dùng PascalCase, biến/hàm camelCase; API payload giữ `snake_case`; component feature đặt dưới `frontend/src/features/catalog/`, primitive/layout dùng thư mục dùng chung khi tái sử dụng.

Ví dụ convention cho lựa chọn variant:

```ts
type ProductVariant = {
  id: string;
  is_active: boolean;
  stock_quantity: number;
};

function isPurchasable(variant: ProductVariant): boolean {
  return variant.is_active && variant.stock_quantity > 0;
}
```

## Cấu trúc dự kiến

```text
database/migrations/002_seed_demo_data.sql  # seed local/test idempotent
backend/src/Modules/Catalog/                 # public catalog/settings API
backend/tests/Integration/                   # HTTP + MySQL integration coverage
frontend/src/features/catalog/               # API adapters, hooks, pages/components
frontend/src/styles/                         # approved design tokens
frontend/public/images/                      # stable local demo product/hero assets
docs/design/design-system.md                 # tokens, component/state guidance
docs/specs/slice-1-catalog.md                # this specification
```

Không yêu cầu đặt tên file backend/frontend chi tiết hơn trước khi plan được duyệt; phải khớp chữ hoa/thường trên Windows và Linux.

## Kiểm thử và lệnh xác minh

Kiểm thử được viết và chạy trong các bước triển khai theo tiêu chí dưới đây.

- Backend integration qua HTTP và MySQL thật: `composer --working-dir=backend test:integration`. Bổ sung coverage health regression, category/lookups, search/filter/sort/page, detail/ảnh/variant, zero stock, settings public, và 404 product không tồn tại/không public.
- Seed: chạy `001_init_schema.sql`, rồi seed `002_seed_demo_data.sql` hai lần trên DB kiểm thử; số lượng/identity không nhân đôi, role/account hash kiểm tra được bằng PHP `password_verify()`.
- Frontend build: `npm --prefix frontend run build`.
- E2E browser thật: `npm --prefix frontend run test:e2e`, với MySQL/backend thật; đi từ Home → list → search/filter → detail → đổi màu/size → xác nhận ảnh, SKU, giá, tồn và disabled state. Kiểm tra local images; không có Console/PageError hoặc HTTP 4xx/5xx ngoài case test chủ động.
- Kiểm tra trực quan responsive desktop/mobile trên app đang chạy; xác nhận không tràn ngang, tương phản và focus state đúng Design System đã duyệt.
- GitHub Actions CI được yêu cầu cho `push`/`pull_request` vào `main`: MySQL 8.4, lint PHP, chạy migration 001 + seed 002, integration test, npm build và Playwright E2E; giữ report/log làm artifact khi fail.

## Ranh giới triển khai

- **Luôn làm:** bám FR-CUS-02/03/10 và BR-01; dữ liệu/catalog lấy API; chỉ hiển thị dữ liệu public; giữ envelope, validation, PDO/prepared statements, schema chuẩn và asset cục bộ.
- **Quản lý thay đổi:** schema, dependency hoặc endpoint/behavior ngoài phạm vi đã duyệt phải được phản ánh vào spec/API docs trước implementation.
- **Không làm trong lát cắt này:** luồng đăng ký/đăng nhập; giỏ hàng guest/server; checkout COD; coupon; tài khoản/đơn hàng/đổi trả/review; Admin/backoffice; thanh toán online; upload ảnh admin; data/mock fallback hardcode trong frontend.

## Tiêu chí nghiệm thu

1. Seed demo chạy sau migration 001, chạy lại không tạo bản ghi trùng; có role ba loại, tài khoản admin/customer, settings public, category cha-con, màu, size và 8–12 sản phẩm. Có variant bán được lẫn variant stock 0, SKU và tổ hợp màu/size không trùng.
2. Mọi ảnh WebP seed trỏ tới asset cục bộ hợp lệ; ảnh detail đổi theo màu hoặc dùng ảnh chung; CI không cần nguồn ảnh từ xa.
3. API trả đúng envelope/field và lọc public record; catalog tìm kiếm/lọc/sắp xếp/phân trang thực sự qua MySQL; detail chứa ảnh và variant để UI phân biệt còn/hết hàng; product không tồn tại trả 404; settings chỉ trả key public.
4. Home/list/detail hiển thị dữ liệu thật, điều khiển catalog hoạt động; đổi màu/size cập nhật đúng ảnh và variant facts; stock 0 bị vô hiệu hóa; loading/empty/error đều có nội dung rõ ràng.
5. Design System được lưu riêng và có biên bản Design Reviewer PASS trước khi hoàn tất UI; trang responsive và đáp ứng focus/keyboard/contrast nêu trên.
6. PHPUnit integration, build, Playwright E2E và kiểm tra trực quan theo mục trên pass; docs vận hành/API liên quan được cập nhật. Báo cáo phải nêu rõ mọi kiểm tra không thể chạy.

## Ngoài phạm vi / hoãn

- Auth use case và demo login screen; việc seed role/tài khoản chỉ cung cấp dữ liệu cho bước sau.
- Persisted cart, cart API integration, checkout, coupon và COD processing.
- Admin catalog CRUD, quản lý ảnh, chỉnh tồn, vai trò và settings.
- Full-text search/search engine; search giữ giới hạn hành vi đã ghi trong API contract.
- Thay schema, thêm cache/message broker, gọi dịch vụ ảnh từ xa hoặc tự mở rộng API ngoài nhu cầu storefront.

## Quyết định đã duyệt

1. ID detail contract vẫn giữ `GET /api/v1/products/{product_id}`; thêm `GET /api/v1/products/slug/{slug}` để hỗ trợ storefront deep link `/products/{slug}`. Hai lookup cùng trả detail contract và cùng 404 envelope khi record không tồn tại/không public.
2. Public settings gồm đúng `store_name`, `store_phone`, `store_email`, `store_address`, `shipping_flat_fee`, `return_policy`.
3. Lọc `category_id` của category cha bao gồm sản phẩm trong toàn bộ descendants.
4. Lọc màu và size đồng thời phải khớp trên cùng một product variant. Sort giá dùng `price_min`, rồi `id ASC` làm tie-break.
5. Tài khoản demo admin/customer dùng mật khẩu local/test `ThreadlineDemo!2026`; seed không chạy production. Mỗi màu có variant phải có asset ảnh riêng được gắn `color_id`.
