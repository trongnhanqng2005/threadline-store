<?php

declare(strict_types=1);

namespace App\Modules\Admin\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Admin\Service\AdminOrderService;

final readonly class AdminOrderController
{
    public function __construct(private AdminOrderService $orders)
    {
    }

    public function list(Request $request): JsonResponse
    {
        $result = $this->orders->list($request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function detail(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->orders->detail($params['order_id'] ?? ''));
    }

    public function status(array $user, Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->orders->changeStatus($params['order_id'] ?? '', (string) $user['id'], $request->body));
    }

    public function payment(Request $request, array $params): JsonResponse
    {
        if (($request->body['payment_status'] ?? null) !== 'paid' || count($request->body) !== 1) {
            throw new \App\Core\Exception\ValidationException(['payment_status' => ['Chỉ hỗ trợ payment_status=paid.']]);
        }
        return JsonResponse::success($this->orders->markCodPaid($params['order_id'] ?? ''));
    }
}
