<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class CatalogApiTest extends TestCase
{
    public function testPublicCategoryTreeContainsActiveClothingCategories(): void
    {
        $response = $this->request('/api/v1/categories?tree=true');
        $this->assertSuccess($response);

        $tops = $this->findBy($response['json']['data'], 'slug', 'ao');
        self::assertNotNull($tops);
        self::assertNotEmpty($this->findBy($tops['children'], 'slug', 'ao-thun'));
    }

    public function testPublicLookupsReturnValidColorsAndOrderedSizes(): void
    {
        $colors = $this->request('/api/v1/colors');
        $this->assertSuccess($colors);
        self::assertNotEmpty($colors['json']['data']);
        foreach ($colors['json']['data'] as $color) {
            self::assertMatchesRegularExpression('/^#[0-9A-Fa-f]{6}$/', $color['hex_code']);
        }

        $sizes = $this->request('/api/v1/sizes');
        $this->assertSuccess($sizes);
        self::assertSame(
            ['XS', 'S', 'M', 'L', 'XL'],
            array_column($sizes['json']['data'], 'name'),
        );
    }

    public function testProductSearchCategoryVariantFiltersAndPriceBoundsUseMySqlData(): void
    {
        $detail = $this->successfulData('/api/v1/products/slug/ao-thun-relax');
        $variant = $this->findBy($detail['variants'], 'sku', 'TEE-INK-S');
        self::assertNotNull($variant);

        $categories = $this->successfulData('/api/v1/categories?tree=true');
        $tops = $this->findBy($categories, 'slug', 'ao');
        self::assertNotNull($tops);

        $query = http_build_query([
            'q' => 'Relax',
            'category_id' => $tops['id'],
            'color_id' => $variant['color']['id'],
            'size_id' => $variant['size']['id'],
            'min_price' => $variant['price'],
            'max_price' => $variant['price'],
            'sort_by' => 'price',
            'sort_order' => 'asc',
            'page' => 1,
            'limit' => 5,
        ]);
        $response = $this->request('/api/v1/products?' . $query);
        $this->assertSuccess($response);

        $product = $this->findBy($response['json']['data'], 'slug', 'ao-thun-relax');
        self::assertNotNull($product);
        self::assertMatchesRegularExpression('/^\d+\.\d{2}$/', $product['price_min']);
        self::assertMatchesRegularExpression('/^\d+\.\d{2}$/', $product['price_max']);
    }

    public function testProductListPaginationIsStableAndPriceSortIsAscending(): void
    {
        $pageOne = $this->request('/api/v1/products?sort_by=price&sort_order=asc&page=1&limit=3');
        $this->assertSuccess($pageOne);
        $pageTwo = $this->request('/api/v1/products?sort_by=price&sort_order=asc&page=2&limit=3');
        $this->assertSuccess($pageTwo);

        self::assertSame(1, $pageOne['json']['meta']['page']);
        self::assertSame(3, $pageOne['json']['meta']['limit']);
        self::assertGreaterThanOrEqual(10, $pageOne['json']['meta']['total']);
        self::assertSame(4, $pageOne['json']['meta']['total_pages']);
        self::assertCount(3, $pageOne['json']['data']);
        self::assertCount(3, $pageTwo['json']['data']);
        self::assertSame([], array_values(array_intersect(
            array_column($pageOne['json']['data'], 'id'),
            array_column($pageTwo['json']['data'], 'id'),
        )));

        $all = $this->successfulData('/api/v1/products?sort_by=price&sort_order=asc&limit=100');
        $prices = array_map(static fn (array $product): int => (int) str_replace('.', '', $product['price_min']), $all);
        $sortedPrices = $prices;
        sort($sortedPrices, SORT_NUMERIC);
        self::assertSame($sortedPrices, $prices);
    }

    public function testProductDetailIncludesColorImagesAndActiveZeroStockVariant(): void
    {
        $product = $this->successfulData('/api/v1/products/slug/ao-thun-relax');
        self::assertSame('ao-thun-relax', $product['slug']);
        self::assertIsString($product['id']);
        self::assertNotEmpty($product['images']);
        self::assertNotEmpty($product['variants']);

        $outOfStock = $this->findBy($product['variants'], 'sku', 'TEE-INK-M');
        self::assertNotNull($outOfStock);
        self::assertSame(0, $outOfStock['stock_quantity']);
        self::assertTrue($outOfStock['is_active']);

        $imageColorIds = array_column($product['images'], 'color_id');
        $variantColorIds = array_unique(array_map(
            static fn (array $variant): int => $variant['color']['id'],
            $product['variants'],
        ));
        foreach ($variantColorIds as $colorId) {
            self::assertContains($colorId, $imageColorIds);
        }
    }

    public function testProductDetailByIdMatchesSlugLookupAndUnknownProductsAreNotFound(): void
    {
        $bySlug = $this->successfulData('/api/v1/products/slug/ao-thun-relax');
        $byId = $this->successfulData('/api/v1/products/' . rawurlencode($bySlug['id']));
        self::assertSame($bySlug, $byId);

        foreach (['/api/v1/products/slug/no-such-product', '/api/v1/products/999999999'] as $path) {
            $response = $this->request($path);
            self::assertSame(404, $response['status']);
            self::assertFalse($response['json']['success']);
            self::assertNull($response['json']['data']);
            self::assertSame('PRODUCT_NOT_FOUND', $response['json']['error']['code']);
            self::assertArrayHasKey('meta', $response['json']);
        }
    }

    public function testStorefrontSettingsExposeOnlyThePublicAllowlist(): void
    {
        $settings = $this->successfulData('/api/v1/storefront/settings');
        $keys = array_keys($settings);
        sort($keys);

        $expected = [
            'return_policy',
            'shipping_flat_fee',
            'store_address',
            'store_email',
            'store_name',
            'store_phone',
        ];
        sort($expected);
        self::assertSame($expected, $keys);
        self::assertMatchesRegularExpression('/^\d+\.\d{2}$/', $settings['shipping_flat_fee']);
    }

    public function testInvalidCatalogQueriesReturnValidationEnvelope(): void
    {
        foreach ([
            '/api/v1/products?page=0',
            '/api/v1/products?limit=101',
            '/api/v1/products?sort_by=name%20DESC',
            '/api/v1/products?min_price=not-a-price',
        ] as $path) {
            $response = $this->request($path);
            self::assertSame(422, $response['status']);
            self::assertFalse($response['json']['success']);
            self::assertNull($response['json']['data']);
            self::assertSame('VALIDATION_ERROR', $response['json']['error']['code']);
            self::assertStringNotContainsString('SQLSTATE', $response['body']);
            self::assertStringNotContainsString('PDOException', $response['body']);
        }
    }

    /** @return array{status: int, body: string, json: array<string, mixed>} */
    private function request(string $path): array
    {
        $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:18080';
        $curl = curl_init(rtrim($baseUrl, '/') . $path);
        self::assertNotFalse($curl);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
        ]);

        $body = curl_exec($curl);
        $error = curl_error($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        self::assertIsString($body, $error);

        return [
            'status' => $status,
            'body' => $body,
            'json' => json_decode($body, true, 512, JSON_THROW_ON_ERROR),
        ];
    }

    /** @param array{status: int, body: string, json: array<string, mixed>} $response */
    private function assertSuccess(array $response): void
    {
        self::assertSame(200, $response['status'], $response['body']);
        self::assertTrue($response['json']['success']);
        self::assertNull($response['json']['error']);
        self::assertArrayHasKey('data', $response['json']);
        self::assertArrayHasKey('meta', $response['json']);
    }

    /** @return array<mixed> */
    private function successfulData(string $path): array
    {
        $response = $this->request($path);
        $this->assertSuccess($response);

        return $response['json']['data'];
    }

    /** @param list<array<string, mixed>> $rows @return array<string, mixed>|null */
    private function findBy(array $rows, string $field, string $value): ?array
    {
        foreach ($rows as $row) {
            if (($row[$field] ?? null) === $value) {
                return $row;
            }
        }

        return null;
    }
}
