<?php

declare(strict_types=1);

namespace App\Modules\Payment\Repository;

use PDO;

final readonly class PaymentRepository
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
        } catch (\Throwable $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            throw $error;
        }
    }

    public function order(string $orderId, ?string $userId = null, bool $lock = false): ?array
    {
        $sql = 'SELECT CAST(id AS CHAR) id, CAST(user_id AS CHAR) user_id, order_code, order_status,
                       payment_method, payment_status, CAST(total_amount AS CHAR) total_amount
                FROM orders WHERE id=:id' . ($userId === null ? '' : ' AND user_id=:user_id') . ($lock ? ' FOR UPDATE' : '');
        $statement = $this->pdo->prepare($sql);
        $params = ['id' => $orderId];
        if ($userId !== null) $params['user_id'] = $userId;
        $statement->execute($params);
        return $statement->fetch() ?: null;
    }

    public function latest(string $orderId, bool $lock = false): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id, CAST(order_id AS CHAR) order_id, CAST(payos_order_code AS CHAR) payos_order_code,
                    payment_link_id, checkout_url, qr_code, CAST(amount AS CHAR) amount, status,
                    UNIX_TIMESTAMP(expires_at) expires_at_epoch, UNIX_TIMESTAMP(created_at) created_at_epoch, create_claimed_at
             FROM payments WHERE order_id=:id ORDER BY id DESC LIMIT 1' . ($lock ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $orderId]);
        return $statement->fetch() ?: null;
    }

    public function byCode(string $orderCode, bool $lock = false): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(p.id AS CHAR) id, CAST(p.order_id AS CHAR) order_id, CAST(p.payos_order_code AS CHAR) payos_order_code,
                    p.payment_link_id, p.checkout_url, p.qr_code, CAST(p.amount AS CHAR) amount, p.status,
                    UNIX_TIMESTAMP(p.expires_at) expires_at_epoch, UNIX_TIMESTAMP(p.created_at) created_at_epoch, p.create_claimed_at
             FROM payments p WHERE p.payos_order_code=:code' . ($lock ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['code' => $orderCode]);
        return $statement->fetch() ?: null;
    }

    public function create(string $orderId, string $code, string $amount, int $expiry): string
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO payments (order_id, provider, payos_order_code, amount, expires_at, status)
             VALUES (:order_id, 'payos', :code, :amount, FROM_UNIXTIME(:expires_at), 'pending')",
        );
        $statement->execute([
            'order_id' => $orderId, 'code' => $code, 'amount' => $amount,
            'expires_at' => $expiry,
        ]);
        return (string) $this->pdo->lastInsertId();
    }

    public function claimCreate(string $id): bool
    {
        $statement = $this->pdo->prepare(
            "UPDATE payments SET create_claimed_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP
             WHERE id=:id AND status='pending' AND create_claimed_at IS NULL",
        );
        $statement->execute(['id' => $id]);
        return $statement->rowCount() === 1;
    }

    public function updateLink(string $id, string $linkId, string $checkoutUrl, string $qrCode, ?int $expiry): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE payments SET payment_link_id=:link_id, checkout_url=:url, qr_code=:qr_code,
                    expires_at=COALESCE(FROM_UNIXTIME(:expires_at), expires_at), updated_at=CURRENT_TIMESTAMP
             WHERE id=:id AND status=\'pending\' AND payment_link_id IS NULL',
        );
        $statement->execute([
            'link_id' => $linkId, 'url' => $checkoutUrl, 'qr_code' => $qrCode,
            'expires_at' => $expiry, 'id' => $id,
        ]);
    }

    public function setStatus(string $id, string $status, bool $paid = false): void
    {
        $statement = $this->pdo->prepare(
            'UPDATE payments SET status=:status, paid_at=' . ($paid ? 'CURRENT_TIMESTAMP' : 'paid_at') . ', updated_at=CURRENT_TIMESTAMP WHERE id=:id',
        );
        $statement->execute(['status' => $status, 'id' => $id]);
    }

    public function updateOrderPaid(string $orderId): void
    {
        $statement = $this->pdo->prepare(
            "UPDATE orders SET payment_status='paid', updated_at=CURRENT_TIMESTAMP WHERE id=:id AND order_status='pending' AND payment_status='unpaid'",
        );
        $statement->execute(['id' => $orderId]);
    }

    public function cancelOrderAndRestock(string $orderId, string $reason): void
    {
        $statement = $this->pdo->prepare(
            "UPDATE orders SET order_status='cancelled', cancel_reason=:reason, cancelled_at=CURRENT_TIMESTAMP,
                    updated_at=CURRENT_TIMESTAMP WHERE id=:id AND order_status='pending'",
        );
        $statement->execute(['reason' => $reason, 'id' => $orderId]);
        if ($statement->rowCount() !== 1) return;

        $history = $this->pdo->prepare(
            "INSERT INTO order_status_histories (order_id, from_status, to_status, note)
             VALUES (:id, 'pending', 'cancelled', :reason)",
        );
        $history->execute(['id' => $orderId, 'reason' => $reason]);
        $items = $this->pdo->prepare(
            'SELECT variant_id, SUM(quantity) quantity FROM order_items WHERE order_id=:id GROUP BY variant_id ORDER BY variant_id',
        );
        $items->execute(['id' => $orderId]);
        $update = $this->pdo->prepare(
            'UPDATE product_variants SET stock_quantity=stock_quantity+:quantity, updated_at=CURRENT_TIMESTAMP WHERE id=:id',
        );
        foreach ($items->fetchAll() as $item) {
            $update->execute(['quantity' => (int) $item['quantity'], 'id' => $item['variant_id']]);
        }
    }

    public function recordEvent(string $eventKey, string $hash, string $code, string $status, array $payload): bool
    {
        $statement = $this->pdo->prepare(
            "INSERT IGNORE INTO payment_webhook_events
             (provider, provider_event_key, payload_sha256, payos_order_code, signature_valid, status, payload, processed_at)
             VALUES ('payos', :event_key, :hash, :code, 1, :status, :payload, CURRENT_TIMESTAMP)",
        );
        $statement->execute([
            'event_key' => $eventKey, 'hash' => $hash, 'code' => $code, 'status' => $status,
            'payload' => json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
        ]);
        if ($statement->rowCount() === 1) return true;
        $existing = $this->pdo->prepare(
            "SELECT payos_order_code, status, payload FROM payment_webhook_events
             WHERE provider='payos' AND provider_event_key=:event_key",
        );
        $existing->execute(['event_key' => $eventKey]);
        $existingEvent = $existing->fetch();
        $existingPayload = is_array($existingEvent) ? json_decode((string) $existingEvent['payload'], true) : null;
        $samePayment = is_array($existingEvent) && is_array($existingPayload)
            && (string) $existingEvent['payos_order_code'] === $code
            && ($existingPayload['amount'] ?? null) === ($payload['amount'] ?? null)
            && ($existingPayload['paymentLinkId'] ?? null) === ($payload['paymentLinkId'] ?? null)
            && ($existingPayload['code'] ?? null) === '00'
            && ($payload['code'] ?? null) === '00';
        if (!$samePayment) {
            throw new \App\Core\Exception\ApiException(409, 'PAYMENT_EVENT_CONFLICT', 'Mã giao dịch thanh toán đã được dùng với dữ liệu khác.');
        }
        return false;
    }

    public function paymentData(string $orderId): array
    {
        $attempts = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id, CAST(payos_order_code AS CHAR) reference,
                    CAST(amount AS CHAR) amount,
                    status, expires_at, checkout_url, qr_code, created_at
             FROM payments WHERE order_id=:id ORDER BY id DESC',
        );
        $attempts->execute(['id' => $orderId]);
        $events = $this->pdo->prepare(
            'SELECT CAST(e.id AS CHAR) id, e.status event_status, e.provider_event_key provider_transaction_id,
                    CAST(p.amount AS CHAR) amount, e.created_at
             FROM payment_webhook_events e LEFT JOIN payments p ON p.payos_order_code=e.payos_order_code
             WHERE e.payos_order_code IN (SELECT payos_order_code FROM payments WHERE order_id=:id)
             ORDER BY e.created_at, e.id',
        );
        $events->execute(['id' => $orderId]);
        $order = $this->order($orderId);
        $attemptRows = $attempts->fetchAll();
        foreach ($attemptRows as &$row) {
            $row['expires_at'] = $row['expires_at'] === null ? null : $this->formatDate((string) $row['expires_at']);
            $row['created_at'] = $this->formatDate((string) $row['created_at']);
        }
        unset($row);
        $eventRows = $events->fetchAll();
        foreach ($eventRows as &$row) $row['created_at'] = $this->formatDate((string) $row['created_at']);
        unset($row);
        return [
            'id' => (string) $order['id'], 'order_id' => (string) $order['id'],
            'order_status' => $order['order_status'], 'payment_method' => $order['payment_method'],
            'payment_status' => $order['payment_status'],
            'attempts' => $attemptRows, 'events' => $eventRows,
        ];
    }

    public function presentAttempt(array $attempt): array
    {
        return [
            'id' => (string) $attempt['id'],
            'reference' => (string) $attempt['payos_order_code'],
            'amount' => (string) $attempt['amount'],
            'status' => $attempt['status'],
            'expires_at' => $attempt['expires_at_epoch'] === null
                ? null : $this->formatEpoch((int) $attempt['expires_at_epoch']),
            'checkout_url' => $attempt['checkout_url'],
            'qr_code' => $attempt['qr_code'],
            'created_at' => $this->formatEpoch((int) $attempt['created_at_epoch']),
        ];
    }

    private function formatDate(string $databaseDate): string
    {
        return (new \DateTimeImmutable($databaseDate, new \DateTimeZone('Asia/Ho_Chi_Minh')))->format(DATE_ATOM);
    }

    private function formatEpoch(int $epoch): string
    {
        return (new \DateTimeImmutable('@' . $epoch))
            ->setTimezone(new \DateTimeZone('Asia/Ho_Chi_Minh'))
            ->format(DATE_ATOM);
    }

    public function expiredCodes(int $now, int $limit): array
    {
        $statement = $this->pdo->prepare(
            "SELECT CAST(p.order_id AS CHAR) order_id, CAST(p.payos_order_code AS CHAR) payos_order_code
             FROM payments p INNER JOIN orders o ON o.id=p.order_id
             WHERE p.status='pending' AND p.expires_at IS NOT NULL AND p.expires_at<=FROM_UNIXTIME(:now)
               AND o.order_status='pending' AND o.payment_status='unpaid'
             ORDER BY p.expires_at, p.id LIMIT :limit",
        );
        $statement->bindValue(':now', $now, PDO::PARAM_INT);
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->execute();
        return $statement->fetchAll();
    }
}
