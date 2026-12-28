<?php

declare(strict_types=1);

namespace App\Core\Http;

use Closure;

final class Router
{
    /** @var array<string, array<string, Closure>> */
    private array $routes = [];

    public function get(string $path, Closure $handler): void
    {
        $this->routes[$path]['GET'] = $handler;
    }

    public function methodsFor(string $path): array
    {
        return array_keys($this->routes[$path] ?? []);
    }

    public function dispatch(Request $request): JsonResponse
    {
        $routes = $this->routes[$request->path] ?? [];
        if ($routes === []) {
            return JsonResponse::error(404, 'NOT_FOUND', 'Không tìm thấy đường dẫn.');
        }

        $handler = $routes[$request->method] ?? null;
        if ($handler === null) {
            return JsonResponse::error(405, 'METHOD_NOT_ALLOWED', 'Phương thức không được hỗ trợ.', [
                'Allow' => implode(', ', array_keys($routes)),
            ]);
        }

        return $handler($request);
    }
}
