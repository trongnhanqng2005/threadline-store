# ADR-002: MySQL, PDO và transaction locking

## Trạng thái

Accepted — database/runtime direction theo đặc tả dự án; chi tiết physical schema vẫn lấy từ DBML.

## Ngày

2026-12-29

## Bối cảnh

Checkout COD phải trừ tồn variant, lưu order snapshots và áp dụng coupon nhất quán. Dự án dùng MySQL; PHP backend cần truy vấn an toàn và tránh oversell/dùng coupon vượt giới hạn.

## Quyết định

Dùng MySQL truy cập qua PDO. PDO tắt emulated prepares (`PDO::ATTR_EMULATE_PREPARES => false`), bật exception mode và dùng prepared statements. Service giữ transaction boundary; thao tác tồn/coupon dùng row lock như `SELECT ... FOR UPDATE` trong transaction. Schema và tên field lấy từ `database/schema.dbml`.

## Phương án cân nhắc

- **Query interpolation/string SQL:** bị loại vì rủi ro injection và lỗi quoting.
- **ORM/framework database layer:** không thuộc baseline PHP thuần và che khuất một số transaction/locking semantics cần được nhìn rõ.
- **Optimistic update không khóa:** có thể dùng compare-and-swap ở một số workload nhưng cần retry/conflict semantics; baseline dùng row locking cho invariants checkout.

## Hệ quả

- Transaction phải khóa các dòng theo thứ tự ổn định, giữ thời gian ngắn và rollback mọi lỗi.
- Cần index phù hợp cho lock/query path; exact indexes chốt từ DBML và workload, không tự thêm vào schema.
- Deadlock có thể xảy ra; retry có giới hạn chỉ áp dụng thao tác có thể bảo đảm idempotency.
