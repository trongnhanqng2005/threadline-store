<?php

declare(strict_types=1);

use App\Core\Exception\ValidationException;
use App\Modules\Admin\Service\CatalogInputRules;
use PHPUnit\Framework\TestCase;

final class CatalogInputRulesTest extends TestCase
{
    public function testCategoryProductAndVariantInputsNormalizeWithoutAcceptingUnknownFields(): void
    {
        self::assertSame(
            ['name' => 'Tops', 'slug' => 'tops', 'parent_id' => null, 'sort_order' => 0, 'is_active' => true],
            CatalogInputRules::normalize('category', [
                'name' => ' Tops ', 'slug' => 'tops', 'parent_id' => null, 'sort_order' => 0, 'is_active' => true,
            ]),
        );
        self::assertSame(
            ['category_id' => 3, 'name' => 'Tee', 'slug' => 'tee', 'status' => 'draft'],
            CatalogInputRules::normalize('product', [
                'category_id' => '3', 'name' => ' Tee ', 'slug' => 'tee', 'status' => 'draft',
            ]),
        );
        self::assertSame(
            ['color_id' => 1, 'size_id' => 2, 'sku' => 'TEE-BLK-M', 'price' => '120.00', 'stock_quantity' => 0],
            CatalogInputRules::normalize('variant', [
                'color_id' => 1, 'size_id' => 2, 'sku' => 'TEE-BLK-M', 'price' => '120', 'stock_quantity' => 0,
            ]),
        );
        $this->expectException(ValidationException::class);
        CatalogInputRules::normalize('product', ['category_id' => 1, 'name' => 'Tee', 'slug' => 'tee', 'is_public' => true]);
    }

    public function testStatusSlugAndNumericRulesRejectInvalidValues(): void
    {
        foreach ([
            ['product', ['category_id' => 1, 'name' => 'Tee', 'slug' => 'Bad Slug']],
            ['product', ['category_id' => 1, 'name' => 'Tee', 'slug' => 'tee', 'status' => 'published']],
            ['variant', ['color_id' => 1, 'size_id' => 2, 'sku' => 'X', 'price' => '-1', 'stock_quantity' => 0]],
            ['variant', ['color_id' => 1, 'size_id' => 2, 'sku' => 'X', 'price' => '1.001', 'stock_quantity' => -1]],
        ] as [$resource, $input]) {
            try {
                CatalogInputRules::normalize($resource, $input);
                self::fail('Invalid catalog input must be rejected.');
            } catch (ValidationException) {
                self::assertTrue(true);
            }
        }
    }

    public function testUploadMimesAndExactFiveMibBoundary(): void
    {
        self::assertNull(CatalogInputRules::imageFileError('image/jpeg', 5 * 1024 * 1024));
        self::assertSame('FILE_TOO_LARGE', CatalogInputRules::imageFileError('image/png', 5 * 1024 * 1024 + 1));
        self::assertSame('FILE_INVALID', CatalogInputRules::imageFileError('image/svg+xml', 10));
        self::assertSame('FILE_INVALID', CatalogInputRules::imageFileError('text/plain', 10));
    }

    public function testPrimaryImagePromotionUsesSortOrderThenId(): void
    {
        self::assertSame('4', CatalogInputRules::promotedImageId([
            ['id' => '8', 'sort_order' => 1],
            ['id' => '4', 'sort_order' => 1],
            ['id' => '2', 'sort_order' => 5],
        ]));
        self::assertNull(CatalogInputRules::promotedImageId([]));
    }
}
