# ADR-003: Nginx, PHP-FPM native và JWT Bearer

## Trạng thái

Accepted — topology và cơ chế auth theo đặc tả kiến trúc V1.

## Ngày

2026-12-29

## Bối cảnh

Production chạy Ubuntu với Nginx và PHP-FPM cài trực tiếp. Frontend SPA cần gọi REST API trong dev/prod. Dev proxy giảm khác biệt origin giữa Vite và backend; request cần xác thực bằng header rõ ràng.

## Quyết định

Nginx reverse proxy API tới PHP-FPM front controller `backend/public/index.php`. Auth API dùng JWT trong `Authorization: Bearer <token>`, không dùng cookie session. Vite proxy chuyển `/api` trong development; CORS dùng allowlist cho origin thật sự cross-origin. `backend/storage/uploads` được map tĩnh read-only qua `/uploads/`; Nginx từ chối `.php` dưới upload path và chỉ route front controller tới PHP-FPM.

## Phương án cân nhắc

- **Cookie session:** trình duyệt tự gửi cookie và cần CSRF/SameSite/origin policy; không phù hợp hướng header auth đã yêu cầu cho SPA.
- **JWT trong query string:** dễ rò qua access log/referrer/history; không dùng.
- **Serve uploads từ PHP-FPM:** thêm tải vào application và tạo nguy cơ executable upload nếu mapping sai; Nginx static alias với PHP deny rule rõ hơn.

## Hệ quả

- Cần quản lý token expiry/signing key/revocation và CORS allowlist trong env/secret management; chi tiết token lifecycle chốt ở API/Auth docs.
- Bearer token vẫn chịu rủi ro XSS; frontend giữ access token trong memory theo kiến trúc hiện tại và không log token.
- Nginx config phải kiểm tra location precedence để upload PHP bị từ chối trước generic PHP handler; production bắt buộc HTTPS.
