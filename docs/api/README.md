# API Contract — V1

| Tài liệu | Phạm vi |
|---|---|
| [00 API Conventions](00-api-conventions.md) | Versioning, envelope, JWT/RBAC, pagination, CORS, upload và errors |
| [01 Auth & Customer](01-auth-and-customer.md) | Account, password reset, profile và addresses |
| [02 Catalog & Cart](02-catalog-and-cart.md) | Catalog, variants, images, cart và public store info |
| [03 Checkout, Coupons & Orders](03-checkout-coupons-and-orders.md) | Preview, coupon, COD checkout, orders và cancellation |
| [04 Returns & Reviews](04-returns-and-reviews.md) | Return request multipart, tracking và review |
| [05 Admin Backoffice](05-admin-backoffice.md) | Dashboard/report, catalog, order, return, customer, coupon, review, roles/settings |

Các tài liệu là contract thiết kế, chưa phải API đã triển khai. Tên dữ liệu lưu theo snake_case để đối chiếu `database/schema.dbml`; enum dùng lowercase đúng schema. Những behavior không thể biểu diễn trong schema được ghi trong phần quy tắc tương ứng.
