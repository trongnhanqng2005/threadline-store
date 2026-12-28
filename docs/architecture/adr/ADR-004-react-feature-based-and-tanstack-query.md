# ADR-004: React feature-based và TanStack Query

## Trạng thái

Accepted — frontend stack/organization theo đặc tả kiến trúc V1.

## Ngày

2026-12-29

## Bối cảnh

Storefront và Admin có các luồng độc lập nhưng dùng chung API client, auth, primitives và design tokens. Catalog/cart/order cần cache, loading/error và invalidation nhất quán.

## Quyết định

Dùng React + TypeScript + Vite, tổ chức source theo feature (`auth`, `catalog`, `cart`, `checkout`, `account`, `admin`). Dùng `react-router-dom` cho route/layout, `@tanstack/react-query` cho server state, `react-hook-form` + `zod` cho form/client validation và `lucide-react` cho icon. Storefront/Admin có layout tách biệt; admin route nằm dưới `/admin/*`.

## Phương án cân nhắc

- **Tổ chức chỉ theo loại file toàn cục:** làm feature ownership/import boundary kém rõ khi ứng dụng lớn dần.
- **Copy server state vào global client store:** tạo bản sao cache và invalidation thủ công; không dùng làm mặc định.
- **Tự viết data fetching/cache layer:** tốn công giải quyết retry, stale data, deduplication và invalidation đã có giải pháp phù hợp.

## Hệ quả

- Feature phải đặt query/mutation và schema gần use case; shared layer chỉ chứa logic dùng chung thật sự.
- `ProtectedRoute`/`RoleRoute` cải thiện UX nhưng không thay thế RBAC backend.
- UI token và primitive tuân thủ `AGENTS.md` cùng bộ skill UI được phép; server remains source of truth cho cart price, inventory và order total.
