# ADR-005: Lưu access token trong sessionStorage

## Trạng thái

Accepted — session-only là mặc định; lựa chọn “Giữ đăng nhập” bổ sung được duyệt cho Slice 2; chưa có production rollout.

## Ngày

2026-12-29

## Bối cảnh

Slice 2 cần giữ đăng nhập sau reload trong cùng tab, trong khi API dùng JWT Bearer và schema không có refresh-token, session hoặc revocation store. Quyết định memory-only trước đây không đáp ứng yêu cầu reload.

## Quyết định

Frontend lưu `access_token` và `expires_at` trong `sessionStorage` theo browsing context theo mặc định. Login với `remember_me: true` lưu phiên trong `localStorage`, để tab dùng remembered scope dùng chung phiên qua tab và browser restart; login thường và registration vẫn dùng phiên `sessionStorage` riêng theo tab. Khi khôi phục, client kiểm tra expiry rồi gọi `GET /api/v1/me` trước khi render route bảo vệ. Tab dùng remembered scope đồng bộ việc xuất hiện, thay thế hoặc xóa phiên remembered qua sự kiện storage. Tab có phiên session-only giữ nguyên user và bỏ qua các sự kiện localStorage remembered. Logout, expiry hoặc response `401` của token hiện hành chỉ xóa vùng lưu chứa token đó; stale 401 không được xóa token mới. Nếu logout request không được xác nhận, client vẫn xóa phiên cục bộ hiện hành.

API phát hành JWT với TTL mặc định 3600 giây cho login thường và 604800 giây cho remembered login. `JWT_TTL_SECONDS` có thể cấu hình từ 1 đến 3600 giây; `JWT_REMEMBER_TTL_SECONDS` từ 1 đến 604800 giây và phải lớn hơn TTL thường. API response fields vẫn là `access_token`, `token_type` và `expires_at`.

Quyết định này supersede riêng giả định memory-only về nơi lưu access token trong ADR-003 và Frontend Architecture; topology Nginx/PHP-FPM, JWT Bearer và các quyết định còn lại của ADR-003 không đổi.

## Phương án cân nhắc

- **Chỉ giữ token trong memory:** không persist token nhưng reload làm mất phiên, trái yêu cầu Slice 2.
- **`localStorage` cho mọi login:** giữ token qua reload và khởi động lại browser nhưng tồn tại lâu hơn vòng đời tab; không dùng mặc định. Người dùng có thể chủ động chọn thời hạn dài hơn qua “Giữ đăng nhập”.
- **Cookie session:** chuyển sang cơ chế tự gửi credential và cần quyết định CSRF/SameSite; không khớp contract Bearer hiện tại.

## Hệ quả

- `sessionStorage` chỉ giữ phiên trong browsing context qua reload; `localStorage` giữ remembered session qua tab và browser restart đến expiry hoặc logout. Vì token remembered tồn tại sau khi đóng browser, người dùng nên để “Giữ đăng nhập” bỏ chọn trên thiết bị dùng chung.
- Cả hai vùng lưu cho phép JavaScript cùng origin đọc token, nên XSS có thể lấy access token; `localStorage` mở rộng thời gian và phạm vi tab mà token tồn tại. CSP, output encoding và xử lý XSS vẫn quan trọng.
- Logout chỉ xóa phiên client, không revoke JWT ở server. Token đã bị lấy có thể còn dùng tới `exp` nếu tài khoản chưa bị khóa. Remembered TTL có trần bảy ngày; deploy có thể giảm TTL nhưng phải để remembered TTL lớn hơn TTL thường.
- Không có refresh token hoặc token revocation endpoint. Auth rate limiting và phản hồi `429` vẫn là kiểm soát cần chốt trước production.
