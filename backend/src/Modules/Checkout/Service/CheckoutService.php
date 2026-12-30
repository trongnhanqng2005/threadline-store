<?php

declare(strict_types=1);

namespace App\Modules\Checkout\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Core\Validation\CharacterLength;
use App\Modules\Checkout\Repository\CheckoutRepository;
use App\Modules\Payment\Service\PaymentService;

final readonly class CheckoutService
{
    private const ORDER_STATUSES = ['pending', 'preparing', 'cancel_requested', 'shipping', 'delivered', 'cancelled'];

    public function __construct(private CheckoutRepository $repository, private string $quoteSecret, private ?PaymentService $payments = null)
    {
        if (strlen($quoteSecret) < 32) {
            throw new \RuntimeException('Checkout quote secret must contain at least 32 bytes.');
        }
    }

    public function preview(string $userId, array $input): array
    {
        $this->rejectUnknown($input, ['address_id']);
        $addressId = $this->id($input['address_id'] ?? null, 'address_id');
        return $this->repository->transaction(function () use ($userId, $addressId): array {
            $data = $this->checkoutData($userId, $addressId);
            return $this->previewPayload($data);
        });
    }

    public function createOrder(string $userId, array $input): array
    {
        $this->rejectUnknown($input, ['address_id', 'quote_token', 'customer_note', 'payment_method']);
        $addressId = $this->id($input['address_id'] ?? null, 'address_id');
        $quoteToken = $input['quote_token'] ?? null;
        $note = $input['customer_note'] ?? null;
        $paymentMethod = $input['payment_method'] ?? 'cod';
        $errors = [];
        if (!is_string($paymentMethod) || !in_array($paymentMethod, ['cod', 'payos'], true)) {
            $errors['payment_method'][] = 'payment_method không hợp lệ.';
        }
        if ($paymentMethod === 'payos' && $this->payments === null) {
            throw new ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
        }
        if (!is_string($quoteToken) || preg_match('/^[a-f0-9]{64}$/', $quoteToken) !== 1) {
            $errors['quote_token'][] = 'quote_token là bắt buộc và không hợp lệ.';
        }
        if ($note !== null && (!is_string($note) || strlen($note) > 2000)) {
            $errors['customer_note'][] = 'customer_note phải là chuỗi tối đa 2000 byte.';
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }

        $order = $this->repository->transaction(function () use ($userId, $addressId, $quoteToken, $note, $paymentMethod): array {
            $data = $this->checkoutData($userId, $addressId, true);
            $current = $this->quoteToken($data);
            if (!hash_equals($current, $quoteToken)) {
                throw new ApiException(409, 'CHECKOUT_CHANGED', 'Thông tin checkout đã thay đổi. Vui lòng xem lại báo giá.', [
                    'quote_token' => $current,
                    'subtotal_amount' => $data['subtotal_amount'],
                    'shipping_fee' => $data['shipping_fee'],
                    'total_amount' => $data['total_amount'],
                ]);
            }
            if ($paymentMethod === 'payos' && !\App\Modules\Payment\Service\PaymentRules::isIntegerVndAmount($data['total_amount'])) {
                throw new ValidationException(['payment_method' => ['Tổng tiền PayOS phải là số nguyên đồng Việt Nam.']]);
            }
            $orderId = $this->repository->createOrder(
                $userId,
                $data['address'],
                $data['items'],
                $data + ['cart_id' => $data['cart']['id']],
                $note,
                $paymentMethod,
            );
            return $this->serializeOrder($this->repository->order($orderId, $userId) ?? []);
        });
        if ($paymentMethod === 'payos') {
            $order['payment'] = $this->payments->start((string) $order['id']);
        }
        return $order;
    }

    public function listOrders(string $userId, array $query): array
    {
        $page = $this->integerQuery($query, 'page', 1, PHP_INT_MAX, 1);
        $limit = $this->integerQuery($query, 'limit', 1, 100, 20);
        if ($page - 1 > intdiv(PHP_INT_MAX, $limit)) {
            throw new ValidationException(['page' => ['page nằm ngoài phạm vi hỗ trợ.']]);
        }
        $status = $query['order_status'] ?? null;
        if ($status !== null && (!is_string($status) || !in_array($status, self::ORDER_STATUSES, true))) {
            throw new ValidationException(['order_status' => ['order_status không hợp lệ.']]);
        }
        $from = $this->dateFilter($query, 'from');
        $to = $this->dateFilter($query, 'to', true);
        if ($from !== null && $to !== null && $from > $to) {
            throw new ValidationException(['from' => ['from phải nhỏ hơn hoặc bằng to.']]);
        }
        $result = $this->repository->orderList($userId, $limit, ($page - 1) * $limit, $status, $from, $to);
        return [
            'data' => array_map(fn (array $row): array => $this->serializeOrderSummary($row), $result['rows']),
            'meta' => [
                'page' => $page,
                'limit' => $limit,
                'total' => $result['total'],
                'total_pages' => $result['total'] === 0 ? 0 : (int) ceil($result['total'] / $limit),
            ],
        ];
    }

    public function getOrder(string $userId, string $orderId): array
    {
        $order = $this->ownedOrder($userId, $orderId);
        return $this->serializeOrder($order);
    }

    public function statusHistory(string $userId, string $orderId): array
    {
        $this->ownedOrder($userId, $orderId);
        return array_map(fn (array $row): array => [
            'id' => (string) $row['id'],
            'from_status' => $row['from_status'],
            'to_status' => $row['to_status'],
            'changed_by_user_id' => $row['changed_by_user_id'] === null ? null : (string) $row['changed_by_user_id'],
            'note' => $row['note'],
            'created_at' => $this->formatTimestamp($row['created_at_epoch']),
        ], $this->repository->statusHistory($orderId));
    }

    public function requestCancellation(string $userId, string $orderId, array $input): array
    {
        $this->rejectUnknown($input, ['cancel_reason']);
        $reason = $input['cancel_reason'] ?? null;
        $reasonLength = is_string($reason) ? CharacterLength::of(trim($reason)) : null;
        if (!is_string($reason) || trim($reason) === '' || $reasonLength === null || $reasonLength > 255) {
            throw new ValidationException(['cancel_reason' => ['cancel_reason là bắt buộc, tối đa 255 ký tự.']]);
        }
        $result = $this->repository->transaction(
            fn (): ?array => $this->repository->requestCancellation($orderId, $userId, trim($reason)),
        );
        if ($result === null) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        }
        if (!$result['changed'] || !CheckoutRules::canRequestCancellation($result['from_status'])) {
            throw new ApiException(409, 'INVALID_STATE_TRANSITION', 'Chỉ có thể yêu cầu hủy đơn đang chờ xác nhận.');
        }
        $order = $result['order'];
        return [
            'id' => (string) $order['id'],
            'order_status' => $order['order_status'],
            'cancel_reason' => $order['cancel_reason'],
        ];
    }

    private function checkoutData(string $userId, string $addressId, bool $lockVariants = false): array
    {
        $address = $this->repository->address($addressId, $userId);
        if ($address === null) {
            throw new ApiException(404, 'ADDRESS_NOT_FOUND', 'Không tìm thấy địa chỉ giao hàng.');
        }
        $cart = $this->repository->cart($userId, true);
        $items = $this->repository->cartItems($cart['id'], $lockVariants);
        if ($items === []) {
            throw new ApiException(409, 'CART_EMPTY', 'Giỏ hàng đang trống.');
        }
        $subtotal = '0.00';
        foreach ($items as &$item) {
            if (!(bool) $item['is_active'] || $item['product_status'] !== 'active') {
                throw new ApiException(409, 'VARIANT_UNAVAILABLE', 'Một sản phẩm trong giỏ hàng không còn kinh doanh.', [
                    'variant_id' => (string) $item['variant_id'],
                    'reason' => 'unavailable',
                ]);
            }
            if ((int) $item['quantity'] > (int) $item['stock_quantity']) {
                throw new ApiException(409, 'OUT_OF_STOCK', 'Biến thể không đủ tồn kho.', [
                    'variant_id' => (string) $item['variant_id'],
                    'available_quantity' => (int) $item['stock_quantity'],
                ]);
            }
            $item['line_total'] = CheckoutRules::multiplyMoney($item['price'], (int) $item['quantity']);
            $subtotal = CheckoutRules::addMoney($subtotal, $item['line_total']);
        }
        unset($item);
        $shipping = $this->repository->shippingFee($lockVariants);
        $total = CheckoutRules::addMoney($subtotal, $shipping);
        return [
            'cart' => $cart,
            'address' => $address,
            'address_id' => $addressId,
            'items' => $items,
            'subtotal_amount' => $subtotal,
            'discount_amount' => '0.00',
            'shipping_fee' => $shipping,
            'total_amount' => $total,
        ];
    }

    private function previewPayload(array $data): array
    {
        return [
            'items' => array_map(static fn (array $item): array => [
                'variant_id' => (string) $item['variant_id'],
                'quantity' => (int) $item['quantity'],
                'unit_price' => $item['price'],
                'line_total' => $item['line_total'],
            ], $data['items']),
            'subtotal_amount' => $data['subtotal_amount'],
            'discount_amount' => '0.00',
            'shipping_fee' => $data['shipping_fee'],
            'total_amount' => $data['total_amount'],
            'payment_method' => 'cod',
            'quote_token' => $this->quoteToken($data),
        ];
    }

    private function quoteToken(array $data): string
    {
        $lines = array_map(static fn (array $item): array => [
            (string) $item['variant_id'],
            (int) $item['quantity'],
            $item['price'],
        ], $data['items']);
        $payload = json_encode(
            [$data['address_id'], $lines, $data['shipping_fee']],
            JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES,
        );
        return hash_hmac('sha256', $payload, $this->quoteSecret);
    }

    private function ownedOrder(string $userId, string $orderId): array
    {
        if (preg_match('/^[1-9][0-9]*$/', $orderId) !== 1 || ($order = $this->repository->order($orderId, $userId)) === null) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        }
        return $order;
    }

    private function serializeOrder(array $order): array
    {
        $result = $this->serializeOrderSummary($order);
        foreach ([
            'payment_method', 'recipient_name', 'recipient_phone', 'shipping_address',
            'subtotal_amount', 'discount_amount', 'shipping_fee', 'customer_note', 'cancel_reason',
        ] as $field) {
            if (array_key_exists($field, $order)) {
                $result[$field] = $order[$field];
            }
        }
        if (isset($order['items'])) {
            $result['items'] = array_map(static fn (array $item): array => [
                'id' => (string) $item['id'],
                'variant_id' => (string) $item['variant_id'],
                'product_name' => $item['product_name'],
                'variant_sku' => $item['variant_sku'],
                'color_name' => $item['color_name'],
                'size_name' => $item['size_name'],
                'unit_price' => $item['unit_price'],
                'quantity' => (int) $item['quantity'],
            ], $order['items']);
        }
        if (isset($order['status_history'])) {
            $result['status_history'] = $this->statusHistoryRows($order['status_history']);
        }
        return $result;
    }

    private function serializeOrderSummary(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'order_code' => $row['order_code'],
            'order_status' => $row['order_status'],
            'payment_method' => $row['payment_method'],
            'payment_status' => $row['payment_status'],
            'total_amount' => $row['total_amount'],
            'created_at' => $this->formatTimestamp($row['created_at_epoch']),
        ];
    }

    private function statusHistoryRows(array $rows): array
    {
        return array_map(fn (array $row): array => [
            'id' => (string) $row['id'],
            'from_status' => $row['from_status'],
            'to_status' => $row['to_status'],
            'changed_by_user_id' => $row['changed_by_user_id'] === null ? null : (string) $row['changed_by_user_id'],
            'note' => $row['note'],
            'created_at' => $this->formatTimestamp($row['created_at_epoch']),
        ], $rows);
    }

    private function formatTimestamp(string|int $epoch): string
    {
        return (new \DateTimeImmutable('@' . $epoch))
            ->setTimezone(new \DateTimeZone('Asia/Ho_Chi_Minh'))
            ->format(DATE_ATOM);
    }

    private function id(mixed $value, string $field): string
    {
        if (!is_string($value) || preg_match('/^[1-9][0-9]*$/', $value) !== 1) {
            throw new ValidationException([$field => ["$field phải là ID hợp lệ."]]);
        }
        return $value;
    }

    private function integerQuery(array $query, string $field, int $min, int $max, int $default): int
    {
        if (!array_key_exists($field, $query)) {
            return $default;
        }
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[0-9]+$/', $value) !== 1
            || strlen(ltrim($value, '0') ?: '0') > strlen((string) $max)
            || (int) $value < $min || (int) $value > $max) {
            throw new ValidationException([$field => ["$field nằm ngoài phạm vi hỗ trợ."]]);
        }
        return (int) $value;
    }

    private function dateFilter(array $query, string $field, bool $endOfDay = false): ?string
    {
        if (!isset($query[$field])) {
            return null;
        }
        $value = $query[$field];
        $date = is_string($value) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
        if (!$date || $date->format('Y-m-d') !== $value) {
            throw new ValidationException([$field => ["$field phải có định dạng YYYY-MM-DD."]]);
        }
        return $date->format('Y-m-d') . ($endOfDay ? ' 23:59:59' : ' 00:00:00');
    }

    private function rejectUnknown(array $input, array $allowed): void
    {
        $errors = [];
        foreach (array_diff(array_keys($input), $allowed) as $field) {
            $errors[$field][] = "$field không được hỗ trợ.";
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }
    }
}
