<?php

declare(strict_types=1);

namespace App\Modules\Admin\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Admin\Service\AdminCatalogService;

final readonly class AdminCatalogController
{
    public function __construct(private AdminCatalogService $catalog)
    {
    }

    public function categories(Request $request): JsonResponse
    {
        $result = $this->catalog->categories($request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function category(array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->category($params['category_id'] ?? ''));
    }

    public function createCategory(Request $request): JsonResponse
    {
        return JsonResponse::created($this->catalog->createCategory($request->body));
    }

    public function updateCategory(Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->updateCategory($params['category_id'] ?? '', $request->body));
    }

    public function deactivateCategory(array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->deactivateCategory($params['category_id'] ?? ''));
    }

    public function products(Request $request): JsonResponse
    {
        $result = $this->catalog->products($request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function product(array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->product($params['product_id'] ?? ''));
    }

    public function createProduct(Request $request): JsonResponse
    {
        return JsonResponse::created($this->catalog->createProduct($request->body));
    }

    public function updateProduct(Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->updateProduct($params['product_id'] ?? '', $request->body));
    }

    public function deactivateProduct(array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->deactivateProduct($params['product_id'] ?? ''));
    }

    public function variants(Request $request, array $params): JsonResponse
    {
        $result = $this->catalog->variants($params['product_id'] ?? '', $request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function createVariant(Request $request, array $params): JsonResponse
    {
        return JsonResponse::created($this->catalog->createVariant($params['product_id'] ?? '', $request->body));
    }

    public function updateVariant(Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->updateVariant($params['variant_id'] ?? '', $request->body));
    }

    public function deactivateVariant(array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->deactivateVariant($params['variant_id'] ?? ''));
    }

    public function colors(Request $request): JsonResponse
    {
        $result = $this->catalog->lookups('colors', $request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function sizes(Request $request): JsonResponse
    {
        $result = $this->catalog->lookups('sizes', $request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function uploadImage(Request $request, array $params): JsonResponse
    {
        return JsonResponse::created($this->catalog->uploadImage(
            $params['product_id'] ?? '',
            $request->body,
            $request->files['file'] ?? [],
        ));
    }

    public function updateImage(Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->updateImage(
            $params['product_id'] ?? '',
            $params['image_id'] ?? '',
            $request->body,
        ));
    }

    public function deleteImage(array $params): JsonResponse
    {
        return JsonResponse::success($this->catalog->deleteImage(
            $params['product_id'] ?? '',
            $params['image_id'] ?? '',
        ));
    }
}
