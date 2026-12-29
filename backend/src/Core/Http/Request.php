<?php

declare(strict_types=1);

namespace App\Core\Http;

final readonly class Request
{
    public function __construct(
        public string $method,
        public string $path,
        private array $headers,
        public array $query = [],
    ) {
    }

    public static function fromGlobals(): self
    {
        $headers = [];
        foreach ($_SERVER as $name => $value) {
            if (str_starts_with($name, 'HTTP_')) {
                $headers[strtolower(str_replace('_', '-', substr($name, 5)))] = $value;
            }
        }

        return new self(
            strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'),
            explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0],
            $headers,
            $_GET,
        );
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }
}
