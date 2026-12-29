<?php

declare(strict_types=1);

use App\Core\Security\TokenService;
use PHPUnit\Framework\TestCase;
use Tests\Support\TestDatabaseGuard;

require_once __DIR__ . '/ApiTestSupport.php';

final class AdminCatalogApiTest extends TestCase
{
    use ApiTestSupport;

    public function testAdminCatalogCrudLookupsAndLogicalDeactivationPreserveContract(): void
    {
        $pdo = TestDatabaseGuard::connect();
        $adminId = (string) $pdo->query("SELECT id FROM users WHERE email='admin@threadline.local'")->fetchColumn();
        self::assertNotSame('', $adminId, 'Catalog integration requires the guarded test database seed.');
        $admin = (new TokenService())->issue($adminId)['access_token'];
        $customer = $this->registerUser(bin2hex(random_bytes(6)));
        self::assertSame(401, $this->request('/api/v1/admin/categories')['status']);
        self::assertSame(403, $this->request('/api/v1/admin/categories', 'GET', null, $this->bearer($customer['access_token']))['status']);

        $suffix = bin2hex(random_bytes(5));
        $category = $this->request('/api/v1/admin/categories', 'POST', [
            'name' => 'Integration ' . $suffix, 'slug' => 'integration-' . $suffix, 'sort_order' => 8,
        ], $this->bearer($admin));
        self::assertSame(201, $category['status'], $category['body']);
        $categoryId = $category['json']['data']['id'];
        self::assertSame(200, $this->request('/api/v1/admin/categories/' . $categoryId, 'GET', null, $this->bearer($admin))['status']);
        $updatedCategory = $this->request('/api/v1/admin/categories/' . $categoryId, 'PATCH', ['is_active' => false], $this->bearer($admin));
        self::assertSame(200, $updatedCategory['status'], $updatedCategory['body']);
        $deactivatableCategory = $this->request('/api/v1/admin/categories', 'POST', [
            'name' => 'Unused Integration ' . $suffix, 'slug' => 'unused-integration-' . $suffix,
        ], $this->bearer($admin));
        self::assertSame(201, $deactivatableCategory['status']);
        $deactivated = $this->request('/api/v1/admin/categories/' . $deactivatableCategory['json']['data']['id'], 'DELETE', null, $this->bearer($admin));
        self::assertSame(200, $deactivated['status'], $deactivated['body']);
        self::assertFalse($deactivated['json']['data']['is_active']);

        $product = $this->request('/api/v1/admin/products', 'POST', [
            'category_id' => $categoryId, 'name' => 'Integration Tee ' . $suffix,
            'slug' => 'integration-tee-' . $suffix, 'description' => 'fixture', 'status' => 'draft',
        ], $this->bearer($admin));
        self::assertSame(201, $product['status'], $product['body']);
        $productId = $product['json']['data']['id'];
        self::assertIsString($productId);

        $filtered = $this->request('/api/v1/admin/products?category_id=' . $categoryId . '&status=draft&page=1&limit=1', 'GET', null, $this->bearer($admin));
        self::assertSame(200, $filtered['status'], $filtered['body']);
        self::assertSame($productId, $filtered['json']['data'][0]['id']);

        $color = $this->request('/api/v1/admin/colors?page=1&limit=1', 'GET', null, $this->bearer($admin));
        $size = $this->request('/api/v1/admin/sizes?page=1&limit=1', 'GET', null, $this->bearer($admin));
        self::assertSame(200, $color['status']);
        self::assertSame(200, $size['status']);
        self::assertSame(405, $this->request('/api/v1/admin/colors', 'POST', [], $this->bearer($admin))['status']);
        self::assertSame(405, $this->request('/api/v1/admin/sizes', 'POST', [], $this->bearer($admin))['status']);
        $variant = $this->request('/api/v1/admin/products/' . $productId . '/variants', 'POST', [
            'color_id' => $color['json']['data'][0]['id'], 'size_id' => $size['json']['data'][0]['id'],
            'sku' => 'INT-' . strtoupper($suffix), 'price' => '120.5', 'stock_quantity' => 3,
        ], $this->bearer($admin));
        self::assertSame(201, $variant['status'], $variant['body']);
        self::assertSame('120.50', $variant['json']['data']['price']);
        self::assertSame(200, $this->request('/api/v1/admin/variants/' . $variant['json']['data']['id'], 'PATCH', [
            'price' => '121.00', 'stock_quantity' => 4,
        ], $this->bearer($admin))['status']);
        $duplicateSku = $this->request('/api/v1/admin/products/' . $productId . '/variants', 'POST', [
            'color_id' => $color['json']['data'][0]['id'], 'size_id' => $size['json']['data'][0]['id'],
            'sku' => 'INT-' . strtoupper($suffix), 'price' => '120.50', 'stock_quantity' => 3,
        ], $this->bearer($admin));
        self::assertSame(409, $duplicateSku['status']);
        $duplicateCombination = $this->request('/api/v1/admin/products/' . $productId . '/variants', 'POST', [
            'color_id' => $color['json']['data'][0]['id'], 'size_id' => $size['json']['data'][0]['id'],
            'sku' => 'INT-OTHER-' . strtoupper($suffix), 'price' => '120.50', 'stock_quantity' => 3,
        ], $this->bearer($admin));
        self::assertSame(409, $duplicateCombination['status']);
        self::assertSame(404, $this->request('/api/v1/admin/products/' . $productId . '/variants', 'POST', [
            'color_id' => 2147483647, 'size_id' => $size['json']['data'][0]['id'],
            'sku' => 'INT-MISSING-' . strtoupper($suffix), 'price' => '1.00', 'stock_quantity' => 0,
        ], $this->bearer($admin))['status']);
        self::assertSame(200, $this->request('/api/v1/admin/variants/' . $variant['json']['data']['id'], 'DELETE', null, $this->bearer($admin))['status']);
        self::assertSame(409, $this->request('/api/v1/admin/categories/' . $categoryId, 'DELETE', null, $this->bearer($admin))['status']);

        $productPatch = $this->request('/api/v1/admin/products/' . $productId, 'PATCH', [
            'name' => 'Updated Integration Tee ' . $suffix, 'description' => 'updated',
        ], $this->bearer($admin));
        self::assertSame(200, $productPatch['status'], $productPatch['body']);
        $inactive = $this->request('/api/v1/admin/products/' . $productId, 'DELETE', null, $this->bearer($admin));
        self::assertSame(200, $inactive['status'], $inactive['body']);
        self::assertSame('inactive', $inactive['json']['data']['status']);

        $pdo->prepare('DELETE FROM product_variants WHERE product_id=:id')->execute(['id' => $productId]);
        $pdo->prepare('DELETE FROM products WHERE id=:id')->execute(['id' => $productId]);
        $pdo->prepare('DELETE FROM categories WHERE id=:id')->execute(['id' => $categoryId]);
        $pdo->prepare('DELETE FROM categories WHERE id=:id')->execute(['id' => $deactivatableCategory['json']['data']['id']]);
    }

    public function testUploadRejectsBenignSpoofedContentAndAcceptsGenuinePng(): void
    {
        $pdo = TestDatabaseGuard::connect();
        $adminId = (string) $pdo->query("SELECT id FROM users WHERE email='admin@threadline.local'")->fetchColumn();
        $admin = (new TokenService())->issue($adminId)['access_token'];
        $product = $this->request('/api/v1/products/slug/ao-thun-relax');
        self::assertSame(200, $product['status']);
        $productId = $product['json']['data']['id'];
        $adminColors = $this->request('/api/v1/admin/colors?limit=100', 'GET', null, $this->bearer($admin));
        $productColorIds = array_map(static fn (array $variant): int => $variant['color']['id'], $product['json']['data']['variants']);
        $unownedColorId = null;
        foreach ($adminColors['json']['data'] as $candidateColor) {
            if (!in_array($candidateColor['id'], $productColorIds, true)) {
                $unownedColorId = $candidateColor['id'];
                break;
            }
        }
        $temporaryDirectory = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . '.artifacts' .
            DIRECTORY_SEPARATOR . 'opencode' . DIRECTORY_SEPARATOR . 'catalog-test';
        if (!is_dir($temporaryDirectory)) mkdir($temporaryDirectory, 0750, true);
        $valid = $temporaryDirectory . DIRECTORY_SEPARATOR . 'threadline-' . bin2hex(random_bytes(6)) . '.png';
        $jpeg = $temporaryDirectory . DIRECTORY_SEPARATOR . 'threadline-' . bin2hex(random_bytes(6)) . '.jpg';
        $webp = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'frontend' . DIRECTORY_SEPARATOR . 'public' .
            DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'ao-thun-relax-ink.webp';
        $invalid = $temporaryDirectory . DIRECTORY_SEPARATOR . 'threadline-' . bin2hex(random_bytes(6)) . '.jpg';
        $oversize = $temporaryDirectory . DIRECTORY_SEPARATOR . 'threadline-' . bin2hex(random_bytes(6)) . '.txt';
        file_put_contents($valid, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a1cAAAAASUVORK5CYII=', true));
        file_put_contents($jpeg, base64_decode('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAv/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/AB//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAECAQE/AB//xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oACAEDAQE/AB//2Q==', true));
        file_put_contents($invalid, 'harmless plain text fixture');
        file_put_contents($oversize, str_repeat('a', 5 * 1024 * 1024 + 1));
        $createdImageIds = [];
        try {
            $bad = $this->upload('/api/v1/admin/products/' . $productId . '/images', $invalid, 'looks-like.jpg', 'image/jpeg', [], $this->bearer($admin));
            self::assertSame(422, $bad['status']);
            $tooLarge = $this->upload('/api/v1/admin/products/' . $productId . '/images', $oversize, 'oversize.txt', 'text/plain', [], $this->bearer($admin));
            self::assertSame(413, $tooLarge['status']);
            if ($unownedColorId !== null) {
                $wrongColor = $this->upload('/api/v1/admin/products/' . $productId . '/images', $valid, 'wrong-color.png', 'image/png', [
                    'color_id' => (string) $unownedColorId,
                ], $this->bearer($admin));
                self::assertSame(422, $wrongColor['status']);
            }
            $good = $this->upload('/api/v1/admin/products/' . $productId . '/images', $valid, '../untrusted.png', 'image/png', [
                'is_primary' => 'true', 'sort_order' => '17',
            ], $this->bearer($admin));
            self::assertSame(201, $good['status'], $good['body']);
            $createdImageIds[] = $good['json']['data']['id'];
            self::assertMatchesRegularExpression('~^/uploads/[a-f0-9-]{36}\.png$~', $good['json']['data']['image_url']);
            $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:18082';
            $readbackHandle = curl_init(rtrim($baseUrl, '/') . $good['json']['data']['image_url']);
            self::assertNotFalse($readbackHandle);
            curl_setopt_array($readbackHandle, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
                CURLOPT_HTTPHEADER => ['Accept: image/png'],
            ]);
            $readbackBody = curl_exec($readbackHandle);
            $readbackError = curl_error($readbackHandle);
            $readbackStatus = (int) curl_getinfo($readbackHandle, CURLINFO_RESPONSE_CODE);
            $readbackContentType = curl_getinfo($readbackHandle, CURLINFO_CONTENT_TYPE);
            curl_close($readbackHandle);
            self::assertIsString($readbackBody, $readbackError);
            self::assertSame(200, $readbackStatus);
            self::assertSame('image/png', $readbackContentType);
            self::assertSame(file_get_contents($valid), $readbackBody);
            $webpUpload = $this->upload('/api/v1/admin/products/' . $productId . '/images', $webp, 'fixture.webp', 'image/webp', [
                'sort_order' => '18',
            ], $this->bearer($admin));
            self::assertSame(201, $webpUpload['status'], $webpUpload['body']);
            $createdImageIds[] = $webpUpload['json']['data']['id'];
            $jpegUpload = $this->upload('/api/v1/admin/products/' . $productId . '/images', $jpeg, 'fixture.jpg', 'image/jpeg', [], $this->bearer($admin));
            self::assertSame(201, $jpegUpload['status'], $jpegUpload['body']);
            $createdImageIds[] = $jpegUpload['json']['data']['id'];
            $second = $this->upload('/api/v1/admin/products/' . $productId . '/images', $valid, 'second.png', 'image/png', [
                'is_primary' => 'true', 'sort_order' => '25',
            ], $this->bearer($admin));
            self::assertSame(201, $second['status'], $second['body']);
            $createdImageIds[] = $second['json']['data']['id'];
            $gallery = $this->request('/api/v1/admin/products/' . $productId, 'GET', null, $this->bearer($admin));
            $firstGalleryImage = $this->findImage($gallery['json']['data']['images'], $createdImageIds[0]);
            $secondGalleryImage = $this->findImage($gallery['json']['data']['images'], $createdImageIds[3]);
            self::assertFalse($firstGalleryImage['is_primary']);
            self::assertTrue($secondGalleryImage['is_primary']);

            $updated = $this->request('/api/v1/admin/products/' . $productId . '/images/' . $createdImageIds[1], 'PATCH', [
                'is_primary' => true, 'sort_order' => 4,
            ], $this->bearer($admin));
            self::assertSame(200, $updated['status'], $updated['body']);
            self::assertSame(4, $updated['json']['data']['sort_order']);
            $beforeDelete = $this->request('/api/v1/admin/products/' . $productId, 'GET', null, $this->bearer($admin));
            $promotionCandidates = array_values(array_filter(
                $beforeDelete['json']['data']['images'],
                static fn (array $image): bool => $image['id'] !== $createdImageIds[1],
            ));
            usort($promotionCandidates, static fn (array $left, array $right): int =>
                ((int) $left['sort_order'] <=> (int) $right['sort_order'])
                ?: ((int) $left['id'] <=> (int) $right['id'])
            );
            self::assertNotSame([], $promotionCandidates);
            $expectedPromotedImageId = $promotionCandidates[0]['id'];
            $otherProducts = $this->request('/api/v1/products?limit=100');
            $otherProductId = null;
            foreach ($otherProducts['json']['data'] as $candidate) {
                if ($candidate['id'] !== $productId) {
                    $otherProductId = $candidate['id'];
                    break;
                }
            }
            self::assertNotNull($otherProductId);
            self::assertSame(404, $this->request(
                '/api/v1/admin/products/' . $otherProductId . '/images/' . $createdImageIds[1],
                'DELETE',
                null,
                $this->bearer($admin),
            )['status']);
            $deleted = $this->request('/api/v1/admin/products/' . $productId . '/images/' . $createdImageIds[1], 'DELETE', null, $this->bearer($admin));
            self::assertSame(200, $deleted['status'], $deleted['body']);
            $promoted = $this->request('/api/v1/admin/products/' . $productId, 'GET', null, $this->bearer($admin));
            self::assertTrue($this->findImage($promoted['json']['data']['images'], $expectedPromotedImageId)['is_primary']);
        } finally {
            foreach ($createdImageIds as $imageId) {
                $this->request('/api/v1/admin/products/' . $productId . '/images/' . $imageId, 'DELETE', null, $this->bearer($admin));
            }
            @unlink($valid);
            @unlink($jpeg);
            @unlink($invalid);
            @unlink($oversize);
        }
    }

    private function findImage(array $images, string $id): array
    {
        foreach ($images as $image) {
            if ($image['id'] === $id) return $image;
        }
        self::fail('Expected uploaded image was absent from the product gallery.');
    }
}
