<?php

declare(strict_types=1);

namespace App\Modules\Checkout\Repository;

use PDO;

final readonly class CheckoutRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function transaction(callable $operation): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $result = $operation();
            $this->pdo->commit();
            return $result;
        } catch (\Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        }
    }

    public function cart(string $userId, bool $lock = false): array
    {
        if ($lock) {
            $this->ensureCart($userId);
        }
        $statement = $this->pdo->prepare('SELECT id FROM carts WHERE user_id = :user_id' . ($lock ? ' FOR UPDATE' : ''));
        $statement->execute(['user_id' => $userId]);
        $cartId = $statement->fetchColumn();
        if ($cartId === false) {
            return ['id' => null, 'items' => []];
        }

        return ['id' => (string) $cartId, 'items' => $this->cartItems((string) $cartId)];
    }

    public function ensureCart(string $userId): void
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO carts (user_id) VALUES (:user_id) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)',
        );
        $statement->execute(['user_id' => $userId]);
    }

    public function cartSyncReceipt(string $cartId, string $operationKey): ?string
    {
        $statement = $this->pdo->prepare(
            'SELECT payload_sha256 FROM cart_sync_receipts
             WHERE cart_id = :cart_id AND operation_key = :operation_key FOR UPDATE',
        );
        $statement->execute(['cart_id' => $cartId, 'operation_key' => $operationKey]);
        $fingerprint = $statement->fetchColumn();
        return is_string($fingerprint) ? $fingerprint : null;
    }

    public function recordCartSync(string $cartId, string $operationKey, string $fingerprint): void
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO cart_sync_receipts (cart_id, operation_key, payload_sha256)
             VALUES (:cart_id, :operation_key, :fingerprint)',
        );
        $statement->execute([
            'cart_id' => $cartId,
            'operation_key' => $operationKey,
            'fingerprint' => $fingerprint,
        ]);
    }

    public function cartItems(string $cartId, bool $lockVariants = false): array
    {
        $sql = 'SELECT ci.id, ci.variant_id, ci.quantity, v.sku, v.price, v.stock_quantity, v.is_active,
                       p.id AS product_id, p.name AS product_name, p.status AS product_status,
                       c.name AS color_name, s.name AS size_name,
                       (SELECT pi.image_url FROM product_images pi
                        WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1) AS image_url
                FROM cart_items ci
                INNER JOIN product_variants v ON v.id = ci.variant_id
                INNER JOIN products p ON p.id = v.product_id
                INNER JOIN colors c ON c.id = v.color_id
                INNER JOIN sizes s ON s.id = v.size_id
                WHERE ci.cart_id = :cart_id ORDER BY ci.variant_id ASC';
        if ($lockVariants) {
            $sql .= ' FOR UPDATE';
        }
        $statement = $this->pdo->prepare($sql);
        $statement->execute(['cart_id' => $cartId]);
        return $statement->fetchAll();
    }

    public function findVariant(string $variantId, bool $lock = false): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT v.id, v.price, v.stock_quantity, v.is_active, p.status AS product_status
             FROM product_variants v INNER JOIN products p ON p.id = v.product_id WHERE v.id = :id'
                . ($lock ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $variantId]);
        return $statement->fetch() ?: null;
    }

    public function lockVariants(array $variantIds): void
    {
        if ($variantIds === []) {
            return;
        }
        usort($variantIds, static fn (string $left, string $right): int =>
            strlen($left) <=> strlen($right) ?: strcmp($left, $right));
        $placeholders = [];
        $params = [];
        foreach ($variantIds as $index => $variantId) {
            $key = 'variant_' . $index;
            $placeholders[] = ':' . $key;
            $params[$key] = $variantId;
        }
        $statement = $this->pdo->prepare(
            'SELECT id FROM product_variants WHERE id IN (' . implode(', ', $placeholders) . ') ORDER BY id FOR UPDATE',
        );
        $statement->execute($params);
        $statement->fetchAll();
    }

    public function addCartItem(string $cartId, string $variantId, int $quantity): void
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (:cart_id, :variant_id, :quantity)
             ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity), updated_at = CURRENT_TIMESTAMP',
        );
        $statement->execute(['cart_id' => $cartId, 'variant_id' => $variantId, 'quantity' => $quantity]);
    }

    public function setCartItemQuantity(string $itemId, string $cartId, int $quantity): bool
    {
        $statement = $this->pdo->prepare(
            'UPDATE cart_items SET quantity = :quantity, updated_at = CURRENT_TIMESTAMP WHERE id = :id AND cart_id = :cart_id',
        );
        $statement->execute(['quantity' => $quantity, 'id' => $itemId, 'cart_id' => $cartId]);
        return $statement->rowCount() > 0 || $this->cartItemExists($itemId, $cartId);
    }

    public function deleteCartItem(string $itemId, string $cartId): bool
    {
        $statement = $this->pdo->prepare('DELETE FROM cart_items WHERE id = :id AND cart_id = :cart_id');
        $statement->execute(['id' => $itemId, 'cart_id' => $cartId]);
        return $statement->rowCount() > 0;
    }

    public function cartItemExists(string $itemId, string $cartId): bool
    {
        $statement = $this->pdo->prepare('SELECT 1 FROM cart_items WHERE id = :id AND cart_id = :cart_id');
        $statement->execute(['id' => $itemId, 'cart_id' => $cartId]);
        return $statement->fetchColumn() !== false;
    }

    public function upsertCartItem(string $cartId, string $variantId, int $quantity): void
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO cart_items (cart_id, variant_id, quantity) VALUES (:cart_id, :variant_id, :quantity)
             ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), updated_at = CURRENT_TIMESTAMP',
        );
        $statement->execute(['cart_id' => $cartId, 'variant_id' => $variantId, 'quantity' => $quantity]);
    }

    public function address(string $addressId, string $userId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT recipient_name, recipient_phone, province, district, ward, street_address
             FROM user_addresses WHERE id = :id AND user_id = :user_id',
        );
        $statement->execute(['id' => $addressId, 'user_id' => $userId]);
        return $statement->fetch() ?: null;
    }

    public function shippingFee(bool $lock = false): string
    {
        $statement = $this->pdo->prepare(
            'SELECT setting_value FROM store_settings WHERE setting_key = :setting_key' . ($lock ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['setting_key' => 'shipping_flat_fee']);
        $fee = $statement->fetchColumn();
        if (!is_string($fee) || preg_match('/^(0|[1-9][0-9]{0,9})\.[0-9]{2}$/', $fee) !== 1) {
            throw new \RuntimeException('The shipping_flat_fee store setting is missing or invalid.');
        }
        return $fee;
    }

    public function createOrder(string $userId, array $address, array $items, array $totals, ?string $note, string $paymentMethod = 'cod'): string
    {
        $addressParts = array_filter(
            [$address['street_address'], $address['ward'], $address['district'], $address['province']],
            static fn (?string $part): bool => $part !== null && $part !== '',
        );
        $businessDate = (new \DateTimeImmutable('now', new \DateTimeZone('Asia/Ho_Chi_Minh')))->format('Ymd');
        $code = 'ORD-' . $businessDate . '-' . strtoupper(bin2hex(random_bytes(8)));
        $order = $this->pdo->prepare(
            'INSERT INTO orders
             (order_code, user_id, recipient_name, recipient_phone, shipping_address, subtotal_amount,
              discount_amount, shipping_fee, total_amount, payment_method, payment_status, customer_note)
             VALUES (:order_code, :user_id, :recipient_name, :recipient_phone, :shipping_address, :subtotal_amount,
                     :discount_amount, :shipping_fee, :total_amount, :payment_method, :payment_status, :customer_note)',
        );
        $order->execute([
            'order_code' => $code,
            'user_id' => $userId,
            'recipient_name' => $address['recipient_name'],
            'recipient_phone' => $address['recipient_phone'],
            'shipping_address' => implode(', ', $addressParts),
            'subtotal_amount' => $totals['subtotal_amount'],
            'discount_amount' => '0.00',
            'shipping_fee' => $totals['shipping_fee'],
            'total_amount' => $totals['total_amount'],
            'payment_method' => $paymentMethod,
            'payment_status' => 'unpaid',
            'customer_note' => $note,
        ]);
        $orderId = (string) $this->pdo->lastInsertId();
        $itemInsert = $this->pdo->prepare(
            'INSERT INTO order_items
             (order_id, variant_id, product_name, variant_sku, color_name, size_name, unit_price, quantity)
             VALUES (:order_id, :variant_id, :product_name, :variant_sku, :color_name, :size_name, :unit_price, :quantity)',
        );
        $stockUpdate = $this->pdo->prepare(
            'UPDATE product_variants SET stock_quantity = stock_quantity - :quantity, updated_at = CURRENT_TIMESTAMP
             WHERE id = :id AND is_active = 1 AND stock_quantity >= :guard_quantity',
        );
        foreach ($items as $item) {
            $stockUpdate->execute([
                'quantity' => $item['quantity'],
                'id' => $item['variant_id'],
                'guard_quantity' => $item['quantity'],
            ]);
            if ($stockUpdate->rowCount() !== 1) {
                throw new \App\Core\Exception\ApiException(
                    409,
                    'OUT_OF_STOCK',
                    'Biến thể không đủ tồn kho.',
                    ['variant_id' => (string) $item['variant_id']],
                );
            }
            $itemInsert->execute([
                'order_id' => $orderId,
                'variant_id' => $item['variant_id'],
                'product_name' => $item['product_name'],
                'variant_sku' => $item['sku'],
                'color_name' => $item['color_name'],
                'size_name' => $item['size_name'],
                'unit_price' => $item['price'],
                'quantity' => $item['quantity'],
            ]);
        }
        $history = $this->pdo->prepare(
            'INSERT INTO order_status_histories (order_id, from_status, to_status, note)
             VALUES (:order_id, NULL, :to_status, :note)',
        );
        $history->execute(['order_id' => $orderId, 'to_status' => 'pending', 'note' => 'Đơn hàng được tạo.']);
        $clear = $this->pdo->prepare('DELETE FROM cart_items WHERE cart_id = :cart_id');
        $clear->execute(['cart_id' => $totals['cart_id']]);
        return $orderId;
    }

    public function orderList(string $userId, int $limit, int $offset, ?string $status, ?string $from, ?string $to): array
    {
        $where = ['user_id = :user_id'];
        $params = ['user_id' => $userId];
        foreach (['order_status' => $status, 'from_date' => $from, 'to_date' => $to] as $key => $value) {
            if ($value === null) {
                continue;
            }
            if ($key === 'order_status') {
                $where[] = 'order_status = :order_status';
            } elseif ($key === 'from_date') {
                $where[] = 'created_at >= :from_date';
            } else {
                $where[] = 'created_at <= :to_date';
            }
            $params[$key] = $value;
        }
        $clause = implode(' AND ', $where);
        $count = $this->pdo->prepare('SELECT COUNT(*) FROM orders WHERE ' . $clause);
        $count->execute($params);
        $statement = $this->pdo->prepare(
            'SELECT id, order_code, order_status, payment_method, payment_status, total_amount,
                    UNIX_TIMESTAMP(created_at) AS created_at_epoch
             FROM orders WHERE ' . $clause . ' ORDER BY created_at DESC, id DESC LIMIT :limit OFFSET :offset',
        );
        foreach ($params as $key => $value) {
            $statement->bindValue(':' . $key, $value);
        }
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
        $statement->execute();
        return ['rows' => $statement->fetchAll(), 'total' => (int) $count->fetchColumn()];
    }

    public function order(string $orderId, string $userId, bool $lock = false): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, order_code, user_id, order_status, payment_method, payment_status, recipient_name,
                    recipient_phone, shipping_address, subtotal_amount, discount_amount, shipping_fee,
                    total_amount, customer_note, cancel_reason, UNIX_TIMESTAMP(created_at) AS created_at_epoch
             FROM orders WHERE id = :id AND user_id = :user_id' . ($lock ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $orderId, 'user_id' => $userId]);
        $order = $statement->fetch();
        if (!$order) {
            return null;
        }
        $items = $this->pdo->prepare(
            'SELECT id, variant_id, product_name, variant_sku, color_name, size_name, unit_price, quantity
             FROM order_items WHERE order_id = :order_id ORDER BY id ASC',
        );
        $items->execute(['order_id' => $orderId]);
        $history = $this->statusHistory($orderId);
        $order['items'] = $items->fetchAll();
        $order['status_history'] = $history;
        return $order;
    }

    public function statusHistory(string $orderId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, from_status, to_status, changed_by_user_id, note,
                    UNIX_TIMESTAMP(created_at) AS created_at_epoch
             FROM order_status_histories WHERE order_id = :order_id ORDER BY created_at ASC, id ASC',
        );
        $statement->execute(['order_id' => $orderId]);
        return $statement->fetchAll();
    }

    /** @return array{changed: bool, from_status: string, order: array<string, mixed>}|null */
    public function requestCancellation(string $orderId, string $userId, string $reason): ?array
    {
        $order = $this->order($orderId, $userId, true);
        if ($order === null) {
            return null;
        }
        if ($order['order_status'] !== 'pending') {
            return ['changed' => false, 'from_status' => $order['order_status'], 'order' => $order];
        }
        $update = $this->pdo->prepare(
            "UPDATE orders SET order_status = 'cancel_requested', cancel_reason = :reason, updated_at = CURRENT_TIMESTAMP
             WHERE id = :id AND user_id = :user_id AND order_status = 'pending'",
        );
        $update->execute(['reason' => $reason, 'id' => $orderId, 'user_id' => $userId]);
        if ($update->rowCount() !== 1) {
            return ['changed' => false, 'from_status' => 'pending', 'order' => $order];
        }
        $history = $this->pdo->prepare(
            'INSERT INTO order_status_histories (order_id, changed_by_user_id, from_status, to_status, note)
             VALUES (:order_id, :user_id, :from_status, :to_status, :note)',
        );
        $history->execute([
            'order_id' => $orderId,
            'user_id' => $userId,
            'from_status' => 'pending',
            'to_status' => 'cancel_requested',
            'note' => $reason,
        ]);
        return ['changed' => true, 'from_status' => 'pending', 'order' => $this->order($orderId, $userId) ?? $order];
    }
}
