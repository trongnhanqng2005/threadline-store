# Frontend Architecture

## Nền tảng

React + TypeScript + Vite + Tailwind CSS + shadcn/ui. Tổ chức theo feature; mỗi feature sở hữu UI/use-case/API adapter của mình. Shared code chỉ đưa vào `app`, `components`, `lib` hoặc `styles` khi được nhiều feature dùng.

## Cây thư mục đích

```text
frontend/
├── index.html
├── vite.config.ts
├── package.json
├── tsconfig.json
└── src/
    ├── app/
    │   ├── router.tsx
    │   ├── providers.tsx
    │   └── query-client.ts
    ├── components/
    │   ├── layout/                # shared primitives/layout wrappers
    │   └── ui/                    # shadcn/ui components; generated/adapted primitives
    ├── features/
    │   ├── auth/{api,components,hooks,schemas,types}/
    │   ├── catalog/{api,components,hooks,schemas,types}/
    │   ├── cart/{api,components,hooks,schemas,types}/
    │   ├── checkout/{api,components,hooks,schemas,types}/
    │   ├── account/{api,components,hooks,schemas,types}/
    │   └── admin/{api,components,hooks,schemas,types}/
    ├── layouts/
    │   ├── StorefrontLayout.tsx
    │   └── AdminLayout.tsx
    ├── lib/
    │   ├── api-client.ts
    │   ├── auth-token.ts
    │   ├── currency.ts
    │   └── query-keys.ts
    ├── routes/
    │   ├── ProtectedRoute.tsx
    │   └── RoleRoute.tsx
    ├── styles/
    │   ├── globals.css
    │   └── tokens.css
    └── main.tsx
```

Cây trên mô tả cấu trúc đích khi triển khai các feature. Khung hiện tại có App Shell, layout dùng chung, primitive shadcn/ui, token CSS, API client và formatter tại `src/lib/formatters.ts`. Trang `/` hiển thị trạng thái của `GET /api/v1/health`.

## Route và layout

- Storefront dùng `StorefrontLayout` cho catalog, cart, checkout và account.
- Admin dùng prefix `/admin/*`, `AdminLayout` và route guard phía client. `ProtectedRoute` yêu cầu authenticated principal; `RoleRoute` giới hạn role `staff`/`admin` theo route.
- Sau đăng nhập, Staff/Admin mặc định vào `/admin/orders`; đường dẫn `next` hợp lệ dưới `/admin/` được giữ lại. Customer tiếp tục vào `/account` hoặc đường dẫn `/account/...` được yêu cầu. Trang hồ sơ hiển thị nhãn vai trò `Khách hàng`, `Nhân viên` hoặc `Quản trị viên`; Staff/Admin không thấy liên kết sổ địa chỉ và đơn mua của khách.
- Route guard chỉ điều hướng UX; mọi API admin vẫn phải chạy `AuthMiddleware` + `RbacMiddleware` ở backend.
- Checkout và account yêu cầu Customer; Guest vẫn xem catalog/public policy theo `FR-CUS-02`, `FR-CUS-03`, `FR-CUS-10`.

## State và thư viện cốt lõi

| Thư viện | Trách nhiệm |
|---|---|
| `react-router-dom` | Route/layout, nested routes, navigation |
| `@tanstack/react-query` | Server state, cache, invalidation, loading/error state |
| `react-hook-form` + `zod` | Form state và validation schema phía client; backend validation vẫn là thẩm quyền |
| `lucide-react` | Icon |

React Query quản lý dữ liệu API; state cục bộ UI (drawer, selected tab) ở component/context nhỏ. Không nhân đôi server state thành global mutable store nếu chưa có yêu cầu.

## API client và JWT

- Một `api-client` tập trung base URL, JSON serialization, response envelope và error normalization `{ success, data, error, meta }`.
- Khi có access token, gắn `Authorization: Bearer <token>`; không gắn token vào URL. Xử lý `401` tập trung (clear auth state và chuyển luồng đăng nhập); không retry mutation mù.
- Access token và `expires_at` mặc định lưu trong `sessionStorage`; login chọn “Giữ đăng nhập” (`remember_me: true`) dùng `localStorage`. Registration và login không chọn nhớ vẫn session-only. Khi reload, app xác minh token bằng `GET /api/v1/me` trước khi render route bảo vệ. Expiry, logout và 401 của token hiện hành chỉ xóa vùng lưu chứa token đó; một stale 401 không xóa token mới. Thay đổi localStorage được đồng bộ qua tab chỉ với tab đang dùng remembered scope. Tab đang dùng session-only giữ nguyên phiên/user riêng và bỏ qua các sự kiện storage remembered. Do remembered session còn sau khi đóng browser, nên bỏ chọn “Giữ đăng nhập” trên thiết bị dùng chung.
- Cả `sessionStorage` và `localStorage` đều đọc được bởi JavaScript cùng origin và chịu rủi ro XSS; `localStorage` giữ token lâu hơn và chia sẻ giữa tab. Server không có refresh token hoặc revocation store, nên token bị lộ vẫn dùng được tới expiry nếu user chưa bị khóa. Xem [ADR-005](adr/ADR-005-session-storage-for-access-token.md) và [Auth & Customer API](../api/01-auth-and-customer.md) để biết TTL/configuration limits.
- Vite proxy cả `/api` và `/uploads` đến `BACKEND_PROXY_TARGET` khi chạy development. API client dùng `VITE_API_BASE_URL=/api/v1` để giữ same-origin. Nginx xử lý hai prefix đó ở production.
- Smoke test Playwright khởi động Vite, mở App Shell bằng Chromium và kiểm tra phản hồi API thật qua proxy, trạng thái kết nối, lỗi Console và lỗi trang. Xem [hướng dẫn chạy](../operations/README.md).

## Đồng bộ giỏ hàng

- Guest cart lưu tối thiểu product-variant identifier và quantity trong `localStorage`; không coi giá cục bộ là nguồn tính tiền (`BR-02`).
- Khi Customer đăng nhập, app gửi guest cart tới API merge/sync use case, sau đó tải lại giỏ server; quy tắc merge duplicate, tồn thiếu và variant ngừng bán cần được mô tả trong API contract.
- Staff/Admin không dùng giỏ hàng khách hàng: nút thêm vào giỏ trên trang sản phẩm bị vô hiệu hóa và `/cart` không hiển thị các dòng hàng của customer cart.
- Sau khi đồng bộ thành công, xóa bản guest cart hoặc thay bằng bản chuẩn hóa theo response server. Checkout luôn đọc giá/tồn từ backend.

## Tiền tệ

`formatVnd` trong `lib/formatters.ts` định dạng tiền VND bằng `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`. Nội bộ API/DB dùng giá trị decimal theo hợp đồng; frontend chỉ format để hiển thị, không dùng số đã format để tính giá.

## UI conventions và skill routing

Áp dụng ranh giới trong `AGENTS.md`: mọi quyết định UI/UX, layout, màu, typography, design token, brand và styling phải theo bộ bảy skill UI được phép. `design-system` định nghĩa token/component contract; `ui-styling` triển khai Tailwind/shadcn; `ui-ux-pro-max` định hướng flow, layout và accessibility. `design`, `brand`, `banner-design`, `slides` dùng theo đúng loại đầu ra. Tokens đặt trong `src/styles/`; primitive UI đặt trong `src/components/ui/`; feature-specific composition ở `src/features/*`. Không để skill ngoài bộ bảy quyết định/chỉnh styling.
