ALTER TABLE `orders`
    MODIFY COLUMN `payment_method` ENUM('cod', 'payos') NOT NULL DEFAULT 'cod';

CREATE TABLE `payments` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT NOT NULL,
    `provider` VARCHAR(30) NOT NULL DEFAULT 'payos',
    `payos_order_code` BIGINT UNSIGNED NOT NULL,
    `payment_link_id` VARCHAR(64) NULL,
    `checkout_url` VARCHAR(500) NULL,
    `qr_code` TEXT NULL,
    `amount` DECIMAL(12,2) NOT NULL,
    `status` ENUM('pending', 'paid', 'cancelled', 'expired', 'failed') NOT NULL DEFAULT 'pending',
    `expires_at` TIMESTAMP NOT NULL,
    `create_claimed_at` TIMESTAMP NULL,
    `paid_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_payments_payos_order_code` (`payos_order_code`),
    UNIQUE KEY `uq_payments_provider_link_id` (`provider`, `payment_link_id`),
    KEY `idx_payments_order_status` (`order_id`, `status`),
    KEY `idx_payments_status_expiry` (`status`, `expires_at`),
    KEY `idx_payments_payment_link_id` (`payment_link_id`),
    CONSTRAINT `chk_payments_payos_order_code_positive` CHECK (`payos_order_code` > 0),
    CONSTRAINT `fk_payments_order_id` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `payment_webhook_events` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `provider` VARCHAR(30) NOT NULL DEFAULT 'payos',
    `provider_event_key` VARCHAR(191) NOT NULL COMMENT 'PayOS transaction reference; unique per provider',
    `payload_sha256` CHAR(64) NOT NULL,
    `payos_order_code` BIGINT UNSIGNED NOT NULL,
    `signature_valid` TINYINT(1) NOT NULL,
    `status` VARCHAR(30) NOT NULL COMMENT 'Provider event status, including late success for reconciliation',
    `payload` JSON NOT NULL,
    `processed_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_payment_webhook_events_provider_event` (`provider`, `provider_event_key`),
    KEY `idx_payment_webhook_events_order_code` (`payos_order_code`),
    KEY `idx_payment_webhook_events_status` (`status`),
    KEY `idx_payment_webhook_events_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `payment_reconciliation_queue` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `payment_id` BIGINT NOT NULL,
    `status` ENUM('open', 'closed_unpaid', 'settled', 'late_paid') NOT NULL DEFAULT 'open',
    `queued_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `resolved_by_user_id` BIGINT NULL,
    `evidence_source` ENUM('payos_dashboard', 'payos_support') NULL,
    `evidence_reference` VARCHAR(191) NULL,
    `provider_lookup_result` VARCHAR(30) NULL,
    `staff_note` VARCHAR(500) NULL,
    `resolved_at` TIMESTAMP NULL,
    `late_paid_at` TIMESTAMP NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_payment_reconciliation_payment` (`payment_id`),
    KEY `idx_payment_reconciliation_status_queued` (`status`, `queued_at`, `id`),
    CONSTRAINT `fk_payment_reconciliation_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`),
    CONSTRAINT `fk_payment_reconciliation_resolver` FOREIGN KEY (`resolved_by_user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
