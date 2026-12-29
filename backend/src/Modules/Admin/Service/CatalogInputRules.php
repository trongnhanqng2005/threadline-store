<?php

declare(strict_types=1);

namespace App\Modules\Admin\Service;

use App\Core\Exception\ValidationException;
use App\Core\Validation\CharacterLength;

final class CatalogInputRules
{
    private const CATEGORY_FIELDS = ['parent_id', 'name', 'slug', 'sort_order', 'is_active'];
    private const PRODUCT_FIELDS = ['category_id', 'name', 'slug', 'description', 'status'];
    private const VARIANT_FIELDS = ['color_id', 'size_id', 'sku', 'price', 'stock_quantity', 'is_active'];
    private const IMAGE_FIELDS = ['color_id', 'is_primary', 'sort_order'];
    private const STATUSES = ['draft', 'active', 'inactive'];

    public static function normalize(string $resource, array $input, bool $partial = false): array
    {
        $fields = match ($resource) {
            'category' => self::CATEGORY_FIELDS,
            'product' => self::PRODUCT_FIELDS,
            'variant' => self::VARIANT_FIELDS,
            'image' => self::IMAGE_FIELDS,
            default => throw new \InvalidArgumentException('Unknown catalog resource.'),
        };
        $errors = [];
        if ($partial && $input === []) {
            throw new ValidationException(['request' => ['PATCH phải chứa ít nhất một field.']]);
        }
        foreach (array_diff(array_keys($input), $fields) as $field) {
            $errors['request'][] = "Field $field không được hỗ trợ.";
        }
        if (!$partial) {
            foreach (match ($resource) {
                'category' => ['name', 'slug'],
                'product' => ['category_id', 'name', 'slug'],
                'variant' => ['color_id', 'size_id', 'sku', 'price', 'stock_quantity'],
                'image' => [],
            } as $field) {
                if (!array_key_exists($field, $input)) {
                    $errors[$field][] = "$field là bắt buộc.";
                }
            }
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }

        $normalized = [];
        foreach ($input as $field => $value) {
            if (in_array($field, ['name', 'sku', 'description'], true)) {
                if ($value !== null && !is_string($value)) {
                    $errors[$field][] = "$field phải là chuỗi.";
                    continue;
                }
                $value = $value === null ? null : trim($value);
                $maximum = match ($field) {
                    'name' => $resource === 'product' ? 200 : 120,
                    'sku' => 80,
                    'description' => 65535,
                };
                $length = $value === null ? null : CharacterLength::of($value);
                if ($field !== 'description' && ($value === null || $value === '' || $length === null || $length > $maximum)) {
                    $errors[$field][] = "$field không được rỗng và tối đa $maximum ký tự.";
                }
                if ($field === 'description' && $value !== null && ($length === null || $length > $maximum)) {
                    $errors[$field][] = "$field quá dài.";
                }
                $normalized[$field] = $value;
            } elseif ($field === 'slug') {
                if (!is_string($value) || CharacterLength::of($value) > ($resource === 'product' ? 220 : 150)
                    || preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $value) !== 1) {
                    $errors[$field][] = 'slug chỉ được chứa chữ thường, số và dấu gạch nối.';
                } else {
                    $normalized[$field] = $value;
                }
            } elseif (in_array($field, ['category_id', 'color_id', 'size_id', 'parent_id'], true)) {
                if ($value === null && ($field === 'parent_id' || ($resource === 'image' && $field === 'color_id'))) {
                    $normalized[$field] = null;
                } elseif (!self::positiveInteger($value)) {
                    $errors[$field][] = "$field phải là số nguyên dương.";
                } else {
                    $normalized[$field] = (int) $value;
                }
            } elseif (in_array($field, ['sort_order', 'stock_quantity'], true)) {
                if (!self::nonNegativeInteger($value)) {
                    $errors[$field][] = "$field phải là số nguyên không âm.";
                } else {
                    $normalized[$field] = (int) $value;
                }
            } elseif (in_array($field, ['is_active', 'is_primary'], true)) {
                if (!is_bool($value) && !in_array($value, [0, 1], true)) {
                    $errors[$field][] = "$field phải là boolean.";
                } else {
                    $normalized[$field] = (bool) $value;
                }
            } elseif ($field === 'status') {
                if (!is_string($value) || !in_array($value, self::STATUSES, true)) {
                    $errors[$field][] = 'status không hợp lệ.';
                } else {
                    $normalized[$field] = $value;
                }
            } elseif ($field === 'price') {
                if (!is_string($value) || preg_match('/^(?:0|[1-9][0-9]{0,9})(?:\.[0-9]{1,2})?$/', $value) !== 1) {
                    $errors[$field][] = 'price phải là số tiền không âm, tối đa hai chữ số thập phân.';
                } else {
                    [$whole, $fraction] = array_pad(explode('.', $value, 2), 2, '');
                    $normalized[$field] = $whole . '.' . str_pad($fraction, 2, '0');
                }
            }
        }

        if ($errors !== []) {
            throw new ValidationException($errors);
        }
        return $normalized;
    }

    public static function imageFileError(string $mime, int $size): ?string
    {
        if ($size > 5 * 1024 * 1024) {
            return 'FILE_TOO_LARGE';
        }
        return in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true) ? null : 'FILE_INVALID';
    }

    /** @return list<string> */
    public static function productStatuses(): array
    {
        return self::STATUSES;
    }

    /** @param list<array{id: string|int, sort_order: string|int}> $images */
    public static function promotedImageId(array $images): ?string
    {
        if ($images === []) {
            return null;
        }
        usort($images, static fn (array $left, array $right): int =>
            ((int) $left['sort_order'] <=> (int) $right['sort_order'])
            ?: ((int) $left['id'] <=> (int) $right['id'])
        );
        return (string) $images[0]['id'];
    }

    private static function positiveInteger(mixed $value): bool
    {
        return (is_int($value) || (is_string($value) && ctype_digit($value)))
            && (float) $value >= 1 && (float) $value <= 2147483647;
    }

    private static function nonNegativeInteger(mixed $value): bool
    {
        return (is_int($value) || (is_string($value) && ctype_digit($value)))
            && (float) $value >= 0 && (float) $value <= 2147483647;
    }
}
