<?php

declare(strict_types=1);

namespace App\Core\Middleware;

use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Core\Http\Router;

final readonly class CorsMiddleware
{
    public function __construct(private array $allowedOrigins)
    {
    }

    public function handle(Request $request, Router $router): JsonResponse
    {
        $origin = $request->header('Origin');
        $allowed = $origin !== null && $origin !== '*' && in_array($origin, $this->allowedOrigins, true);
        if ($this->allowedOrigins !== []) {
            header('Vary: Origin', false);
        }
        if ($allowed) {
            header("Access-Control-Allow-Origin: $origin");
        }

        $requestedMethod = $request->header('Access-Control-Request-Method');
        if ($request->method !== 'OPTIONS' || $origin === null || $requestedMethod === null) {
            return $router->dispatch($request);
        }

        header('Vary: Access-Control-Request-Method, Access-Control-Request-Headers', false);
        $methods = $router->methodsFor($request->path);
        if (!$allowed || !in_array($requestedMethod, $methods, true)) {
            return JsonResponse::error(403, 'FORBIDDEN', 'Yêu cầu cross-origin không được cho phép.');
        }

        header('Access-Control-Allow-Methods: ' . implode(', ', $methods));
        header('Access-Control-Allow-Headers: Authorization, Content-Type');
        return JsonResponse::noContent();
    }
}
