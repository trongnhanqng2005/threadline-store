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
        $this->add('GET', $path, $handler);
    }

    public function post(string $path, Closure $handler): void
    {
        $this->add('POST', $path, $handler);
    }

    public function patch(string $path, Closure $handler): void
    {
        $this->add('PATCH', $path, $handler);
    }

    public function put(string $path, Closure $handler): void
    {
        $this->add('PUT', $path, $handler);
    }

    public function delete(string $path, Closure $handler): void
    {
        $this->add('DELETE', $path, $handler);
    }

    private function add(string $method, string $path, Closure $handler): void
    {
        $this->routes[$path][$method] = $handler;
    }

    public function methodsFor(string $path): array
    {
        $route = $this->findRoute($path);
        return $route === null ? [] : array_keys($route['methods']);
    }

    public function dispatch(Request $request): JsonResponse
    {
        $route = $this->findRoute($request->path);
        if ($route === null) {
            return JsonResponse::error(404, 'NOT_FOUND', 'Không tìm thấy đường dẫn.');
        }

        $handler = $route['methods'][$request->method] ?? null;
        if ($handler === null) {
            return JsonResponse::error(405, 'METHOD_NOT_ALLOWED', 'Phương thức không được hỗ trợ.', [
                'Allow' => implode(', ', array_keys($route['methods'])),
            ]);
        }

        return $handler($request, $route['params']);
    }

    /** @return array{methods: array<string, Closure>, params: array<string, string>}|null */
    private function findRoute(string $path): ?array
    {
        foreach ($this->routes as $routePath => $methods) {
            $params = $this->matchPath($routePath, $path);
            if ($params !== null) {
                return ['methods' => $methods, 'params' => $params];
            }
        }

        return null;
    }

    /** @return array<string, string>|null */
    private function matchPath(string $routePath, string $path): ?array
    {
        $routeSegments = explode('/', trim($routePath, '/'));
        $pathSegments = explode('/', trim($path, '/'));
        if (count($routeSegments) !== count($pathSegments)) {
            return null;
        }

        $params = [];
        foreach ($routeSegments as $index => $routeSegment) {
            if (preg_match('/^\{([a-zA-Z][a-zA-Z0-9_]*)\}$/', $routeSegment, $matches) === 1) {
                $params[$matches[1]] = rawurldecode($pathSegments[$index]);
            } elseif ($routeSegment !== $pathSegments[$index]) {
                return null;
            }
        }

        return $params;
    }
}
