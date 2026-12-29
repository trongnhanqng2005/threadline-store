<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Repository;

use PDO;
use PDOStatement;

final class CatalogRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function findCategories(): array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, parent_id, name, slug, sort_order
             FROM categories
             WHERE is_active = :is_active
             ORDER BY sort_order ASC, name ASC, id ASC'
        );
        $statement->execute(['is_active' => 1]);

        return $statement->fetchAll();
    }

    public function findColors(): array
    {
        $statement = $this->pdo->prepare(
            'SELECT DISTINCT c.id, c.name, c.hex_code
             FROM colors c
             INNER JOIN product_variants v ON v.color_id = c.id AND v.is_active = :variant_active
             INNER JOIN products p ON p.id = v.product_id AND p.status = :product_status
             INNER JOIN categories category ON category.id = p.category_id AND category.is_active = :category_active
             ORDER BY c.name ASC, c.id ASC'
        );
        $statement->execute([
            'variant_active' => 1,
            'product_status' => 'active',
            'category_active' => 1,
        ]);

        return $statement->fetchAll();
    }

    public function findSizes(string $sortBy, string $sortOrder): array
    {
        $sortColumn = $sortBy === 'name' ? 'name' : 'sort_order';
        $direction = strtoupper($sortOrder);
        $secondary = $sortColumn === 'name' ? 'sort_order' : 'name';
        $statement = $this->pdo->prepare(
            "SELECT id, name, sort_order
             FROM sizes
             ORDER BY $sortColumn $direction, $secondary ASC, id ASC"
        );
        $statement->execute();

        return $statement->fetchAll();
    }

    /** @param array{category_id: ?int, color_id: ?int, size_id: ?int, min_price: ?string, max_price: ?string, q: ?string} $filters */
    public function countProducts(array $filters): int
    {
        [$prefix, $where, $parameters] = $this->productFilterSql($filters);
        $statement = $this->pdo->prepare(
            "$prefix SELECT COUNT(*) FROM products p WHERE $where"
        );
        $statement->execute($parameters);

        return (int) $statement->fetchColumn();
    }

    /** @param array{category_id: ?int, color_id: ?int, size_id: ?int, min_price: ?string, max_price: ?string, q: ?string} $filters */
    public function findProducts(
        array $filters,
        string $sortBy,
        string $sortOrder,
        int $limit,
        int $offset,
    ): array {
        [$prefix, $where, $parameters] = $this->productFilterSql($filters);
        $sortColumn = match ($sortBy) {
            'name' => 'p.name',
            'price' => 'price_range.price_min',
            default => 'p.created_at',
        };
        $direction = strtoupper($sortOrder);
        $statement = $this->pdo->prepare(
            "$prefix
             SELECT CAST(p.id AS CHAR) AS id,
                    p.category_id,
                    p.name,
                    p.slug,
                    p.status,
                    (
                        SELECT image.image_url
                        FROM product_images image
                        WHERE image.product_id = p.id
                        ORDER BY image.is_primary DESC, image.sort_order ASC, image.id ASC
                        LIMIT 1
                    ) AS primary_image_url,
                    CAST(price_range.price_min AS CHAR) AS price_min,
                    CAST(price_range.price_max AS CHAR) AS price_max
             FROM products p
             INNER JOIN (
                 SELECT product_id, MIN(price) AS price_min, MAX(price) AS price_max
                 FROM product_variants
                 WHERE is_active = :price_variant_active
                 GROUP BY product_id
             ) price_range ON price_range.product_id = p.id
             WHERE $where
             ORDER BY $sortColumn $direction, p.id ASC
             LIMIT :limit OFFSET :offset"
        );
        $parameters['price_variant_active'] = 1;
        $parameters['limit'] = $limit;
        $parameters['offset'] = $offset;
        $this->executeWithIntegerParameters($statement, $parameters, ['price_variant_active', 'limit', 'offset']);

        return $statement->fetchAll();
    }

    public function findProductById(string $id): ?array
    {
        return $this->findPublicProduct('p.id = :product_id', ['product_id' => $id]);
    }

    public function findProductBySlug(string $slug): ?array
    {
        return $this->findPublicProduct('p.slug = :product_slug', ['product_slug' => $slug]);
    }

    public function findProductImages(string $productId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) AS id, color_id, image_url, is_primary, sort_order
             FROM product_images
             WHERE product_id = :product_id
             ORDER BY is_primary DESC, sort_order ASC, id ASC'
        );
        $statement->execute(['product_id' => $productId]);

        return $statement->fetchAll();
    }

    public function findProductVariants(string $productId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(v.id AS CHAR) AS id,
                    c.id AS color_id,
                    c.name AS color_name,
                    c.hex_code,
                    s.id AS size_id,
                    s.name AS size_name,
                    s.sort_order,
                    v.sku,
                    CAST(v.price AS CHAR) AS price,
                    v.stock_quantity,
                    v.is_active
             FROM product_variants v
             INNER JOIN colors c ON c.id = v.color_id
             INNER JOIN sizes s ON s.id = v.size_id
             WHERE v.product_id = :product_id AND v.is_active = :is_active
             ORDER BY c.name ASC, s.sort_order ASC, s.name ASC, v.id ASC'
        );
        $statement->execute(['product_id' => $productId, 'is_active' => 1]);

        return $statement->fetchAll();
    }

    /** @param list<string> $allowlist */
    public function findStoreSettings(array $allowlist): array
    {
        $placeholders = [];
        $parameters = [];
        foreach ($allowlist as $index => $key) {
            $name = 'setting_' . $index;
            $placeholders[] = ':' . $name;
            $parameters[$name] = $key;
        }

        $statement = $this->pdo->prepare(
            'SELECT setting_key, setting_value
             FROM store_settings
             WHERE setting_key IN (' . implode(', ', $placeholders) . ')'
        );
        $statement->execute($parameters);

        $settings = [];
        foreach ($statement->fetchAll() as $row) {
            $settings[$row['setting_key']] = $row['setting_value'];
        }

        return $settings;
    }

    /** @return ?array<string, mixed> */
    private function findPublicProduct(string $condition, array $parameters): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT CAST(p.id AS CHAR) AS id, p.category_id, p.name, p.slug, p.description, p.status
             FROM products p
             INNER JOIN categories c ON c.id = p.category_id AND c.is_active = :category_active
             WHERE p.status = :product_status AND $condition"
        );
        $statement->execute($parameters + ['category_active' => 1, 'product_status' => 'active']);
        $product = $statement->fetch();

        return $product === false ? null : $product;
    }

    /** @return array{string, string, array<string, int|string>} */
    private function productFilterSql(array $filters): array
    {
        $prefix = '';
        $conditions = [
            'p.status = :product_status',
            'EXISTS (
                SELECT 1 FROM categories public_category
                WHERE public_category.id = p.category_id AND public_category.is_active = :product_category_active
            )',
        ];
        $parameters = ['product_status' => 'active', 'product_category_active' => 1];

        if ($filters['category_id'] !== null) {
            $prefix = 'WITH RECURSIVE category_scope (id) AS (
                SELECT id FROM categories WHERE id = :category_scope_id AND is_active = :category_root_active
                UNION ALL
                SELECT child.id FROM categories child
                INNER JOIN category_scope parent ON child.parent_id = parent.id
                WHERE child.is_active = :category_child_active
            )';
            $conditions[] = 'p.category_id IN (SELECT id FROM category_scope)';
            $parameters['category_scope_id'] = $filters['category_id'];
            $parameters['category_root_active'] = 1;
            $parameters['category_child_active'] = 1;
        }

        if ($filters['q'] !== null) {
            $escaped = strtr($filters['q'], ['!' => '!!', '%' => '!%', '_' => '!_']);
            $conditions[] = "p.name LIKE :search_name ESCAPE '!'";
            $parameters['search_name'] = '%' . $escaped . '%';
        }

        $variantConditions = [
            'matched_variant.product_id = p.id',
            'matched_variant.is_active = :matched_variant_active',
        ];
        $parameters['matched_variant_active'] = 1;
        foreach (['color_id' => 'color_id', 'size_id' => 'size_id'] as $filterName => $column) {
            if ($filters[$filterName] !== null) {
                $variantConditions[] = "matched_variant.$column = :filter_$column";
                $parameters['filter_' . $column] = $filters[$filterName];
            }
        }
        if ($filters['min_price'] !== null) {
            $variantConditions[] = 'matched_variant.price >= :filter_min_price';
            $parameters['filter_min_price'] = $filters['min_price'];
        }
        if ($filters['max_price'] !== null) {
            $variantConditions[] = 'matched_variant.price <= :filter_max_price';
            $parameters['filter_max_price'] = $filters['max_price'];
        }
        $conditions[] = 'EXISTS (
            SELECT 1 FROM product_variants matched_variant
            WHERE ' . implode(' AND ', $variantConditions) . '
        )';

        return [$prefix, implode(' AND ', $conditions), $parameters];
    }

    /** @param array<string, int|string> $parameters @param list<string> $integerParameters */
    private function executeWithIntegerParameters(PDOStatement $statement, array $parameters, array $integerParameters): void
    {
        foreach ($parameters as $name => $value) {
            $statement->bindValue(
                ':' . $name,
                $value,
                in_array($name, $integerParameters, true) ? PDO::PARAM_INT : PDO::PARAM_STR,
            );
        }
        $statement->execute();
    }
}
