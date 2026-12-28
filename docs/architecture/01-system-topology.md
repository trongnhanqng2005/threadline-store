# System Topology

## Môi trường và luồng request

V1 có hai topology. Trong phát triển, Vite proxy chuyển request API từ origin frontend sang backend dev đang chạy trong môi trường Laragon. Khi deploy, browser gọi cùng origin Ubuntu; Nginx chuyển `/api/` tới PHP-FPM. Vite Dev Server không nằm trên production request path.

```mermaid
flowchart LR
    subgraph DEV[Máy phát triển Windows / Laragon]
        BDEV[Browser] --> VITE[React + Vite Dev Server]
        VITE -->|/api/* proxy; Authorization Bearer| LAR[PHP backend dev]
        LAR --> MYSQLDEV[(MySQL dev)]
        VITE -->|HMR / assets| BDEV
    end

    subgraph PROD[Ubuntu Server]
        B[Browser]
        NG[Nginx Reverse Proxy]
        FPM[PHP-FPM]
        ENTRY[backend/public/index.php]
        DB[(MySQL)]
        UP[backend/storage/uploads]
        STATIC[/uploads/ static alias]
        B -->|HTTPS / app assets| NG
        B -->|HTTPS /api/* + Bearer JWT| NG
        NG -->|FastCGI| FPM --> ENTRY
        ENTRY -->|PDO prepared statements| DB
        ENTRY -->|validated write/read| UP
        NG -->|static read only| STATIC --> UP
    end

    VITE -. optional remote integration target over HTTPS .-> NG
```

Sơ đồ thể hiện máy Windows và Ubuntu là môi trường tách biệt. Dev proxy mặc định trỏ tới backend dev tại Laragon; chỉ cấu hình remote integration target khi chủ động kiểm thử môi trường HTTPS, không để token dev đi qua HTTP công cộng.

## Giao tiếp và xác thực

- Frontend gọi API bằng `Authorization: Bearer <token>`. Không dùng cookie auth cho REST API V1. Token không nằm trong URL/query string.
- Vite proxy chuyển `/api/*` trong dev tới backend origin đã cấu hình; trình duyệt thấy cùng origin với Vite, nên tránh CORS cho request dev bình thường. Proxy không thay thế xác thực/authorization ở backend.
- Production dùng HTTPS. Nginx chuyển API qua FastCGI tới `backend/public/index.php`; backend xác minh chữ ký, thời hạn và role/claims JWT trước controller được bảo vệ.
- Access token expiry, thuật toán/secret-key rotation, logout/revocation và refresh-token strategy phải được chốt trong tài liệu API/Auth trước triển khai. Không log token/Authorization header.

## CORS

- CORS chỉ bật cho origin frontend được cấu hình rõ theo môi trường; production không dùng wildcard `*` với bearer-authenticated API.
- Chỉ cho phép method/header cần thiết, gồm `Authorization`, `Content-Type` và method REST đã công bố. Trả `Vary: Origin` khi response thay đổi theo origin.
- Trả lời `OPTIONS` preflight mà không yêu cầu bearer token, nhưng vẫn chỉ phản hồi origin/method/header allowlist hợp lệ.
- Vì auth không dùng cookie, không bật `Access-Control-Allow-Credentials`. CORS không phải cơ chế phân quyền; backend luôn xác thực JWT và RBAC.
- Dev ưu tiên same-origin Vite proxy. Nếu gọi cross-origin trực tiếp, origin phải nằm trong allowlist dev riêng; không copy wildcard sang production.

## Static uploads và PHP execution boundary

File upload nằm tại `backend/storage/uploads` ngoài document root. Nginx map `/uploads/` tới thư mục này ở chế độ đọc tĩnh. Thư mục không được phục vụ như PHP location; PHP-FPM chỉ nhận front controller `backend/public/index.php` và các route nội bộ được cấu hình rõ.

Ví dụ cấu hình minh họa (đường dẫn phải đổi theo deploy root thực tế):

```nginx
# Đặt trước generic PHP regex để .php dưới /uploads/ luôn bị từ chối.
location ~* ^/uploads/.*\.php(?:/|$) {
    return 404;
}

location /uploads/ {
    alias /srv/threadline-store/backend/storage/uploads/;
    autoindex off;
    try_files $uri =404;
    add_header X-Content-Type-Options nosniff always;
}

location ~ \.php$ {
    return 404;
}

location /api/ {
    try_files $uri @api_front_controller;
}

location @api_front_controller {
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME /srv/threadline-store/backend/public/index.php;
    fastcgi_param SCRIPT_NAME /index.php;
    fastcgi_pass unix:/run/php/php-fpm.sock;
}
```

Đây là ví dụ vị trí, cần chỉnh socket/version và root theo máy chủ thật. Named location chỉ chuyển API tới `backend/public/index.php`; không dùng `fastcgi_split_path_info` hoặc `$fastcgi_script_name` để cho phép file upload chạy. Kiểm tra cấu hình hiệu lực bằng `nginx -t` trước deploy. Regex upload-specific phải xuất hiện trước generic PHP regex; không dùng `^~ /uploads/` nếu regex deny là lớp chặn `.php`.

Ứng dụng backend xác minh nội dung bằng `finfo_file`, giới hạn loại/kích thước, đặt UUID filename, không dùng tên client làm path và không cho upload có thể thực thi. Nginx không cấp write permission vào upload directory.
