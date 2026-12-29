<?php

declare(strict_types=1);

namespace App\Modules\Checkout\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Checkout\Service\CheckoutService;

final readonly class CheckoutController
{
    public function __construct(private CheckoutService $service)
    {
    }

    public function preview(array $user, Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->preview((string) $user['id'], $request->body));
    }

    public function createOrder(array $user, Request $request): JsonResponse
    {
        return JsonResponse::created($this->service->createOrder((string) $user['id'], $request->body));
    }

    public function listOrders(array $user, Request $request): JsonResponse
    {
        $result = $this->service->listOrders((string) $user['id'], $request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function getOrder(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->getOrder((string) $user['id'], $params['order_id'] ?? ''));
    }

    public function statusHistory(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->statusHistory((string) $user['id'], $params['order_id'] ?? ''));
    }

    public function requestCancellation(array $user, Request $request, array $params): JsonResponse
    {
        return JsonResponse::success(
            $this->service->requestCancellation((string) $user['id'], $params['order_id'] ?? '', $request->body),
        );
    }
}
