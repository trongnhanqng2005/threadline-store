<?php

declare(strict_types=1);

use Tests\Support\TestDatabaseGuard;

$backendRoot = dirname(__DIR__, 2);
require $backendRoot . '/vendor/autoload.php';
require __DIR__ . '/TestDatabaseGuard.php';

if ($argc !== 2 || preg_match('/^[1-9][0-9]*$/', $argv[1]) !== 1) {
    fwrite(STDERR, "Usage: php set-expired-payment-e2e.php <payment-id>\n");
    exit(2);
}

try {
    TestDatabaseGuard::loadLocalTestEnvironment();
    TestDatabaseGuard::verifyApiServer();
    $pdo = TestDatabaseGuard::connect();
    $statement = $pdo->prepare("UPDATE payments SET status='expired' WHERE id=:id AND status='pending'");
    $statement->execute(['id' => $argv[1]]);
    if ($statement->rowCount() !== 1) {
        throw new RuntimeException('The unique pending payment attempt was not eligible for the expiry fixture.');
    }
    fwrite(STDOUT, "Expired one pending PayOS attempt in the guarded test database.\n");
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
