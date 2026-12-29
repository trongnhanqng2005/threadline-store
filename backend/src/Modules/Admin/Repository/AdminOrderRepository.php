<?php

declare(strict_types=1);

namespace App\Modules\Admin\Repository;

use PDO;

final readonly class AdminOrderRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function transaction(callable $action): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $value = $action();
            $this->pdo->commit();
            return $value;
        } catch (\Throwable $error) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $error;
        }
    }

    public function list(array $filters, int $limit, int $offset): array
    {
        $where = [];
        $params = [];
        if ($filters['q'] !== null) {
            $where[] = '(o.order_code LIKE :q_order_code OR u.email LIKE :q_email OR o.recipient_phone LIKE :q_phone)';
            $search = '%' . strtr($filters['q'], ['%' => '\\%', '_' => '\\_']) . '%';
            $params['q_order_code'] = $search;
            $params['q_email'] = $search;
            $params['q_phone'] = $search;
        }
        foreach (['order_status', 'payment_status'] as $field) {
            if ($filters[$field] !== null) {
                $where[] = "o.$field = :$field";
                $params[$field] = $filters[$field];
            }
        }
        if ($filters['from'] !== null) {
            $where[] = 'o.created_at >= :from_date';
            $params['from_date'] = $filters['from'] . ' 00:00:00';
        }
        if ($filters['to'] !== null) {
            $where[] = 'o.created_at <= :to_date';
            $params['to_date'] = $filters['to'] . ' 23:59:59';
        }
        $clause = $where === [] ? '1=1' : implode(' AND ', $where);
        $count = $this->pdo->prepare("SELECT COUNT(*) FROM orders o INNER JOIN users u ON u.id=o.user_id WHERE $clause");
        $count->execute($params);
        $query = $this->pdo->prepare(
            "SELECT CAST(o.id AS CHAR) id, o.order_code, o.order_status, o.payment_status,
                    CAST(o.total_amount AS CHAR) total_amount, UNIX_TIMESTAMP(o.created_at) created_at_epoch
             FROM orders o INNER JOIN users u ON u.id=o.user_id WHERE $clause
             ORDER BY o.created_at DESC, o.id DESC LIMIT :limit OFFSET :offset",
        );
        foreach ($params as $name => $value) {
            $query->bindValue(':' . $name, $value);
        }
        $query->bindValue(':limit', $limit, PDO::PARAM_INT);
        $query->bindValue(':offset', $offset, PDO::PARAM_INT);
        $query->execute();
        return ['rows' => $query->fetchAll(), 'total' => (int) $count->fetchColumn()];
    }

    public function detail(string $id, bool $lock = false): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id, order_code, CAST(user_id AS CHAR) user_id, coupon_id, coupon_code,
                    recipient_name, recipient_phone, shipping_address, CAST(subtotal_amount AS CHAR) subtotal_amount,
                    CAST(discount_amount AS CHAR) discount_amount, CAST(shipping_fee AS CHAR) shipping_fee,
                    CAST(total_amount AS CHAR) total_amount, order_status, payment_method, payment_status,
                    cancel_reason, UNIX_TIMESTAMP(created_at) created_at_epoch
             FROM orders WHERE id=:id' . ($lock ? ' FOR UPDATE' : ''),
        );
        $statement->execute(['id' => $id]);
        $order = $statement->fetch();
        if (!$order) return null;
        $items = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id, CAST(variant_id AS CHAR) variant_id, product_name, variant_sku,
                    color_name, size_name, CAST(unit_price AS CHAR) unit_price, quantity
             FROM order_items WHERE order_id=:id ORDER BY id',
        );
        $items->execute(['id' => $id]);
        $history = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id, from_status, to_status, CAST(changed_by_user_id AS CHAR) changed_by_user_id,
                    note, UNIX_TIMESTAMP(created_at) created_at_epoch
             FROM order_status_histories WHERE order_id=:id ORDER BY created_at, order_status_histories.id',
        );
        $history->execute(['id' => $id]);
        $order['items'] = $items->fetchAll();
        $order['status_history'] = $history->fetchAll();
        return $order;
    }

    public function updateStatus(string $id, string $from, string $to, string $actor, ?string $note): void
    {
        $timestamp = match ($to) {
            'delivered' => ', delivered_at=CURRENT_TIMESTAMP',
            'cancelled' => ', cancelled_at=CURRENT_TIMESTAMP',
            default => '',
        };
        $update = $this->pdo->prepare(
            "UPDATE orders SET order_status=:to_status, updated_at=CURRENT_TIMESTAMP $timestamp
             WHERE id=:id AND order_status=:from_status",
        );
        $update->execute(['to_status' => $to, 'id' => $id, 'from_status' => $from]);
        if ($update->rowCount() !== 1) throw new \RuntimeException('Order state changed while locked.');
        $history = $this->pdo->prepare(
            'INSERT INTO order_status_histories (order_id, changed_by_user_id, from_status, to_status, note)
             VALUES (:id, :actor, :from_status, :to_status, :note)',
        );
        $history->execute(['id' => $id, 'actor' => $actor, 'from_status' => $from, 'to_status' => $to, 'note' => $note]);
    }

    public function restock(string $orderId): void
    {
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

    public function markCodPaid(string $id): void
    {
        $update = $this->pdo->prepare(
            "UPDATE orders SET payment_status='paid', updated_at=CURRENT_TIMESTAMP WHERE id=:id AND payment_status='unpaid'",
        );
        $update->execute(['id' => $id]);
        if ($update->rowCount() !== 1) throw new \RuntimeException('Payment state changed while locked.');
    }
}
