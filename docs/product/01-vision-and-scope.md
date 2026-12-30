# Vision & Scope — V1

## Tầm nhìn

`threadline-store` là website thương mại điện tử single-vendor bán quần áo. Khách hàng có thể khám phá sản phẩm theo biến thể màu/size, mua hàng COD, theo dõi đơn và tự gửi yêu cầu đổi trả. Cửa hàng quản lý catalog, tồn kho, đơn, coupon, đánh giá và cấu hình tập trung.

## Mục tiêu V1

- Hoàn chỉnh hành trình mua hàng từ duyệt sản phẩm đến giao COD.
- Bảo toàn tính đúng đắn của giá, coupon và tồn kho khi có checkout đồng thời.
- Cho phép khách theo dõi đơn, gửi yêu cầu hủy/đổi trả và đánh giá sau mua.
- Cung cấp công cụ quản trị đủ cho hoạt động hằng ngày của một cửa hàng.

## Nền tảng đã chốt

| Lớp | Công nghệ |
|---|---|
| Frontend | React + TypeScript + Vite |
| Backend | PHP thuần, REST API, PDO; không dùng Laravel |
| Database | MySQL |
| Production | Ubuntu Server, Nginx và PHP-FPM cài trực tiếp |
| Thanh toán | COD và PayOS trong V1 |

## Phạm vi V1

| In-Scope | Out-of-Scope — chủ động hoãn |
|---|---|
| Catalog sản phẩm, danh mục, tìm kiếm/lọc/sắp xếp/phân trang | Cổng thanh toán khác ngoài PayOS; ví điện tử khác |
| Màu/size/SKU/giá/tồn kho theo biến thể | Tính phí ship theo tỉnh, cân nặng hoặc tích hợp hãng vận chuyển |
| Tài khoản, hồ sơ, địa chỉ nhận hàng | Marketplace hoặc nhiều cửa hàng/người bán |
| Giỏ hàng và đặt đơn COD/PayOS; backend tính lại giá | Redis, Kafka và hạ tầng message broker |
| Coupon với điều kiện và giới hạn sử dụng | Microservices; V1 là ứng dụng monolith có ranh giới module |
| Theo dõi, xử lý đơn và yêu cầu hủy | Ứng dụng native mobile |
| Đổi hàng/trả hàng, yêu cầu hoàn COD qua chuyển khoản | Đồng bộ tự động với hệ thống vận chuyển/bên thứ ba |
| Đánh giá sau mua, kiểm duyệt đánh giá | Tự động hóa marketing/loyalty nâng cao |
| Dashboard, báo cáo cơ bản và cấu hình cửa hàng | — |

Phí vận chuyển V1 là khoản cố định do Admin cấu hình. Phạm vi này không quyết định các ngoại lệ như miễn phí theo ngưỡng; nếu cần, phải bổ sung quy tắc trước khi triển khai.

## Thành công và ranh giới

- Các yêu cầu chức năng có mã `FR-*` và tiêu chí nghiệm thu kiểm chứng được.
- Backend là thẩm quyền cuối cùng khi xác thực tồn, coupon và số tiền.
- V1 không yêu cầu scale-out bằng broker/cache phân tán; chỉ bổ sung hạ tầng khi có yêu cầu đo lường và ADR riêng.
- Nội dung kỹ thuật phải khớp source of truth; riêng database dùng `database/schema.dbml`.
