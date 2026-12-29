CREATE TABLE `cart_sync_receipts` (
    `cart_id` BIGINT NOT NULL,
    `operation_key` CHAR(36) NOT NULL,
    `payload_sha256` CHAR(64) NOT NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`cart_id`, `operation_key`),
    CONSTRAINT `fk_cart_sync_receipts_cart_id` FOREIGN KEY (`cart_id`) REFERENCES `carts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
