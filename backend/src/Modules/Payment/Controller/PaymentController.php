<?php

declare(strict_types=1);

namespace App\Modules\Payment\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Payment\Service\PaymentService;

final readonly class PaymentController
{
    public function __construct(private PaymentService $payments)
    {
    }

    public function get(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->get((string) $user['id'], $params['order_id'] ?? ''));
    }

    public function check(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->check((string) $user['id'], $params['order_id'] ?? ''));
    }

    public function retry(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->retry((string) $user['id'], $params['order_id'] ?? ''));
    }

    public function cancel(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->cancel((string) $user['id'], $params['order_id'] ?? ''));
    }

    public function webhook(Request $request): JsonResponse
    {
        return JsonResponse::success($this->payments->webhook($request->body, $request->rawBody));
    }

    public function staffHistory(array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->staffHistory($params['order_id'] ?? ''));
    }
}
