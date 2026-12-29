<?php

declare(strict_types=1);

namespace App\Modules\Admin\Repository;

use PDO;

final readonly class AdminCatalogRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function transaction(callable $callback): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $result = $callback();
            $this->pdo->commit();
            return $result;
        } catch (\Throwable $error) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $error;
        }
    }

    public function exists(string $table, string $column, int|string $id): bool
    {
        $statement = $this->pdo->prepare("SELECT 1 FROM $table WHERE $column=:id");
        $statement->execute(['id' => $id]);
        return $statement->fetchColumn() !== false;
    }

    public function category(string $id, bool $lock = false): ?array
    {
        return $this->one(
            'SELECT id, parent_id, name, slug, sort_order, is_active FROM categories WHERE id=:id' . ($lock ? ' FOR UPDATE' : ''),
            ['id' => $id],
        );
    }

    public function categoryList(array $filters, int $limit, int $offset): array
    {
        $where = [];
        $params = [];
        if ($filters['parent_id'] !== null) {
            $where[] = 'parent_id=:parent_id';
            $params['parent_id'] = $filters['parent_id'];
        } elseif ($filters['root_only']) {
            $where[] = 'parent_id IS NULL';
        }
        if ($filters['is_active'] !== null) {
            $where[] = 'is_active=:is_active';
            $params['is_active'] = $filters['is_active'] ? 1 : 0;
        }
        $clause = $where === [] ? '1=1' : implode(' AND ', $where);
        $count = $this->pdo->prepare("SELECT COUNT(*) FROM categories WHERE $clause");
        $count->execute($params);
        $rows = $this->pdo->prepare("SELECT id,parent_id,name,slug,sort_order,is_active FROM categories WHERE $clause ORDER BY sort_order,id LIMIT :limit OFFSET :offset");
        $this->paged($rows, $params, $limit, $offset);
        return ['rows' => $rows->fetchAll(), 'total' => (int) $count->fetchColumn()];
    }

    public function createCategory(array $input): string
    {
        return $this->insert('categories', $input);
    }

    public function updateCategory(string $id, array $input): void
    {
        $this->update('categories', $id, $input);
    }

    public function categoryInUse(string $id): bool
    {
        foreach ([
            'SELECT 1 FROM categories WHERE parent_id=:id',
            'SELECT 1 FROM products WHERE category_id=:id',
        ] as $sql) {
            $statement = $this->pdo->prepare($sql);
            $statement->execute(['id' => $id]);
            if ($statement->fetchColumn() !== false) return true;
        }
        return false;
    }

    public function categoryIsDescendant(string $candidateId, string $ancestorId): bool
    {
        $statement = $this->pdo->prepare(
            'WITH RECURSIVE descendants(id) AS (
                SELECT id FROM categories WHERE parent_id=:ancestor_id
                UNION ALL
                SELECT child.id FROM categories child INNER JOIN descendants parent ON child.parent_id=parent.id
             )
             SELECT 1 FROM descendants WHERE id=:candidate_id LIMIT 1',
        );
        $statement->execute(['ancestor_id' => $ancestorId, 'candidate_id' => $candidateId]);
        return $statement->fetchColumn() !== false;
    }

    public function product(string $id): ?array
    {
        return $this->one(
            "SELECT CAST(id AS CHAR) id,category_id,name,slug,description,status FROM products WHERE id=:id",
            ['id' => $id],
        );
    }

    public function lockProduct(string $id): void
    {
        $statement = $this->pdo->prepare('SELECT id FROM products WHERE id=:id FOR UPDATE');
        $statement->execute(['id' => $id]);
        if ($statement->fetchColumn() === false) {
            throw new \RuntimeException('Product disappeared while applying image mutation.');
        }
    }

    public function productImages(string $productId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id,CAST(product_id AS CHAR) product_id,color_id,image_url,is_primary,sort_order
             FROM product_images WHERE product_id=:id ORDER BY is_primary DESC,sort_order,id',
        );
        $statement->execute(['id' => $productId]);
        return $statement->fetchAll();
    }

    public function productHasColor(string $productId, int $colorId): bool
    {
        $statement = $this->pdo->prepare('SELECT 1 FROM product_variants WHERE product_id=:product_id AND color_id=:color_id');
        $statement->execute(['product_id' => $productId, 'color_id' => $colorId]);
        return $statement->fetchColumn() !== false;
    }

    public function productList(array $filters, int $limit, int $offset): array
    {
        $where = [];
        $params = [];
        if ($filters['category_id'] !== null) {
            $where[] = 'category_id=:category_id';
            $params['category_id'] = $filters['category_id'];
        }
        if ($filters['status'] !== null) {
            $where[] = 'status=:status';
            $params['status'] = $filters['status'];
        }
        if ($filters['q'] !== null) {
            $where[] = "(name LIKE :q_name ESCAPE '!' OR slug LIKE :q_slug ESCAPE '!')";
            $escaped = '%' . strtr($filters['q'], ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
            $params['q_name'] = $escaped;
            $params['q_slug'] = $escaped;
        }
        $clause = $where === [] ? '1=1' : implode(' AND ', $where);
        $count = $this->pdo->prepare("SELECT COUNT(*) FROM products WHERE $clause");
        $count->execute($params);
        $rows = $this->pdo->prepare("SELECT CAST(id AS CHAR) id,category_id,name,slug,description,status FROM products WHERE $clause ORDER BY id DESC LIMIT :limit OFFSET :offset");
        $this->paged($rows, $params, $limit, $offset);
        return ['rows' => $rows->fetchAll(), 'total' => (int) $count->fetchColumn()];
    }

    public function createProduct(array $input): string
    {
        return $this->insert('products', $input);
    }

    public function updateProduct(string $id, array $input): void
    {
        $this->update('products', $id, $input);
    }

    public function variant(string $id): ?array
    {
        return $this->one(
            'SELECT CAST(id AS CHAR) id,CAST(product_id AS CHAR) product_id,color_id,size_id,sku,CAST(price AS CHAR) price,stock_quantity,is_active FROM product_variants WHERE id=:id',
            ['id' => $id],
        );
    }

    public function variantList(string $productId, int $limit, int $offset): array
    {
        $count = $this->pdo->prepare('SELECT COUNT(*) FROM product_variants WHERE product_id=:id');
        $count->execute(['id' => $productId]);
        $rows = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id,CAST(product_id AS CHAR) product_id,color_id,size_id,sku,CAST(price AS CHAR) price,stock_quantity,is_active
             FROM product_variants WHERE product_id=:id ORDER BY id LIMIT :limit OFFSET :offset',
        );
        $this->paged($rows, ['id' => $productId], $limit, $offset);
        return ['rows' => $rows->fetchAll(), 'total' => (int) $count->fetchColumn()];
    }

    public function productVariants(string $productId): array
    {
        $statement = $this->pdo->prepare(
            'SELECT CAST(id AS CHAR) id,CAST(product_id AS CHAR) product_id,color_id,size_id,sku,CAST(price AS CHAR) price,stock_quantity,is_active
             FROM product_variants WHERE product_id=:id ORDER BY id',
        );
        $statement->execute(['id' => $productId]);
        return $statement->fetchAll();
    }

    public function createVariant(array $input): string
    {
        return $this->insert('product_variants', $input);
    }

    public function updateVariant(string $id, array $input): void
    {
        $this->update('product_variants', $id, $input);
    }

    public function lookupList(string $table, int $limit, int $offset): array
    {
        $count = (int) $this->pdo->query("SELECT COUNT(*) FROM $table")->fetchColumn();
        $sort = $table === 'sizes' ? 'sort_order,name,id' : 'name,id';
        $statement = $this->pdo->prepare("SELECT * FROM $table ORDER BY $sort LIMIT :limit OFFSET :offset");
        $this->paged($statement, [], $limit, $offset);
        return ['rows' => $statement->fetchAll(), 'total' => $count];
    }

    public function image(string $id, bool $lock = false): ?array
    {
        return $this->one(
            'SELECT CAST(id AS CHAR) id,CAST(product_id AS CHAR) product_id,color_id,image_url,is_primary,sort_order FROM product_images WHERE id=:id' . ($lock ? ' FOR UPDATE' : ''),
            ['id' => $id],
        );
    }

    public function createImage(array $input): string
    {
        return $this->insert('product_images', $input);
    }

    public function updateImage(string $id, array $input): void
    {
        $this->update('product_images', $id, $input);
    }

    public function clearPrimary(string $productId): void
    {
        $statement = $this->pdo->prepare('UPDATE product_images SET is_primary=0 WHERE product_id=:id');
        $statement->execute(['id' => $productId]);
    }

    public function imageCandidates(string $productId): array
    {
        $statement = $this->pdo->prepare('SELECT id,sort_order FROM product_images WHERE product_id=:id AND is_primary=0');
        $statement->execute(['id' => $productId]);
        return $statement->fetchAll();
    }

    public function deleteImage(string $id): void
    {
        $statement = $this->pdo->prepare('DELETE FROM product_images WHERE id=:id');
        $statement->execute(['id' => $id]);
    }

    private function insert(string $table, array $input): string
    {
        $columns = array_keys($input);
        $names = array_map(static fn (string $column): string => ':' . $column, $columns);
        $statement = $this->pdo->prepare(
            'INSERT INTO ' . $table . ' (' . implode(',', $columns) . ') VALUES (' . implode(',', $names) . ')',
        );
        $this->execute($statement, $input);
        return (string) $this->pdo->lastInsertId();
    }

    private function update(string $table, string $id, array $input): void
    {
        if ($input === []) return;
        $set = [];
        foreach (array_keys($input) as $column) $set[] = "$column=:$column";
        $updatedAt = $table === 'product_images' ? '' : ',updated_at=CURRENT_TIMESTAMP';
        $statement = $this->pdo->prepare('UPDATE ' . $table . ' SET ' . implode(',', $set) . $updatedAt . ' WHERE id=:resource_id');
        $this->execute($statement, $input + ['resource_id' => $id]);
    }

    private function one(string $sql, array $params): ?array
    {
        $statement = $this->pdo->prepare($sql);
        $statement->execute($params);
        $row = $statement->fetch();
        return $row === false ? null : $row;
    }

    private function execute(\PDOStatement $statement, array $params): void
    {
        foreach ($params as $key => $value) {
            $type = match (true) {
                is_bool($value) => PDO::PARAM_BOOL,
                is_int($value) => PDO::PARAM_INT,
                $value === null => PDO::PARAM_NULL,
                default => PDO::PARAM_STR,
            };
            $statement->bindValue(':' . $key, $value, $type);
        }
        $statement->execute();
    }

    private function paged(\PDOStatement $statement, array $params, int $limit, int $offset): void
    {
        foreach ($params as $key => $value) {
            $statement->bindValue(':' . $key, $value);
        }
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
        $statement->execute();
    }
}
