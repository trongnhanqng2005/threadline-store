<?php

declare(strict_types=1);

namespace App\Core\Http;

use stdClass;

final readonly class JsonResponse
{
    private function __construct(private int $status, private ?array $body, private array $headers = [])
    {
    }

    public static function success(array $data, array $meta = [], int $status = 200): self
    {
        return new self($status, [
            'success' => true,
            'data' => $data,
            'error' => null,
            'meta' => $meta === [] ? new stdClass() : $meta,
        ]);
    }

    public static function created(array $data): self
    {
        return self::success($data, [], 201);
    }

    public static function validationError(array $fields): self
    {
        return new self(422, [
            'success' => false,
            'data' => null,
            'error' => [
                'code' => 'VALIDATION_ERROR',
                'message' => 'Dữ liệu truy vấn chưa hợp lệ.',
                'details' => ['fields' => $fields],
            ],
            'meta' => new stdClass(),
        ]);
    }

    public static function error(
        int $status,
        string $code,
        string $message,
        array $headers = [],
        array $details = [],
    ): self
    {
        return new self($status, [
            'success' => false,
            'data' => null,
            'error' => ['code' => $code, 'message' => $message, 'details' => $details === [] ? new stdClass() : $details],
            'meta' => new stdClass(),
        ], $headers);
    }

    public static function noContent(): self
    {
        return new self(204, null);
    }

    public function send(): void
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            header("$name: $value");
        }
        if ($this->body !== null) {
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode($this->body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        }
    }
}
