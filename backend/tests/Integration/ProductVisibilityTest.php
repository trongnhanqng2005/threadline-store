<?php

declare(strict_types=1);

use App\Core\Database\Database;
use Dotenv\Dotenv;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/ApiTestSupport.php';

final class ProductVisibilityTest extends TestCase
{
    use ApiTestSupport;

    public function testProductListAndCountExcludeInactiveCategoriesAndProductsWithoutActiveVariants(): void
    {
        $pdo = $this->databaseConnection();
        $colorStatement = $pdo->prepare('SELECT id FROM colors ORDER BY id ASC LIMIT 1');
        $colorStatement->execute();
        $colorId = (int) $colorStatement->fetchColumn();
        $sizeStatement = $pdo->prepare('SELECT id FROM sizes ORDER BY id ASC LIMIT 1');
        $sizeStatement->execute();
        $sizeId = (int) $sizeStatement->fetchColumn();
        self::assertGreaterThan(0, $colorId);
        self::assertGreaterThan(0, $sizeId);

        $token = 'qa-visibility-' . bin2hex(random_bytes(6));
        $categoryIds = [];
        $productIds = [];
        $pdo->beginTransaction();
        try {
            $inactiveCategoryId = $this->insertCategory($pdo, $token . '-inactive-category', false);
            $activeCategoryId = $this->insertCategory($pdo, $token . '-active-category', true);
            $categoryIds = [$inactiveCategoryId, $activeCategoryId];

            $inactiveCategoryProductId = $this->insertProduct($pdo, $inactiveCategoryId, $token . '-hidden-category');
            $noVariantProductId = $this->insertProduct($pdo, $activeCategoryId, $token . '-no-variant');
            $inactiveVariantProductId = $this->insertProduct($pdo, $activeCategoryId, $token . '-inactive-variant');
            $visibleProductId = $this->insertProduct($pdo, $activeCategoryId, $token . '-visible-control');
            $productIds = [
                $inactiveCategoryProductId,
                $noVariantProductId,
                $inactiveVariantProductId,
                $visibleProductId,
            ];

            $this->insertVariant($pdo, $inactiveCategoryProductId, $colorId, $sizeId, $token . '-hidden-sku', true);
            $this->insertVariant($pdo, $inactiveVariantProductId, $colorId, $sizeId, $token . '-inactive-sku', false);
            $this->insertVariant($pdo, $visibleProductId, $colorId, $sizeId, $token . '-visible-sku', true);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }

        try {
            $response = $this->request('/api/v1/products?' . http_build_query([
                'q' => $token,
                'limit' => 100,
            ]));

            self::assertSame(200, $response['status'], $response['body']);
            self::assertTrue($response['json']['success']);
            self::assertNull($response['json']['error']);
            self::assertSame(1, $response['json']['meta']['total']);
            self::assertCount(1, $response['json']['data']);
            self::assertSame($token . '-visible-control', $response['json']['data'][0]['slug']);
        } finally {
            $this->deleteFixtures($pdo, $productIds, $categoryIds);
        }
    }

    private function databaseConnection(): PDO
    {
        $backendRoot = dirname(__DIR__, 2);
        if (is_file($backendRoot . DIRECTORY_SEPARATOR . '.env')) {
            Dotenv::createImmutable($backendRoot)->safeLoad();
        }

        return (new Database(require $backendRoot . '/config/database.php'))->connection();
    }

    private function insertCategory(PDO $pdo, string $slug, bool $active): int
    {
        $statement = $pdo->prepare(
            'INSERT INTO categories (parent_id, name, slug, sort_order, is_active)
             VALUES (NULL, :name, :slug, 0, :is_active)'
        );
        $statement->execute([
            'name' => 'QA ' . $slug,
            'slug' => $slug,
            'is_active' => $active ? 1 : 0,
        ]);

        return (int) $pdo->lastInsertId();
    }

    private function insertProduct(PDO $pdo, int $categoryId, string $slug): int
    {
        $statement = $pdo->prepare(
            'INSERT INTO products (category_id, name, slug, description, status)
             VALUES (:category_id, :name, :slug, :description, :status)'
        );
        $statement->execute([
            'category_id' => $categoryId,
            'name' => 'QA ' . $slug,
            'slug' => $slug,
            'description' => 'Temporary integration test fixture.',
            'status' => 'active',
        ]);

        return (int) $pdo->lastInsertId();
    }

    private function insertVariant(PDO $pdo, int $productId, int $colorId, int $sizeId, string $sku, bool $active): void
    {
        $statement = $pdo->prepare(
            'INSERT INTO product_variants (product_id, color_id, size_id, sku, price, stock_quantity, is_active)
             VALUES (:product_id, :color_id, :size_id, :sku, 100000.00, 5, :is_active)'
        );
        $statement->execute([
            'product_id' => $productId,
            'color_id' => $colorId,
            'size_id' => $sizeId,
            'sku' => $sku,
            'is_active' => $active ? 1 : 0,
        ]);
    }

    /** @param list<int> $productIds @param list<int> $categoryIds */
    private function deleteFixtures(PDO $pdo, array $productIds, array $categoryIds): void
    {
        $deleteVariants = $pdo->prepare('DELETE FROM product_variants WHERE product_id = :product_id');
        $deleteProducts = $pdo->prepare('DELETE FROM products WHERE id = :product_id');
        foreach ($productIds as $productId) {
            $deleteVariants->execute(['product_id' => $productId]);
            $deleteProducts->execute(['product_id' => $productId]);
        }

        $deleteCategory = $pdo->prepare('DELETE FROM categories WHERE id = :category_id');
        foreach ($categoryIds as $categoryId) {
            $deleteCategory->execute(['category_id' => $categoryId]);
        }
    }
}
