<?php

declare(strict_types=1);

use Tests\Support\TestDatabaseGuard;

$backendRoot = dirname(__DIR__, 2);
require $backendRoot . '/vendor/autoload.php';
require __DIR__ . '/TestDatabaseGuard.php';

if ($argc !== 3 || preg_match('/^[1-9][0-9]*$/', $argv[1]) !== 1 || filter_var($argv[2], FILTER_VALIDATE_EMAIL) === false) {
    fwrite(STDERR, "Usage: php prepare-manual-reconciliation-e2e.php <payment-id> <staff-fixture-email>\n");
    exit(2);
}

try {
    TestDatabaseGuard::loadLocalTestEnvironment();
    TestDatabaseGuard::verifyApiServer();
    $pdo = TestDatabaseGuard::connect();
    $paymentId = $argv[1];
    $statement = $pdo->prepare(
        "UPDATE payments SET payment_link_id=NULL, checkout_url=NULL, qr_code=NULL,
         create_claimed_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 16 MINUTE)
         WHERE id=:id AND status='pending' AND payment_link_id IS NOT NULL"
    );
    $statement->execute(['id' => $paymentId]);
    if ($statement->rowCount() !== 1) {
        throw new RuntimeException('The unique pending PayOS attempt was not eligible for the fixture.');
    }

    TestDatabaseGuard::verifyApiServer();
    $pdo = TestDatabaseGuard::connect();
    $staff = $pdo->prepare(
        "UPDATE users SET role_id=(SELECT id FROM roles WHERE code='staff')
         WHERE email=:email AND role_id=(SELECT id FROM roles WHERE code='customer')"
    );
    $staff->execute(['email' => $argv[2]]);
    if ($staff->rowCount() !== 1) {
        throw new RuntimeException('The unique API-created customer could not become the staff fixture.');
    }

    TestDatabaseGuard::verifyApiServer();
    TestDatabaseGuard::connect();
    putenv('APP_ENV=test');
    putenv('PAYOS_DRIVER=mock');
    $command = [PHP_BINARY, $backendRoot . '/scripts/expire-payments.php', '--limit=1000'];
    $pipes = [];
    $process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    if (!is_resource($process)) {
        throw new RuntimeException('Could not start the guarded expiry worker.');
    }
    fclose($pipes[0]);
    $stdout = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[2]);
    $exitCode = proc_close($process);
    if ($exitCode !== 0 || !is_string($stdout) || preg_match('/Queued [0-9]+ unresolved PayOS create\(s\)/', $stdout) !== 1) {
        throw new RuntimeException('Guarded expiry worker did not queue exactly the fixture attempt: ' . trim((string) $stderr));
    }
    TestDatabaseGuard::verifyApiServer();
    $pdo = TestDatabaseGuard::connect();
    $queued = $pdo->prepare("SELECT COUNT(*) FROM payment_reconciliation_queue WHERE payment_id=:payment_id AND status='open'");
    $queued->execute(['payment_id' => $paymentId]);
    if ((int) $queued->fetchColumn() !== 1) {
        throw new RuntimeException('The worker did not queue the intended unique payment attempt.');
    }
    fwrite(STDOUT, "Prepared one unresolved PayOS reconciliation case.\n");
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
