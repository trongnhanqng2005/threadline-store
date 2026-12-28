<?php

declare(strict_types=1);

namespace App\Modules\Catalog\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Catalog\Service\CatalogService;

final readonly class CatalogController
{
    public function __construct(private CatalogService $service)
    {
    }

    public function categories(Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->categories($request->query));
    }

    public function colors(): JsonResponse
    {
        return JsonResponse::success($this->service->colors());
    }

    public function sizes(Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->sizes($request->query));
    }

    public function products(Request $request): JsonResponse
    {
        $result = $this->service->products($request->query);

        return JsonResponse::success($result['data'], $result['meta']);
    }

    /** @param array<string, string> $routeParams */
    public function productById(Request $request, array $routeParams): JsonResponse
    {
        $product = $this->service->productById($routeParams['product_id'] ?? '');
        if ($product === null) {
            return JsonResponse::error(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm công khai.');
        }

        return JsonResponse::success($product);
    }

    /** @param array<string, string> $routeParams */
    public function productBySlug(Request $request, array $routeParams): JsonResponse
    {
        $product = $this->service->productBySlug($routeParams['slug'] ?? '');
        if ($product === null) {
            return JsonResponse::error(404, 'PRODUCT_NOT_FOUND', 'Không tìm thấy sản phẩm công khai.');
        }

        return JsonResponse::success($product);
    }

    public function storefrontSettings(): JsonResponse
    {
        return JsonResponse::success($this->service->storefrontSettings());
    }
}
