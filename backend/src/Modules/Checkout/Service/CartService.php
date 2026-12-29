<?php

declare(strict_types=1);

namespace App\Modules\Checkout\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Modules\Checkout\Repository\CheckoutRepository;

final readonly class CartService
{
    public function __construct(private CheckoutRepository $repository)
    {
    }

    public function get(string $userId): array
    {
        return $this->serializeCart($this->repository->cart($userId));
    }

    public function add(string $userId, array $input): array
    {
        $this->rejectUnknown($input, ['variant_id', 'quantity']);
        $variantId = $this->id($input['variant_id'] ?? null, 'variant_id');
        $quantity = $this->quantity($input['quantity'] ?? null);
        return $this->repository->transaction(function () use ($userId, $variantId, $quantity): array {
            $cart = $this->repository->cart($userId, true);
            $variant = $this->availableVariant($variantId, true);
            $existingQuantity = 0;
            foreach ($cart['items'] as $item) {
                if ((string) $item['variant_id'] === $variantId) {
                    $existingQuantity = (int) $item['quantity'];
                    break;
                }
            }
            if ($existingQuantity + $quantity > 1000) {
                throw new ApiException(409, 'CART_QUANTITY_LIMIT', 'Số lượng sản phẩm trong giỏ hàng vượt giới hạn.');
            }
            $this->assertStock($variantId, $existingQuantity + $quantity, (int) $variant['stock_quantity']);
            $this->repository->addCartItem($cart['id'], $variantId, $quantity);
            return $this->findCartItem($this->repository->cart($userId), $variantId);
        });
    }

    public function update(string $userId, string $itemId, array $input): array
    {
        $this->rejectUnknown($input, ['quantity']);
        $itemId = $this->id($itemId, 'item_id');
        $quantity = $this->quantity($input['quantity'] ?? null);
        return $this->repository->transaction(function () use ($userId, $itemId, $quantity): array {
            $cart = $this->repository->cart($userId, true);
            $item = $this->findItemById($cart['items'], $itemId);
            $variant = $this->availableVariant((string) $item['variant_id'], true);
            $this->assertStock((string) $item['variant_id'], $quantity, (int) $variant['stock_quantity']);
            if (!$this->repository->setCartItemQuantity($itemId, $cart['id'], $quantity)) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm trong giỏ hàng.');
            }
            return $this->findCartItem($this->repository->cart($userId), (string) $item['variant_id']);
        });
    }

    public function delete(string $userId, string $itemId): array
    {
        $itemId = $this->id($itemId, 'item_id');
        return $this->repository->transaction(function () use ($userId, $itemId): array {
            $cart = $this->repository->cart($userId, true);
            if (!$this->repository->deleteCartItem($itemId, $cart['id'])) {
                throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm trong giỏ hàng.');
            }
            return ['deleted' => true];
        });
    }

    public function sync(string $userId, array $input): array
    {
        $this->rejectUnknown($input, ['items', 'idempotency_key']);
        $operationKey = $input['idempotency_key'] ?? null;
        if ($operationKey !== null && (
            !is_string($operationKey)
            || preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $operationKey) !== 1
        )) {
            throw new ValidationException(['idempotency_key' => ['idempotency_key phải là UUID hợp lệ.']]);
        }
        $operationKey = is_string($operationKey) ? strtolower($operationKey) : null;
        $rawItems = $input['items'] ?? null;
        if (!is_array($rawItems) || !array_is_list($rawItems)) {
            throw new ValidationException(['items' => ['items phải là danh sách.']]);
        }
        $guest = [];
        $errors = [];
        foreach ($rawItems as $index => $item) {
            if (!is_array($item)) {
                $errors['items'][$index][] = 'Mỗi dòng phải là object.';
                continue;
            }
            try {
                $variantId = $this->id($item['variant_id'] ?? null, 'variant_id');
                $quantity = $this->quantity($item['quantity'] ?? null);
                $guest[$variantId] = ($guest[$variantId] ?? 0) + $quantity;
            } catch (ValidationException $exception) {
                foreach ($exception->fields as $field => $messages) {
                    $errors['items'][$index][$field] = $messages;
                }
            }
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }

        ksort($guest, SORT_STRING);
        $fingerprint = hash('sha256', json_encode($guest, JSON_THROW_ON_ERROR));
        return $this->repository->transaction(function () use ($userId, $guest, $operationKey, $fingerprint): array {
            $cart = $this->repository->cart($userId, true);
            if ($operationKey !== null) {
                $receipt = $this->repository->cartSyncReceipt($cart['id'], $operationKey);
                if ($receipt !== null) {
                    if (!hash_equals($receipt, $fingerprint)) {
                        throw new ApiException(409, 'IDEMPOTENCY_KEY_REUSED', 'Khóa đồng bộ đã được dùng cho nội dung khác.');
                    }
                    $result = $this->serializeCart($this->repository->cart($userId));
                    $result['warnings'] = [];
                    return $result;
                }
            }
            $existing = [];
            foreach ($cart['items'] as $item) {
                $existing[(string) $item['variant_id']] = (int) $item['quantity'];
            }
            $this->repository->lockVariants(array_map('strval', array_keys($guest)));
            $conflicts = [];
            $merged = [];
            foreach ($guest as $variantId => $quantity) {
                $variant = $this->repository->findVariant((string) $variantId, true);
                $total = ($existing[$variantId] ?? 0) + $quantity;
                if ($variant === null || !(bool) $variant['is_active'] || $variant['product_status'] !== 'active') {
                    $conflicts[] = ['variant_id' => (string) $variantId, 'reason' => 'unavailable'];
                } elseif ($total > (int) $variant['stock_quantity']) {
                    $conflicts[] = [
                        'variant_id' => (string) $variantId,
                        'reason' => 'insufficient_stock',
                        'available_quantity' => (int) $variant['stock_quantity'],
                    ];
                } elseif ($total > 1000) {
                    $conflicts[] = ['variant_id' => (string) $variantId, 'reason' => 'quantity_limit'];
                } else {
                    $merged[$variantId] = $total;
                }
            }
            if ($conflicts !== []) {
                throw new ApiException(409, 'OUT_OF_STOCK', 'Không thể đồng bộ một số sản phẩm trong giỏ hàng.', ['items' => $conflicts]);
            }
            if ($operationKey !== null) {
                $this->repository->recordCartSync($cart['id'], $operationKey, $fingerprint);
            }
            foreach ($merged as $variantId => $quantity) {
                $this->repository->upsertCartItem($cart['id'], (string) $variantId, $quantity);
            }
            $result = $this->serializeCart($this->repository->cart($userId));
            $result['warnings'] = [];
            return $result;
        });
    }

    private function serializeCart(array $cart): array
    {
        return [
            'id' => $cart['id'],
            'items' => array_map(static fn (array $item): array => [
                'id' => (string) $item['id'],
                'variant_id' => (string) $item['variant_id'],
                'quantity' => (int) $item['quantity'],
                'product' => [
                    'id' => (string) $item['product_id'],
                    'name' => $item['product_name'],
                    'image_url' => $item['image_url'],
                ],
                'variant' => [
                    'sku' => $item['sku'],
                    'color_name' => $item['color_name'],
                    'size_name' => $item['size_name'],
                    'price' => $item['price'],
                    'stock_quantity' => (int) $item['stock_quantity'],
                    'is_active' => (bool) $item['is_active'] && $item['product_status'] === 'active',
                ],
            ], $cart['items']),
        ];
    }

    private function availableVariant(string $variantId, bool $lock = false): array
    {
        $variant = $this->repository->findVariant($variantId, $lock);
        if ($variant === null || !(bool) $variant['is_active'] || $variant['product_status'] !== 'active') {
            throw new ApiException(404, 'VARIANT_NOT_FOUND', 'Không tìm thấy biến thể đang kinh doanh.');
        }
        return $variant;
    }

    private function assertStock(string $variantId, int $quantity, int $stock): void
    {
        if ($quantity > $stock) {
            throw new ApiException(409, 'OUT_OF_STOCK', 'Biến thể không đủ tồn kho.', [
                'variant_id' => $variantId,
                'available_quantity' => $stock,
            ]);
        }
    }

    private function findCartItem(array $cart, string $variantId): array
    {
        foreach ($cart['items'] as $item) {
            if ((string) $item['variant_id'] === $variantId) {
                return [
                    'id' => (string) $item['id'],
                    'variant_id' => $variantId,
                    'quantity' => (int) $item['quantity'],
                ];
            }
        }
        throw new \LogicException('Updated cart item was not found.');
    }

    private function findItemById(array $items, string $itemId): array
    {
        foreach ($items as $item) {
            if ((string) $item['id'] === $itemId) {
                return $item;
            }
        }
        throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm trong giỏ hàng.');
    }

    private function id(mixed $value, string $field): string
    {
        if (!is_string($value) || preg_match('/^[1-9][0-9]*$/', $value) !== 1) {
            throw new ValidationException([$field => ["$field phải là ID hợp lệ."]]);
        }
        return $value;
    }

    private function quantity(mixed $value): int
    {
        if (!CheckoutRules::isValidQuantity($value)) {
            throw new ValidationException(['quantity' => ['quantity phải là số nguyên từ 1 đến 1000.']]);
        }
        return $value;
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
