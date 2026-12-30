<?php

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/vendor/autoload.php';
require_once __DIR__ . '/TestDatabaseGuard.php';

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';

try {
    \Tests\Support\TestDatabaseGuard::loadLocalTestEnvironment();
    \Tests\Support\TestDatabaseGuard::connect();
} catch (Throwable) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"success":false,"error":{"code":"TEST_DATABASE_GUARD_REJECTED","message":"Test API database verification failed."}}';
    return true;
}

putenv('APP_ENV=test');
putenv('PAYOS_DRIVER=mock');
if (getenv('PAYOS_CHECKSUM_KEY') === false) putenv('PAYOS_CHECKSUM_KEY=threadline-test-payos-checksum');
if (getenv('PAYOS_RETURN_URL') === false) putenv('PAYOS_RETURN_URL=http://127.0.0.1:5173/account/orders/{orderId}/payment?source=payos');
if (getenv('PAYOS_CANCEL_URL') === false) putenv('PAYOS_CANCEL_URL=http://127.0.0.1:5173/account/orders/{orderId}/payment?source=payos');
$_ENV['APP_ENV'] = 'test';
$_ENV['PAYOS_DRIVER'] = 'mock';
$_ENV['PAYOS_CHECKSUM_KEY'] = getenv('PAYOS_CHECKSUM_KEY');

if ($path === '/__test/ready') {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo '{"status":"ready","database":"threadline_store_test"}';
    return true;
}

require dirname(__DIR__, 2) . '/public/index.php';
