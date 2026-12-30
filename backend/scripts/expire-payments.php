<?php

declare(strict_types=1);

use App\Core\Database\Database;
use App\Modules\Payment\Repository\PaymentRepository;
use App\Modules\Payment\Service\PaymentService;
use App\Payment\Gateway\MockPaymentGateway;
use App\Payment\Gateway\PayosClient;
use App\Payment\Gateway\PayosWebhookVerifier;
use Dotenv\Dotenv;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$root = dirname(__DIR__);
require $root . '/vendor/autoload.php';
Dotenv::createImmutable($root)->safeLoad();
$limit = 100;
foreach (array_slice($argv, 1) as $argument) {
    if (preg_match('/^--limit=([1-9][0-9]{0,3})$/', $argument, $matches) !== 1) {
        fwrite(STDERR, "Usage: php backend/scripts/expire-payments.php [--limit=1..1000]\n");
        exit(2);
    }
    $limit = min(1000, (int) $matches[1]);
}

try {
    $databaseConfig = require $root . '/config/database.php';
    $driver = getenv('PAYOS_DRIVER') ?: ($_ENV['PAYOS_DRIVER'] ?? $_SERVER['PAYOS_DRIVER'] ?? '');
    $checksumKey = getenv('PAYOS_CHECKSUM_KEY') ?: ($_ENV['PAYOS_CHECKSUM_KEY'] ?? $_SERVER['PAYOS_CHECKSUM_KEY'] ?? '');
    if ($driver === 'mock' && !(
        (getenv('APP_ENV') ?: ($_ENV['APP_ENV'] ?? $_SERVER['APP_ENV'] ?? '')) === 'test'
        && $databaseConfig['host'] === '127.0.0.1'
        && (string) $databaseConfig['port'] === '3306'
        && $databaseConfig['name'] === 'threadline_store_test'
    )) {
        throw new RuntimeException('Mock payment gateway is restricted to the guarded test database.');
    }
    $gateway = match ($driver) {
        'payos' => new PayosClient(
            getenv('PAYOS_CLIENT_ID') ?: ($_ENV['PAYOS_CLIENT_ID'] ?? $_SERVER['PAYOS_CLIENT_ID'] ?? ''),
            getenv('PAYOS_API_KEY') ?: ($_ENV['PAYOS_API_KEY'] ?? $_SERVER['PAYOS_API_KEY'] ?? ''),
            $checksumKey,
        ),
        'mock' => new MockPaymentGateway(),
        default => throw new RuntimeException('PayOS payment gateway is not configured.'),
    };
    $service = new PaymentService(
        new PaymentRepository((new Database($databaseConfig))->connection()),
        $gateway,
        new PayosWebhookVerifier($checksumKey),
        'https://threadline.invalid/return/{orderId}',
        'https://threadline.invalid/cancel/{orderId}',
    );
    $now = time();
    $queued = $service->queueUnresolvedCreates($now, $limit);
    $expired = $service->expireDue($now, $limit, false);
    fwrite(STDOUT, sprintf("Queued %d unresolved PayOS create(s); expired and cancelled %d order(s).\n", $queued, $expired));
} catch (Throwable) {
    fwrite(STDERR, "Payment expiry reconciliation failed.\n");
    exit(1);
}
