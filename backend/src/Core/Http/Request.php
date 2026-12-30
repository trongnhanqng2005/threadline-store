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
        public array $body = [],
        public array $files = [],
        public string $rawBody = '',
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

        $contentType = strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? ''));
        $rawBody = '';
        if (str_starts_with($contentType, 'multipart/form-data')) {
            $body = $_POST;
        } else {
            $rawBody = file_get_contents('php://input');
            $body = [];
            if ($rawBody !== false && trim($rawBody) !== '') {
                $decoded = json_decode($rawBody, true);
                if (!is_array($decoded)) {
                    throw new \App\Core\Exception\BadRequestException();
                }
                $body = $decoded;
            }
        }

        return new self(
            strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'),
            explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0],
            $headers,
            $_GET,
            $body,
            $_FILES,
            $rawBody === false ? '' : $rawBody,
        );
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }
}
