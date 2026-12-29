<?php

declare(strict_types=1);

namespace App\Modules\Admin\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Modules\Admin\Repository\AdminCatalogRepository;
use PDOException;

final readonly class AdminCatalogService
{
    private const IMAGE_LIMIT = 5 * 1024 * 1024;

    public function __construct(private AdminCatalogRepository $catalog)
    {
    }

    public function categories(array $query): array
    {
        $this->assertQueryFields($query, ['parent_id', 'is_active', 'page', 'limit']);
        $filters = [
            'parent_id' => $this->queryId($query, 'parent_id', true),
            'root_only' => ($query['parent_id'] ?? null) === 'null',
            'is_active' => $this->queryBoolean($query, 'is_active'),
        ];
        $page = $this->page($query);
        $result = $this->catalog->categoryList($filters, $page['limit'], $page['offset']);
        return $this->pageResult($result, $page, fn (array $row): array => [
            'id' => (int) $row['id'], 'parent_id' => $row['parent_id'] === null ? null : (int) $row['parent_id'],
            'name' => $row['name'], 'slug' => $row['slug'], 'sort_order' => (int) $row['sort_order'],
            'is_active' => (bool) $row['is_active'],
        ]);
    }

    public function category(string $id): array
    {
        $row = $this->catalog->category($this->id($id));
        if ($row === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy danh mục.');
        return $this->categoryData($row);
    }

    public function createCategory(array $input): array
    {
        $data = CatalogInputRules::normalize('category', $input);
        if (isset($data['parent_id']) && !$this->catalog->exists('categories', 'id', $data['parent_id'])) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy danh mục cha.');
        }
        try {
            $id = $this->catalog->createCategory($data);
        } catch (PDOException $error) {
            $this->duplicate($error, 'DUPLICATE_SLUG');
        }
        return $this->category($id);
    }

    public function updateCategory(string $id, array $input): array
    {
        $id = $this->id($id);
        $data = CatalogInputRules::normalize('category', $input, true);
        $this->catalog->transaction(function () use ($id, $data): void {
            $current = $this->catalog->category($id, true);
            if ($current === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy danh mục.');
            if (isset($data['parent_id']) && (
                (string) $data['parent_id'] === $id
                || !$this->catalog->exists('categories', 'id', $data['parent_id'])
                || $this->catalog->categoryIsDescendant((string) $data['parent_id'], $id)
            )) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Danh mục cha không hợp lệ.');
            }
            try {
                $this->catalog->updateCategory($id, $data);
            } catch (PDOException $error) {
                $this->duplicate($error, 'DUPLICATE_SLUG');
            }
        });
        return $this->category($id);
    }

    public function deactivateCategory(string $id): array
    {
        $id = $this->id($id);
        $this->catalog->transaction(function () use ($id): void {
            if ($this->catalog->category($id, true) === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy danh mục.');
            if ($this->catalog->categoryInUse($id)) throw new ApiException(409, 'RESOURCE_IN_USE', 'Danh mục đang được sử dụng.');
            $this->catalog->updateCategory($id, ['is_active' => false]);
        });
        return ['id' => (int) $id, 'is_active' => false];
    }

    public function products(array $query): array
    {
        $this->assertQueryFields($query, ['q', 'category_id', 'status', 'page', 'limit']);
        $filters = [
            'q' => $this->queryString($query, 'q'),
            'category_id' => $this->queryId($query, 'category_id'),
            'status' => $this->queryEnum($query, 'status', CatalogInputRules::productStatuses()),
        ];
        $page = $this->page($query);
        $result = $this->catalog->productList($filters, $page['limit'], $page['offset']);
        return $this->pageResult($result, $page, fn (array $row): array => $this->productData($row));
    }

    public function product(string $id): array
    {
        $row = $this->catalog->product($this->id($id));
        if ($row === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm.');
        $row['variants'] = array_map(fn (array $variant): array => $this->variantData($variant), $this->catalog->productVariants((string) $row['id']));
        $row['images'] = array_map(fn (array $image): array => $this->imageData($image), $this->catalog->productImages((string) $row['id']));
        return $this->productData($row);
    }

    public function createProduct(array $input): array
    {
        $data = CatalogInputRules::normalize('product', $input);
        $this->requireExists('categories', 'id', $data['category_id'], 'CATEGORY_NOT_FOUND', 'Không tìm thấy danh mục.');
        try {
            return $this->product($this->catalog->createProduct($data));
        } catch (PDOException $error) {
            $this->duplicate($error, 'DUPLICATE_SLUG');
        }
    }

    public function updateProduct(string $id, array $input): array
    {
        $id = $this->id($id);
        $data = CatalogInputRules::normalize('product', $input, true);
        if (isset($data['category_id'])) $this->requireExists('categories', 'id', $data['category_id'], 'CATEGORY_NOT_FOUND', 'Không tìm thấy danh mục.');
        if ($this->catalog->product($id) === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm.');
        try {
            $this->catalog->updateProduct($id, $data);
        } catch (PDOException $error) {
            $this->duplicate($error, 'DUPLICATE_SLUG');
        }
        return $this->product($id);
    }

    public function deactivateProduct(string $id): array
    {
        $id = $this->id($id);
        if ($this->catalog->product($id) === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy sản phẩm.');
        $this->catalog->updateProduct($id, ['status' => 'inactive']);
        return ['id' => $id, 'status' => 'inactive'];
    }

    public function variants(string $productId, array $query): array
    {
        $this->assertQueryFields($query, ['page', 'limit']);
        $productId = $this->id($productId);
        if ($this->catalog->product($productId) === null) throw new ApiException(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.');
        $page = $this->page($query);
        $result = $this->catalog->variantList($productId, $page['limit'], $page['offset']);
        return $this->pageResult($result, $page, fn (array $row): array => $this->variantData($row));
    }

    public function createVariant(string $productId, array $input): array
    {
        $productId = $this->id($productId);
        if ($this->catalog->product($productId) === null) throw new ApiException(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.');
        $data = CatalogInputRules::normalize('variant', $input);
        $data['product_id'] = $productId;
        $this->requireExists('colors', 'id', $data['color_id'], 'NOT_FOUND', 'Không tìm thấy màu sắc.');
        $this->requireExists('sizes', 'id', $data['size_id'], 'NOT_FOUND', 'Không tìm thấy kích thước.');
        try {
            return $this->variant($this->catalog->createVariant($data));
        } catch (PDOException $error) {
            $this->duplicate($error, str_contains($error->getMessage(), 'product_id') ? 'VARIANT_COMBINATION_EXISTS' : 'DUPLICATE_SKU');
        }
    }

    public function variant(string $id): array
    {
        $row = $this->catalog->variant($this->id($id));
        if ($row === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy biến thể.');
        return $this->variantData($row);
    }

    public function updateVariant(string $id, array $input): array
    {
        $id = $this->id($id);
        $data = CatalogInputRules::normalize('variant', $input, true);
        if ($this->catalog->variant($id) === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy biến thể.');
        foreach (['color_id' => 'colors', 'size_id' => 'sizes'] as $field => $table) {
            if (isset($data[$field])) $this->requireExists($table, 'id', $data[$field], 'NOT_FOUND', "Không tìm thấy $field.");
        }
        try {
            $this->catalog->updateVariant($id, $data);
        } catch (PDOException $error) {
            $this->duplicate($error, str_contains($error->getMessage(), 'product_id') ? 'VARIANT_COMBINATION_EXISTS' : 'DUPLICATE_SKU');
        }
        return $this->variant($id);
    }

    public function deactivateVariant(string $id): array
    {
        $variant = $this->variant($id);
        $this->catalog->updateVariant($id, ['is_active' => false]);
        return ['id' => $variant['id'], 'is_active' => false];
    }

    public function lookups(string $table, array $query): array
    {
        $this->assertQueryFields($query, ['page', 'limit']);
        $page = $this->page($query);
        $result = $this->catalog->lookupList($table, $page['limit'], $page['offset']);
        $rows = array_map(static function (array $row) use ($table): array {
            $data = ['id' => (int) $row['id'], 'name' => $row['name']];
            if ($table === 'colors') $data['hex_code'] = $row['hex_code'];
            if ($table === 'sizes') $data['sort_order'] = (int) $row['sort_order'];
            return $data;
        }, $result['rows']);
        return $this->pageResult(['rows' => $rows, 'total' => $result['total']], $page, static fn (array $row): array => $row);
    }

    public function uploadImage(string $productId, array $input, array $file): array
    {
        $productId = $this->id($productId);
        if ($this->catalog->product($productId) === null) throw new ApiException(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm.');
        if (isset($input['is_primary']) && is_string($input['is_primary'])) {
            $input['is_primary'] = match ($input['is_primary']) {
                'true', '1' => true,
                'false', '0' => false,
                default => $input['is_primary'],
            };
        }
        $data = CatalogInputRules::normalize('image', $input);
        if (isset($data['color_id'])) {
            $this->requireExists('colors', 'id', $data['color_id'], 'NOT_FOUND', 'Không tìm thấy màu sắc.');
            if (!$this->catalog->productHasColor($productId, $data['color_id'])) {
                throw new ApiException(422, 'VALIDATION_ERROR', 'Màu sắc chưa được dùng bởi sản phẩm.');
            }
        }
        $uploadError = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if (in_array($uploadError, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
            throw new ApiException(413, 'FILE_TOO_LARGE', 'Tệp ảnh vượt quá giới hạn tải lên.');
        }
        if ($uploadError !== UPLOAD_ERR_OK || !isset($file['tmp_name']) || !is_file($file['tmp_name'])) {
            throw new ApiException(422, 'FILE_INVALID', 'Tệp ảnh không hợp lệ.');
        }
        $size = filesize($file['tmp_name']);
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']) ?: '';
        $error = CatalogInputRules::imageFileError($mime, $size === false ? 0 : $size);
        if ($error === 'FILE_TOO_LARGE') throw new ApiException(413, 'FILE_TOO_LARGE', 'Tệp ảnh vượt quá 5 MiB.');
        if ($error !== null) throw new ApiException(422, 'FILE_INVALID', 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP hợp lệ.');

        $extension = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'][$mime];
        $filename = self::uuid() . '.' . $extension;
        $root = $this->storageRoot();
        if (!is_dir($root) && !mkdir($root, 0750, true) && !is_dir($root)) {
            throw new ApiException(500, 'INTERNAL_ERROR', 'Không thể lưu tệp ảnh.');
        }
        $root = realpath($root);
        $target = $root === false ? '' : $root . DIRECTORY_SEPARATOR . $filename;
        $publicRoot = realpath(dirname(__DIR__, 4) . DIRECTORY_SEPARATOR . 'public');
        if ($root === false || $publicRoot === false
            || str_starts_with(strtolower($root . DIRECTORY_SEPARATOR), strtolower($publicRoot . DIRECTORY_SEPARATOR))
            || !str_starts_with($target, $root . DIRECTORY_SEPARATOR)) {
            throw new ApiException(500, 'INTERNAL_ERROR', 'Không thể lưu tệp ảnh.');
        }
        if (!move_uploaded_file($file['tmp_name'], $target)) {
            throw new ApiException(422, 'FILE_INVALID', 'Không thể lưu tệp ảnh đã tải lên.');
        }
        $data += ['product_id' => $productId, 'image_url' => '/uploads/' . $filename];
        $data['is_primary'] ??= false;
        $data['sort_order'] ??= 0;
        try {
            $id = $this->catalog->transaction(function () use ($productId, $data): string {
                $this->catalog->lockProduct($productId);
                if ($data['is_primary']) $this->catalog->clearPrimary($productId);
                return $this->catalog->createImage($data);
            });
        } catch (\Throwable $error) {
            @unlink($target);
            throw $error;
        }
        return $this->image($id);
    }

    public function image(string $id): array
    {
        $row = $this->catalog->image($this->id($id));
        if ($row === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ảnh.');
        return $this->imageData($row);
    }

    public function updateImage(string $productId, string $imageId, array $input): array
    {
        $productId = $this->id($productId);
        $imageId = $this->id($imageId);
        $data = CatalogInputRules::normalize('image', $input, true);
            $this->catalog->transaction(function () use ($productId, $imageId, $data): void {
                $this->catalog->lockProduct($productId);
                $image = $this->catalog->image($imageId, true);
            if ($image === null || $image['product_id'] !== $productId) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ảnh thuộc sản phẩm.');
            if (isset($data['color_id'])) {
                $this->requireExists('colors', 'id', $data['color_id'], 'NOT_FOUND', 'Không tìm thấy màu sắc.');
                if (!$this->catalog->productHasColor($productId, $data['color_id'])) {
                    throw new ApiException(422, 'VALIDATION_ERROR', 'Màu sắc chưa được dùng bởi sản phẩm.');
                }
            }
            if (($data['is_primary'] ?? false) === true) $this->catalog->clearPrimary($productId);
            $this->catalog->updateImage($imageId, $data);
        });
        return $this->image($imageId);
    }

    public function deleteImage(string $productId, string $imageId): array
    {
        $productId = $this->id($productId);
        $imageId = $this->id($imageId);
        $image = $this->catalog->image($imageId);
        if ($image === null || $image['product_id'] !== $productId) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ảnh thuộc sản phẩm.');
        $path = $this->imagePath($image['image_url']);
        $quarantine = $path . '.delete-' . bin2hex(random_bytes(6));
        if (is_file($path) && !rename($path, $quarantine)) throw new ApiException(500, 'INTERNAL_ERROR', 'Không thể xóa ảnh.');
        try {
            $this->catalog->transaction(function () use ($productId, $imageId): void {
                $this->catalog->lockProduct($productId);
                $current = $this->catalog->image($imageId, true);
                if ($current === null || $current['product_id'] !== $productId) {
                    throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy ảnh thuộc sản phẩm.');
                }
                $this->catalog->deleteImage($imageId);
                if ((bool) $current['is_primary']) {
                    $candidate = CatalogInputRules::promotedImageId($this->catalog->imageCandidates($productId));
                    if ($candidate !== null) $this->catalog->updateImage($candidate, ['is_primary' => true]);
                }
            });
        } catch (\Throwable $error) {
            if (is_file($quarantine)) @rename($quarantine, $path);
            throw $error;
        }
        if (is_file($quarantine)) @unlink($quarantine);
        return ['deleted' => true];
    }

    private function page(array $query): array
    {
        $page = $this->integerQuery($query, 'page', 1, PHP_INT_MAX, 1);
        $limit = $this->integerQuery($query, 'limit', 1, 100, 20);
        if (($page - 1) > intdiv(PHP_INT_MAX, $limit)) throw new ValidationException(['page' => ['page nằm ngoài phạm vi hỗ trợ.']]);
        return ['page' => $page, 'limit' => $limit, 'offset' => ($page - 1) * $limit];
    }

    private function assertQueryFields(array $query, array $allowed): void
    {
        $unknown = array_diff(array_keys($query), $allowed);
        if ($unknown !== []) throw new ValidationException(['request' => ['Query parameter không được hỗ trợ.']]);
    }

    private function pageResult(array $result, array $page, callable $map): array
    {
        return [
            'data' => array_map($map, $result['rows']),
            'meta' => ['page' => $page['page'], 'limit' => $page['limit'], 'total' => $result['total'],
                'total_pages' => $result['total'] === 0 ? 0 : (int) ceil($result['total'] / $page['limit'])],
        ];
    }

    private function categoryData(array $row): array
    {
        return ['id' => (int) $row['id'], 'parent_id' => $row['parent_id'] === null ? null : (int) $row['parent_id'],
            'name' => $row['name'], 'slug' => $row['slug'], 'sort_order' => (int) $row['sort_order'],
            'is_active' => (bool) $row['is_active']];
    }

    private function productData(array $row): array
    {
        $row['id'] = (string) $row['id'];
        $row['category_id'] = (int) $row['category_id'];
        if (isset($row['images'])) $row['images'] = array_values($row['images']);
        return $row;
    }

    private function variantData(array $row): array
    {
        return ['id' => (string) $row['id'], 'product_id' => (string) $row['product_id'],
            'color_id' => (int) $row['color_id'], 'size_id' => (int) $row['size_id'], 'sku' => $row['sku'],
            'price' => (string) $row['price'], 'stock_quantity' => (int) $row['stock_quantity'],
            'is_active' => (bool) $row['is_active']];
    }

    private function imageData(array $row): array
    {
        return ['id' => (string) $row['id'], 'product_id' => (string) $row['product_id'],
            'color_id' => $row['color_id'] === null ? null : (int) $row['color_id'],
            'image_url' => $row['image_url'], 'is_primary' => (bool) $row['is_primary'],
            'sort_order' => (int) $row['sort_order']];
    }

    private function queryId(array $query, string $field, bool $allowNullLiteral = false): ?int
    {
        if (!array_key_exists($field, $query)) return null;
        if ($allowNullLiteral && $query[$field] === 'null') return null;
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[1-9][0-9]*$/', $value) !== 1 || (float) $value > 2147483647) {
            throw new ValidationException([$field => ["$field phải là số nguyên dương."]]);
        }
        return (int) $value;
    }

    private function queryBoolean(array $query, string $field): ?bool
    {
        if (!array_key_exists($field, $query)) return null;
        if (!in_array($query[$field], ['true', 'false'], true)) throw new ValidationException([$field => ["$field phải là true hoặc false."]]);
        return $query[$field] === 'true';
    }

    private function queryString(array $query, string $field): ?string
    {
        if (!array_key_exists($field, $query)) return null;
        if (!is_string($query[$field])) throw new ValidationException([$field => ["$field phải là chuỗi."]]);
        $value = trim($query[$field]);
        return $value === '' ? null : $value;
    }

    private function queryEnum(array $query, string $field, array $allowed): ?string
    {
        $value = $this->queryString($query, $field);
        if ($value !== null && !in_array($value, $allowed, true)) throw new ValidationException([$field => ["$field không hợp lệ."]]);
        return $value;
    }

    private function integerQuery(array $query, string $field, int $min, int $max, int $default): int
    {
        if (!array_key_exists($field, $query)) return $default;
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[0-9]+$/', $value) !== 1 || (float) $value < $min || (float) $value > $max) {
            throw new ValidationException([$field => ["$field nằm ngoài phạm vi hỗ trợ."]]);
        }
        return (int) $value;
    }

    private function id(string $id): string
    {
        if (preg_match('/^[1-9][0-9]{0,18}$/', $id) !== 1 || (float) $id > PHP_INT_MAX) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên.');
        }
        return $id;
    }

    private function requireExists(string $table, string $column, int|string $id, string $code, string $message): void
    {
        if (!$this->catalog->exists($table, $column, $id)) throw new ApiException(404, $code, $message);
    }

    private function duplicate(PDOException $error, string $code): never
    {
        if ((int) ($error->errorInfo[1] ?? 0) === 1062) throw new ApiException(409, $code, 'Dữ liệu catalog bị trùng.');
        throw $error;
    }

    private function storageRoot(): string
    {
        $configured = getenv('UPLOAD_STORAGE_PATH') ?: ($_ENV['UPLOAD_STORAGE_PATH'] ?? $_SERVER['UPLOAD_STORAGE_PATH'] ?? null);
        return is_string($configured) && $configured !== ''
            ? $configured
            : dirname(__DIR__, 4) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'uploads';
    }

    private function imagePath(string $url): string
    {
        if (preg_match('~^/uploads/([a-f0-9-]{36}\.(?:jpg|png|webp))$~', $url, $match) !== 1) {
            throw new ApiException(500, 'INTERNAL_ERROR', 'Đường dẫn ảnh không hợp lệ.');
        }
        $root = realpath($this->storageRoot());
        if ($root === false) return $this->storageRoot() . DIRECTORY_SEPARATOR . $match[1];
        $path = $root . DIRECTORY_SEPARATOR . $match[1];
        if (!str_starts_with($path, $root . DIRECTORY_SEPARATOR)) throw new ApiException(500, 'INTERNAL_ERROR', 'Đường dẫn ảnh không hợp lệ.');
        return $path;
    }

    private static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
        $hex = bin2hex($bytes);
        return substr($hex, 0, 8) . '-' . substr($hex, 8, 4) . '-' . substr($hex, 12, 4) . '-' . substr($hex, 16, 4) . '-' . substr($hex, 20);
    }
}
