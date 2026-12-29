# Architecture

Tài liệu kiến trúc V1: triển khai hệ thống, backend Modular Monolith PHP, frontend feature-based React và các quyết định có ảnh hưởng lớn.

| Tài liệu | Mục đích |
|---|---|
| [01 System Topology](01-system-topology.md) | Luồng request dev/production, reverse proxy, API, database và file upload |
| [02 Backend Architecture](02-backend-architecture.md) | Cấu trúc backend, Core, module, layers, dependency và Composer |
| [03 Frontend Architecture](03-frontend-architecture.md) | Cấu trúc frontend, route/layout, server state, JWT client và UI conventions |
| [ADR-001 Pure PHP Modular Monolith](adr/ADR-001-pure-php-modular-monolith.md) | Runtime và ranh giới module backend |
| [ADR-002 MySQL, PDO và transaction](adr/ADR-002-mysql-pdo-and-transaction-locking.md) | Database access và concurrency |
| [ADR-003 Nginx, PHP-FPM và JWT](adr/ADR-003-nginx-php-fpm-native-and-jwt-auth.md) | Runtime production và xác thực bearer token |
| [ADR-004 React feature-based](adr/ADR-004-react-feature-based-and-tanstack-query.md) | Tổ chức frontend và server-state |
| [ADR-005 sessionStorage access token](adr/ADR-005-session-storage-for-access-token.md) | Session-only mặc định, “Giữ đăng nhập” qua localStorage, JWT TTL và trade-off bảo mật |

Các tài liệu này chốt hướng kiến trúc theo phạm vi V1; chúng không tạo code ứng dụng hay migration SQL. Chi tiết API, token lifecycle, quyền cụ thể và DDL sẽ được định nghĩa ở tài liệu API/database tương ứng.
