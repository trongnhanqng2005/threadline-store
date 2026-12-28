<?php

declare(strict_types=1);

$origins = getenv('CORS_ALLOWED_ORIGINS');
if ($origins === false) {
    $origins = $_ENV['CORS_ALLOWED_ORIGINS'] ?? $_SERVER['CORS_ALLOWED_ORIGINS'] ?? '';
}

return [
    'cors_allowed_origins' => array_values(array_filter(array_map('trim', explode(',', $origins)))),
];
