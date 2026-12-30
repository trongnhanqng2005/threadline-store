<?php

declare(strict_types=1);

namespace App\Modules\Admin\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Modules\Admin\Repository\AdminOrderRepository;

final readonly class AdminOrderService
{
    private const STATUSES = ['pending', 'preparing', 'cancel_requested', 'shipping', 'delivered', 'cancelled'];

    public function __construct(private AdminOrderRepository $orders)
    {
    }

    public function list(array $query): array
    {
        $filters = [
            'q' => $query['q'] ?? null,
            'order_status' => $query['order_status'] ?? null,
            'payment_status' => $query['payment_status'] ?? null,
            'from' => $query['from'] ?? null,
            'to' => $query['to'] ?? null,
        ];
        $errors = [];
        foreach (['q', 'order_status', 'payment_status', 'from', 'to'] as $field) {
            if ($filters[$field] !== null && !is_string($filters[$field])) $errors[$field][] = "$field không hợp lệ.";
        }
        if (is_string($filters['order_status']) && !in_array($filters['order_status'], self::STATUSES, true)) {
            $errors['order_status'][] = 'order_status không hợp lệ.';
        }
        if (is_string($filters['payment_status']) && !in_array($filters['payment_status'], ['unpaid', 'paid'], true)) {
            $errors['payment_status'][] = 'payment_status không hợp lệ.';
        }
        foreach (['from', 'to'] as $field) {
            if ($filters[$field] !== null && (!is_string($filters[$field]) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $filters[$field]))) {
                $errors[$field][] = "$field phải có định dạng YYYY-MM-DD.";
            }
        }
        if ($errors !== []) throw new ValidationException($errors);
        $page = $this->integer($query['page'] ?? '1', 'page', 1, PHP_INT_MAX);
        $limit = $this->integer($query['limit'] ?? '20', 'limit', 1, 100);
        if ($filters['from'] !== null && $filters['to'] !== null && $filters['from'] > $filters['to']) {
            throw new ValidationException(['from' => ['from phải nhỏ hơn hoặc bằng to.']]);
        }
        $result = $this->orders->list($filters, $limit, ($page - 1) * $limit);
        return [
            'data' => array_map(static fn (array $row): array => [
                'id' => (string) $row['id'],
                'order_code' => $row['order_code'],
                'order_status' => $row['order_status'],
                'payment_status' => $row['payment_status'],
                'total_amount' => $row['total_amount'],
                'created_at' => self::timestamp($row['created_at_epoch']),
            ], $result['rows']),
            'meta' => ['page' => $page, 'limit' => $limit, 'total' => $result['total'],
                'total_pages' => $result['total'] === 0 ? 0 : (int) ceil($result['total'] / $limit)],
        ];
    }

    public function detail(string $id): array
    {
        $order = $this->orders->detail($this->id($id));
        if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        return $this->serialize($order);
    }

    public function changeStatus(string $id, string $actor, array $input): array
    {
        if (array_diff(array_keys($input), ['order_status', 'note']) !== []) {
            throw new ValidationException(['request' => ['Request có field không được hỗ trợ.']]);
        }
        $target = $input['order_status'] ?? null;
        if (!is_string($target) || !in_array($target, self::STATUSES, true)) {
            throw new ValidationException(['order_status' => ['order_status không hợp lệ.']]);
        }
        return $this->orders->transaction(function () use ($id, $actor, $input, $target): array {
            $order = $this->orders->detail($this->id($id), true);
            if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
            if ($order['payment_method'] === 'payos' && $order['payment_status'] !== 'paid'
                && in_array($target, ['preparing', 'shipping', 'delivered'], true)) {
                throw new ApiException(409, 'PAYMENT_REQUIRED', 'Chỉ đơn PayOS đã thanh toán mới được chuyển sang xử lý.');
            }
            $from = (string) $order['order_status'];
            $note = isset($input['note']) && is_string($input['note']) ? trim($input['note']) : null;
            if (array_key_exists('note', $input) && (!is_string($input['note']) || \App\Core\Validation\CharacterLength::of($note ?? '') > 255)) {
                throw new ValidationException(['note' => ['note tối đa 255 ký tự.']]);
            }
            if ($from === 'cancel_requested' && $target === 'cancelled') {
                OrderRules::cancellationSource($order['status_history']);
                $this->orders->restock($id);
                $this->orders->updateStatus($id, $from, $target, $actor, $note);
            } elseif ($from === 'cancel_requested' && $target === OrderRules::cancellationSource($order['status_history'])) {
                $note = OrderRules::rejectionNote($input['note'] ?? null);
                $this->orders->updateStatus($id, $from, $target, $actor, $note);
            } elseif (OrderRules::nextDeliveryStatus($from) === $target) {
                $this->orders->updateStatus($id, $from, $target, $actor, $note);
            } else {
                throw new ApiException(409, 'INVALID_STATE_TRANSITION', 'Trạng thái đơn hàng đã thay đổi hoặc không được hỗ trợ.');
            }
            $updated = $this->orders->detail($id);
            return ['id' => $id, 'from_status' => $from, 'order_status' => $target,
                'changed_by_user_id' => $actor, 'note' => $note, 'created_at' => self::timestamp(time())];
        });
    }

    public function markCodPaid(string $id): array
    {
        return $this->orders->transaction(function () use ($id): array {
            $order = $this->orders->detail($this->id($id), true);
            if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
            if ($order['payment_method'] !== 'cod') {
                throw new ApiException(409, 'PAYMENT_METHOD_MISMATCH', 'Nhân viên chỉ được xác nhận khoản thu COD.');
            }
            OrderRules::assertCodEligible((string) $order['order_status'], (string) $order['payment_status']);
            $this->orders->markCodPaid($id);
            return ['id' => $id, 'payment_method' => $order['payment_method'], 'payment_status' => 'paid'];
        });
    }

    private function serialize(array $order): array
    {
        foreach (['id', 'user_id'] as $key) $order[$key] = (string) $order[$key];
        $order['created_at'] = self::timestamp($order['created_at_epoch']);
        unset($order['created_at_epoch']);
        foreach ($order['status_history'] as &$event) {
            $event['created_at'] = self::timestamp($event['created_at_epoch']);
            unset($event['created_at_epoch']);
        }
        return $order;
    }

    private function integer(mixed $value, string $field, int $minimum, int $maximum): int
    {
        if (!is_string($value) || !ctype_digit($value) || (float) $value < $minimum || (float) $value > $maximum) {
            throw new ValidationException([$field => ["$field nằm ngoài phạm vi hỗ trợ."]]);
        }
        return (int) $value;
    }

    private function id(string $id): string
    {
        if (preg_match('/^[1-9][0-9]*$/', $id) !== 1) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        return $id;
    }

    private static function timestamp(string|int $epoch): string
    {
        return (new \DateTimeImmutable('@' . $epoch))->setTimezone(new \DateTimeZone('Asia/Ho_Chi_Minh'))->format(DATE_ATOM);
    }
}
