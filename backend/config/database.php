<?php

declare(strict_types=1);

$env = static function (string $key, string $default): string {
    $value = getenv($key);
    return $value !== false ? $value : ($_ENV[$key] ?? $_SERVER[$key] ?? $default);
};

return [
    'host' => $env('DB_HOST', '127.0.0.1'),
    'port' => $env('DB_PORT', '3306'),
    'name' => $env('DB_DATABASE', 'threadline_store'),
    'username' => $env('DB_USERNAME', 'threadline'),
    'password' => $env('DB_PASSWORD', ''),
];
