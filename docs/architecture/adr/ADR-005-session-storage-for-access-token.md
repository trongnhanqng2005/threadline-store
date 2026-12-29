# ADR-005: Lưu access token trong sessionStorage

## Trạng thái

Accepted — lựa chọn lưu token cho Slice 2; chưa có production rollout.

## Ngày

2026-12-29

## Bối cảnh

Slice 2 cần giữ đăng nhập sau reload trong cùng tab, trong khi API dùng JWT Bearer và schema không có refresh-token, session hoặc revocation store. Quyết định memory-only trước đây không đáp ứng yêu cầu reload.

## Quyết định

Frontend lưu `access_token` và `expires_at` trong `sessionStorage` theo browsing context. Khi khôi phục, client kiểm tra expiry rồi gọi `GET /api/v1/me` trước khi render route bảo vệ. Logout, expiry hoặc response `401` xóa token và auth state. Nếu logout request không được xác nhận, client vẫn xóa phiên local.

Quyết định này supersede riêng giả định memory-only về nơi lưu access token trong ADR-003 và Frontend Architecture; topology Nginx/PHP-FPM, JWT Bearer và các quyết định còn lại của ADR-003 không đổi.

## Phương án cân nhắc

- **Chỉ giữ token trong memory:** không persist token nhưng reload làm mất phiên, trái yêu cầu Slice 2.
- **`localStorage`:** giữ token qua reload và khởi động lại browser, nhưng tồn tại lâu hơn vòng đời tab; không chọn.
- **Cookie session:** chuyển sang cơ chế tự gửi credential và cần quyết định CSRF/SameSite; không khớp contract Bearer hiện tại.

## Hệ quả

- Reload trong cùng tab giữ phiên; phiên không được đồng bộ qua một cơ chế chung giữa các tab.
- JavaScript cùng origin có thể đọc token trong `sessionStorage`, nên XSS vẫn có thể lấy token. CSP, output encoding và xử lý XSS vẫn quan trọng.
- Đóng/mất phiên tab làm mất bản lưu phía client, nhưng logout không revoke JWT phía server. Token đã bị lấy có thể còn dùng được đến `exp` nếu tài khoản chưa bị khóa.
- Không có refresh token hoặc token revocation endpoint. `JWT_TTL_SECONDS` giới hạn thời gian token hợp lệ; auth rate limiting và phản hồi `429` vẫn là quyết định/kiểm soát cần chốt trước production.
