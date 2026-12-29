<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';
require_once __DIR__ . '/TestDatabaseGuard.php';

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
if (str_starts_with($path, '/uploads/')) {
    return false;
}

try {
    \Tests\Support\TestDatabaseGuard::loadLocalTestEnvironment();
    \Tests\Support\TestDatabaseGuard::connect();
} catch (Throwable) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"success":false,"error":{"code":"TEST_DATABASE_GUARD_REJECTED","message":"Test API database verification failed."}}';
    return true;
}

if ($path === '/__test/ready') {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo '{"status":"ready","database":"threadline_store_test"}';
    return true;
}

require dirname(__DIR__, 2) . '/public/index.php';
