<?php

declare(strict_types=1);

namespace App\Modules\Customer\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Customer\Service\AddressService;

final readonly class AddressController
{
    public function __construct(private AddressService $service)
    {
    }

    public function list(array $user, Request $request): JsonResponse
    {
        $result = $this->service->list((string) $user['id'], $request->query);
        return JsonResponse::success($result['data'], $result['meta']);
    }

    public function get(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->get((string) $user['id'], $params['address_id'] ?? ''));
    }

    public function create(array $user, Request $request): JsonResponse
    {
        return JsonResponse::created($this->service->create((string) $user['id'], $request->body));
    }

    public function update(array $user, Request $request, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->update((string) $user['id'], $params['address_id'] ?? '', $request->body));
    }

    public function setDefault(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->setDefault((string) $user['id'], $params['address_id'] ?? ''));
    }

    public function delete(array $user, array $params): JsonResponse
    {
        return JsonResponse::success($this->service->delete((string) $user['id'], $params['address_id'] ?? ''));
    }
}
