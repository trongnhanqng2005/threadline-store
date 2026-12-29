<?php

declare(strict_types=1);

namespace App\Modules\Checkout\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Checkout\Service\CartService;

final readonly class CartController
{
    public function __construct(private CartService $service)
    {
    }

    public function get(array $user): JsonResponse
    {
        return JsonResponse::success($this->service->get((string) $user['id']));
    }

    public function add(array $user, Request $request): JsonResponse
    {
        return JsonResponse::created($this->service->add((string) $user['id'], $request->body));
    }

    public function update(array $user, Request $request, array $params): JsonResponse
    {
        return JsonResponse::success(
            $this->service->update((string) $user['id'], $params['item_id'] ?? '', $request->body),
        );
    }

    public function delete(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->delete((string) $user['id'], $params['item_id'] ?? ''));
    }

    public function sync(array $user, Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->sync((string) $user['id'], $request->body));
    }
}
