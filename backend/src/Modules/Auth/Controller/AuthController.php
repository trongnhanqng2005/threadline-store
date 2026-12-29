<?php

declare(strict_types=1);

namespace App\Modules\Auth\Controller;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Modules\Auth\Service\AuthService;

final readonly class AuthController
{
    public function __construct(private AuthService $service)
    {
    }

    public function register(Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->register($request->body), [], 201);
    }

    public function login(Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->login($request->body));
    }

    public function profile(array $user): JsonResponse
    {
        return JsonResponse::success($this->service->profile($user));
    }

    public function updateProfile(array $user, Request $request): JsonResponse
    {
        return JsonResponse::success($this->service->updateProfile((string) $user['id'], $request->body));
    }

    public function logout(): JsonResponse
    {
        return JsonResponse::success(['logged_out' => true]);
    }
}
