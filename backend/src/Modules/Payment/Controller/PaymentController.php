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

    public function reconciliationQueue(Request $request): JsonResponse
    {
        $page = $this->positiveQueryInt($request->query['page'] ?? 1, 1);
        $limit = $this->positiveQueryInt($request->query['limit'] ?? 20, 20);
        return JsonResponse::success($this->payments->reconciliationQueue($page, $limit));
    }

    public function resolveReconciliation(array $user, Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->resolveReconciliation(
            $params['order_id'] ?? '', (string) $user['id'], $request->body,
        ));
    }

    public function checkReconciliation(array $params): JsonResponse
    {
        return JsonResponse::success($this->payments->checkReconciliation($params['order_id'] ?? ''));
    }

    private function positiveQueryInt(mixed $value, int $default): int
    {
        if ($value === $default) return $default;
        if ((!is_int($value) && !(is_string($value) && ctype_digit($value))) || (int) $value < 1) {
            throw new \App\Core\Exception\ValidationException(['pagination' => ['Pagination values must be positive integers.']]);
        }
        return (int) $value;
    }
}
