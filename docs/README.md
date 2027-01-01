# Threadline Store — tài liệu kỹ thuật

Hub tài liệu V1 cho cửa hàng quần áo single-vendor. Tài liệu đặc tả sản phẩm và dữ liệu là nguồn đầu vào cho thiết kế kiến trúc, API và vận hành.

## Cấu trúc và trạng thái

| Lớp | Tài liệu | Trạng thái |
|---|---|---|
| `product/` | [01 Vision & Scope](product/01-vision-and-scope.md) | Hoàn thành bản V1 |
| `product/` | [02 Functional Requirements](product/02-functional-requirements.md) | Hoàn thành bản V1 |
| `product/` | [03 Business Rules & Flows](product/03-business-rules-and-flows.md) | Hoàn thành V1, enum đối chiếu DBML |
| `database/` | [01 ERD Overview](database/01-erd-overview.md) | Hoàn thành, đối chiếu DBML V1.1 |
| `database/` | [02 Data Dictionary](database/02-data-dictionary.md) | Hoàn thành: 21 bảng, 170 cột, 9 enum |
| `database/` | [03 Concurrency & Migrations](database/03-concurrency-and-migrations.md) | Hoàn thành theo index/schema V1.1 |
| `architecture/` | [01 System Topology](architecture/01-system-topology.md) | Hoàn thành V1 |
| `architecture/` | [02 Backend Architecture](architecture/02-backend-architecture.md) | Hoàn thành V1 |
| `architecture/` | [03 Frontend Architecture](architecture/03-frontend-architecture.md) | Hoàn thành V1 |
| `architecture/` | [04 Mobile Application](architecture/04-mobile-application.md) | Kiến trúc client khách hàng Expo/React Native, auth, PayOS, build và native test |
| `architecture/adr/` | [6 ADR](architecture/README.md) | ADR-005 session Web; ADR-006 mobile native customer client |
| `api/` | [00 API Conventions](api/00-api-conventions.md) | Hoàn thành V1 |
| `api/` | [01 Auth & Customer](api/01-auth-and-customer.md) | Contract V1; auth, remember-me, hồ sơ và địa chỉ trong Slice 2; reset mật khẩu hoãn |
| `api/` | [02 Catalog & Cart](api/02-catalog-and-cart.md) | Hoàn thành V1 |
| `api/` | [03 Checkout, Coupons & Orders](api/03-checkout-coupons-and-orders.md) | Hoàn thành V1 |
| `api/` | [04 Returns & Reviews](api/04-returns-and-reviews.md) | Hoàn thành V1 |
| `api/` | [05 Admin Backoffice](api/05-admin-backoffice.md) | Contract V1; order operations slice đang được triển khai |
| `specs/` | [Lát cắt 1](specs/slice-1-catalog.md) | Dữ liệu demo, catalog công khai và storefront |
| `specs/` | [Lát cắt 2](specs/slice-2-auth-addresses.md) | Tài khoản, hồ sơ, sổ địa chỉ, test guard và nghiệm thu Slice 2; trạng thái review/test cần đối chiếu bằng chứng |
| `specs/` | [Lát cắt 3](specs/slice-3-cart-checkout.md) | Giỏ hàng, checkout COD và đơn hàng của khách; coupon và duyệt hủy thuộc phạm vi sau |
| `specs/` | [Lát cắt 4](specs/slice-4-admin-core.md) | Đặc tả Admin lõi; order API/UI đã có phần triển khai, catalog và kiểm chứng đầy đủ còn mở |
| `design/` | [Design System](design/design-system.md) | Editorial 2026 cho Trang chủ, danh mục, chi tiết sản phẩm, Checkout, Payment và Admin |
| `operations/` | [README](operations/README.md) | Tách DB dev/test Laragon, guard PHPUnit/E2E, smoke API và CI |

## Quy ước mã tài liệu

- `FR-CUS-xx`: yêu cầu chức năng phía khách hàng; `FR-ADM-xx`: yêu cầu chức năng phía quản trị.
- `BR-xx`: quy tắc nghiệp vụ xuyên suốt các luồng.
- `ADR-xxx`: quyết định kiến trúc cần ghi lại lý do, phương án cân nhắc và hệ quả. ADR đặt tại `architecture/adr/` theo số thứ tự tăng dần; trạng thái đề xuất/đã chấp nhận phải ghi rõ.
- Mã đã phát hành không đổi hoặc tái sử dụng. Khi loại bỏ yêu cầu, giữ mã và đánh dấu deprecated trong tài liệu.

## Nguồn chuẩn và ranh giới

`database/schema.dbml` là nguồn chuẩn duy nhất cho tên bảng/cột, kiểu dữ liệu, enum, khóa và index. [Migration 001](../database/migrations/001_init_schema.sql) triển khai schema V1.1 trên MySQL 8. Trước khi thiết kế hoặc sửa code, đọc `CONSTRAINTS.md` ở bản checkout có hướng dẫn dự án.

## Lộ trình tài liệu

1. Product requirements và business rules V1 đã được ghi tại `product/`.
2. ERD/data dictionary đã đối chiếu DBML V1.1; kiến trúc topology/backend/frontend đã được ghi tại `architecture/`.
3. API Contract V1 đã được ghi tại `api/`. Lát cắt 1 hiện thực hóa health, catalog công khai và thông tin cửa hàng. Lát cắt 2 hiện thực hóa đăng ký/đăng nhập, hồ sơ và sổ địa chỉ; quên/đặt lại mật khẩu qua email chưa được triển khai. Lát cắt 3 đặc tả giỏ hàng, checkout COD và đơn của khách tại [spec](specs/slice-3-cart-checkout.md); coupon và thao tác duyệt hủy của nhân viên vẫn thuộc phạm vi sau.
4. Lát cắt 4 đặc tả catalog quản trị, trạng thái/hủy đơn và COD tại [spec](specs/slice-4-admin-core.md). Branch hiện có triển khai ban đầu cho order operations và route/UI admin; catalog CRUD/upload, kiểm thử bao phủ hợp đồng và kiểm chứng runtime chưa hoàn tất.
