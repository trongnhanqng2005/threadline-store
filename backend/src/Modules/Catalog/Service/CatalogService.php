<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Service;

use App\Core\Exception\ValidationException;
use App\Modules\Catalog\Repository\CatalogRepository;

final class CatalogService
{
    private const PUBLIC_SETTING_KEYS = [
        'store_name',
        'store_address',
        'store_phone',
        'store_email',
        'shipping_flat_fee',
        'return_policy',
    ];

    public function __construct(private readonly CatalogRepository $repository)
    {
    }

    public function categories(array $query): array
    {
        $errors = [];
        $parentId = $this->optionalPositiveInteger($query, 'parent_id', $errors);
        $tree = $this->optionalBoolean($query, 'tree', $errors) ?? false;
        $this->throwIfInvalid($errors);

        $rows = $this->repository->findCategories();
        $nodes = [];
        $childrenByParent = [];
        foreach ($rows as $row) {
            $id = (int) $row['id'];
            $parent = $row['parent_id'] === null ? null : (int) $row['parent_id'];
            $node = [
                'id' => $id,
                'parent_id' => $parent,
                'name' => $row['name'],
                'slug' => $row['slug'],
                'sort_order' => (int) $row['sort_order'],
            ];
            $nodes[$id] = $node;
            if ($parent !== null) {
                $childrenByParent[$parent][] = $node;
            }
        }

        if ($tree) {
            $rootNodes = $parentId === null
                ? array_values(array_filter($nodes, static fn (array $node): bool => $node['parent_id'] === null))
                : ($childrenByParent[$parentId] ?? []);
            $buildTree = function (array $node) use (&$buildTree, $childrenByParent): array {
                $node['children'] = array_map($buildTree, $childrenByParent[$node['id']] ?? []);
                return $node;
            };

            return array_map($buildTree, $rootNodes);
        }

        if ($parentId !== null) {
            return $childrenByParent[$parentId] ?? [];
        }

        return array_values($nodes);
    }

    public function colors(): array
    {
        return array_map(
            static fn (array $color): array => [
                'id' => (int) $color['id'],
                'name' => $color['name'],
                'hex_code' => $color['hex_code'],
            ],
            $this->repository->findColors(),
        );
    }

    public function sizes(array $query): array
    {
        $errors = [];
        $sortBy = $this->optionalEnum($query, 'sort_by', ['sort_order', 'name'], 'sort_order', $errors);
        $sortOrder = $this->optionalEnum($query, 'sort_order', ['asc', 'desc'], 'asc', $errors);
        $this->throwIfInvalid($errors);

        return array_map(
            static fn (array $size): array => [
                'id' => (int) $size['id'],
                'name' => $size['name'],
                'sort_order' => (int) $size['sort_order'],
            ],
            $this->repository->findSizes($sortBy, $sortOrder),
        );
    }

    /** @return array{data: list<array<string, mixed>>, meta: array{page: int, limit: int, total: int, total_pages: int}} */
    public function products(array $query): array
    {
        $errors = [];
        $filters = [
            'category_id' => $this->optionalPositiveInteger($query, 'category_id', $errors),
            'color_id' => $this->optionalPositiveInteger($query, 'color_id', $errors),
            'size_id' => $this->optionalPositiveInteger($query, 'size_id', $errors),
            'min_price' => $this->optionalPrice($query, 'min_price', $errors),
            'max_price' => $this->optionalPrice($query, 'max_price', $errors),
            'q' => $this->optionalSearch($query, 'q', $errors),
        ];
        $sortBy = $this->optionalEnum($query, 'sort_by', ['name', 'created_at', 'price'], 'created_at', $errors);
        $sortOrder = $this->optionalEnum($query, 'sort_order', ['asc', 'desc'], 'desc', $errors);
        $page = $this->optionalBoundedInteger($query, 'page', 1, PHP_INT_MAX, 1, $errors);
        $limit = $this->optionalBoundedInteger($query, 'limit', 1, 100, 20, $errors);

        if ($filters['min_price'] !== null && $filters['max_price'] !== null
            && $this->priceInCents($filters['min_price']) > $this->priceInCents($filters['max_price'])) {
            $errors['min_price'][] = 'min_price phải nhỏ hơn hoặc bằng max_price.';
        }
        if (($page - 1) > intdiv(PHP_INT_MAX, $limit)) {
            $errors['page'][] = 'page nằm ngoài phạm vi hỗ trợ.';
        }
        $this->throwIfInvalid($errors);

        $total = $this->repository->countProducts($filters);
        $totalPages = $total === 0 ? 0 : (int) ceil($total / $limit);
        $rows = $this->repository->findProducts($filters, $sortBy, $sortOrder, $limit, ($page - 1) * $limit);
        $data = array_map(
            static fn (array $product): array => [
                'id' => $product['id'],
                'category_id' => (int) $product['category_id'],
                'name' => $product['name'],
                'slug' => $product['slug'],
                'status' => $product['status'],
                'primary_image_url' => $product['primary_image_url'],
                'price_min' => $product['price_min'],
                'price_max' => $product['price_max'],
            ],
            $rows,
        );

        return [
            'data' => $data,
            'meta' => [
                'page' => $page,
                'limit' => $limit,
                'total' => $total,
                'total_pages' => $totalPages,
            ],
        ];
    }

    public function productById(string $id): ?array
    {
        return $this->productDetail($this->repository->findProductById($this->normalizeProductId($id)));
    }

    public function productBySlug(string $slug): ?array
    {
        if (preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) !== 1) {
            throw new ValidationException(['slug' => ['slug chỉ được chứa chữ thường, số và dấu gạch nối.']]);
        }

        $product = $this->repository->findProductBySlug($slug);

        return $product === null ? null : $this->completeProductDetail($product);
    }

    public function storefrontSettings(): array
    {
        return $this->repository->findStoreSettings(self::PUBLIC_SETTING_KEYS);
    }

    private function productDetail(?array $product): ?array
    {
        return $product === null ? null : $this->completeProductDetail($product);
    }

    private function completeProductDetail(array $product): array
    {
        $productId = $product['id'];
        $product['category_id'] = (int) $product['category_id'];
        $product['images'] = array_map(
            static fn (array $image): array => [
                'id' => $image['id'],
                'color_id' => $image['color_id'] === null ? null : (int) $image['color_id'],
                'image_url' => $image['image_url'],
                'is_primary' => (bool) $image['is_primary'],
                'sort_order' => (int) $image['sort_order'],
            ],
            $this->repository->findProductImages($productId),
        );
        $product['variants'] = array_map(
            static fn (array $variant): array => [
                'id' => $variant['id'],
                'color' => [
                    'id' => (int) $variant['color_id'],
                    'name' => $variant['color_name'],
                    'hex_code' => $variant['hex_code'],
                ],
                'size' => [
                    'id' => (int) $variant['size_id'],
                    'name' => $variant['size_name'],
                    'sort_order' => (int) $variant['sort_order'],
                ],
                'sku' => $variant['sku'],
                'price' => $variant['price'],
                'stock_quantity' => (int) $variant['stock_quantity'],
                'is_active' => (bool) $variant['is_active'],
            ],
            $this->repository->findProductVariants($productId),
        );

        return $product;
    }

    /** @param array<string, mixed> $query @param array<string, list<string>> $errors */
    private function optionalPositiveInteger(array $query, string $field, array &$errors): ?int
    {
        if (!array_key_exists($field, $query)) {
            return null;
        }
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[0-9]+$/', $value) !== 1 || (int) $value < 1 || (int) $value > 2147483647) {
            $errors[$field][] = "$field phải là số nguyên dương.";
            return null;
        }

        return (int) $value;
    }

    /** @param array<string, mixed> $query @param array<string, list<string>> $errors */
    private function optionalBoolean(array $query, string $field, array &$errors): ?bool
    {
        if (!array_key_exists($field, $query)) {
            return null;
        }
        if (!is_string($query[$field]) || !in_array($query[$field], ['true', 'false'], true)) {
            $errors[$field][] = "$field phải là true hoặc false.";
            return null;
        }

        return $query[$field] === 'true';
    }

    /** @param array<string, mixed> $query @param array<string, list<string>> $errors @param list<string> $allowed */
    private function optionalEnum(array $query, string $field, array $allowed, string $default, array &$errors): string
    {
        if (!array_key_exists($field, $query)) {
            return $default;
        }
        if (!is_string($query[$field]) || !in_array($query[$field], $allowed, true)) {
            $errors[$field][] = "$field không được hỗ trợ.";
            return $default;
        }

        return $query[$field];
    }

    /** @param array<string, mixed> $query @param array<string, list<string>> $errors */
    private function optionalPrice(array $query, string $field, array &$errors): ?string
    {
        if (!array_key_exists($field, $query)) {
            return null;
        }
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[0-9]{1,10}(?:\.[0-9]{1,2})?$/', $value) !== 1) {
            $errors[$field][] = "$field phải là số tiền không âm, tối đa hai chữ số thập phân.";
            return null;
        }

        [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
        $whole = ltrim($whole, '0');
        $whole = $whole === '' ? '0' : $whole;

        return $whole . '.' . str_pad($fraction, 2, '0');
    }

    /** @param array<string, mixed> $query @param array<string, list<string>> $errors */
    private function optionalSearch(array $query, string $field, array &$errors): ?string
    {
        if (!array_key_exists($field, $query)) {
            return null;
        }
        if (!is_string($query[$field])) {
            $errors[$field][] = "$field phải là chuỗi.";
            return null;
        }

        $value = trim($query[$field]);
        return $value === '' ? null : $value;
    }

    /** @param array<string, mixed> $query @param array<string, list<string>> $errors */
    private function optionalBoundedInteger(array $query, string $field, int $minimum, int $maximum, int $default, array &$errors): int
    {
        if (!array_key_exists($field, $query)) {
            return $default;
        }
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[0-9]+$/', $value) !== 1) {
            $errors[$field][] = "$field phải là số nguyên trong khoảng $minimum–$maximum.";
            return $default;
        }

        $normalized = ltrim($value, '0');
        if ($normalized === '') {
            $normalized = '0';
        }
        if (strlen($normalized) > strlen((string) $maximum)
            || (strlen($normalized) === strlen((string) $maximum) && strcmp($normalized, (string) $maximum) > 0)) {
            $errors[$field][] = "$field phải là số nguyên trong khoảng $minimum–$maximum.";
            return $default;
        }

        $integer = (int) $normalized;
        if ($integer < $minimum) {
            $errors[$field][] = "$field phải là số nguyên trong khoảng $minimum–$maximum.";
            return $default;
        }

        return $integer;
    }

    private function priceInCents(string $price): int
    {
        return (int) str_replace('.', '', $price);
    }

    private function normalizeProductId(string $id): string
    {
        if (preg_match('/^[0-9]+$/', $id) !== 1) {
            throw new ValidationException(['product_id' => ['product_id phải là số nguyên dương.']]);
        }
        $normalized = ltrim($id, '0');
        if ($normalized === '' || strlen($normalized) > 19
            || (strlen($normalized) === 19 && strcmp($normalized, '9223372036854775807') > 0)) {
            throw new ValidationException(['product_id' => ['product_id phải là số nguyên dương.']]);
        }

        return $normalized;
    }

    /** @param array<string, list<string>> $errors */
    private function throwIfInvalid(array $errors): void
    {
        if ($errors !== []) {
            throw new ValidationException($errors);
        }
    }
}
