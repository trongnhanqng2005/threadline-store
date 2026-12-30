<?php

declare(strict_types=1);

use App\Core\Security\TokenService;
use App\Modules\Checkout\Service\CheckoutRules;
use App\Modules\Payment\Repository\PaymentRepository;
use App\Payment\Gateway\MockPaymentGateway;
use App\Payment\Gateway\PayosWebhookVerifier;
use PHPUnit\Framework\TestCase;
use Tests\Support\TestDatabaseGuard;

require_once __DIR__ . '/ApiTestSupport.php';

final class PayosPaymentApiTest extends TestCase
{
    use ApiTestSupport;

    public function testSignedExactPaymentIsIdempotentAndStaffCannotFulfillOrMarkItManually(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        $foreign = $this->registerUser(bin2hex(random_bytes(6)));
        $admin = $this->adminHeaders();
        $orderId = $order['id'];
        try {
            self::assertSame(404, $this->request('/api/v1/me/orders/' . $orderId . '/payment', 'GET', null, $this->bearer($foreign['access_token']))['status']);
            $manualPay = $this->request('/api/v1/admin/orders/' . $orderId . '/payment-status', 'PATCH', ['payment_status' => 'paid'], $admin);
            self::assertSame(409, $manualPay['status'], $manualPay['body']);
            $earlyFulfillment = $this->request('/api/v1/admin/orders/' . $orderId . '/status', 'PATCH', ['order_status' => 'preparing'], $admin);
            self::assertSame(409, $earlyFulfillment['status'], $earlyFulfillment['body']);

            $payment = $this->request('/api/v1/me/orders/' . $orderId . '/payment', 'GET', null, $owner);
            self::assertSame(200, $payment['status'], $payment['body']);
            $attempt = $payment['json']['data']['attempts'][0];
            $orderCode = (int) $attempt['reference'];
            $amount = intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100);
            $linkId = $this->mockLinkId($orderCode);
            self::assertNotEmpty($attempt['checkout_url']);

            $wrongAmount = $this->signedWebhook($orderCode, $amount + 1, 'TF700001', $linkId);
            self::assertSame(422, $wrongAmount['status'], $wrongAmount['body']);
            self::assertSame('unpaid', $this->orderPaymentStatus($orderId));
            $wrongLink = $this->signedWebhook($orderCode, $amount, 'TF700001', 'mock-wrong-link');
            self::assertSame(422, $wrongLink['status'], $wrongLink['body']);
            self::assertSame('unpaid', $this->orderPaymentStatus($orderId));

            $valid = $this->signedWebhook($orderCode, $amount, 'TF700002', $linkId);
            self::assertSame(200, $valid['status'], $valid['body']);
            self::assertSame('paid', $this->orderPaymentStatus($orderId));
            $duplicate = $this->signedWebhook($orderCode, $amount, 'TF700002', $linkId);
            self::assertSame(200, $duplicate['status'], $duplicate['body']);
            $history = $this->request('/api/v1/admin/orders/' . $orderId . '/payments', 'GET', null, $admin);
            self::assertSame(200, $history['status'], $history['body']);
            self::assertCount(1, $history['json']['data']['events']);
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
            $this->removeCustomerAndOrder((string) $foreign['user']['id']);
        }
    }

    public function testCustomerCancelRestocksOnceAndLateSignedPaymentStaysCancelled(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        try {
            $cancel = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment/cancel', 'POST', [], $owner);
            self::assertSame(200, $cancel['status'], $cancel['body']);
            self::assertSame('cancelled', $cancel['json']['data']['order_status']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']));

            $attempt = $cancel['json']['data']['attempts'][0];
            $late = $this->signedWebhook((int) $attempt['reference'], intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100), 'TF700003', $this->mockLinkId((int) $attempt['reference']));
            self::assertSame(200, $late['status'], $late['body']);
            self::assertSame('cancelled', $this->orderStatus($order['id']));
            self::assertSame('unpaid', $this->orderPaymentStatus($order['id']));
            self::assertSame($stock, $this->currentStock((string) $variant['id']));

            $replayedCancel = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment/cancel', 'POST', [], $owner);
            self::assertSame(409, $replayedCancel['status']);
            $events = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['events'];
            self::assertSame('late_success', $events[0]['event_status']);
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testOfficialSignedConfirmationSampleIsAcknowledgedWithoutSettlingAnOrder(): void
    {
        $data = [
            'orderCode' => 123,
            'amount' => 3000,
            'description' => 'VQRIO123',
            'accountNumber' => '12345678',
            'reference' => 'TF230204212323',
            'transactionDateTime' => '2023-02-04 18:25:00',
            'currency' => 'VND',
            'paymentLinkId' => '124c33293c43417ab7879e14c8d9eb18',
            'code' => '00',
            'desc' => 'Thành công',
            'counterAccountBankId' => '',
            'counterAccountBankName' => '',
            'counterAccountName' => '',
            'counterAccountNumber' => '',
            'virtualAccountName' => '',
            'virtualAccountNumber' => '',
        ];
        $signature = hash_hmac('sha256', PayosWebhookVerifier::canonicalize($data), (string) getenv('PAYOS_CHECKSUM_KEY'));
        $response = $this->request('/api/v1/payments/payos/webhook', 'POST', [
            'code' => '00', 'desc' => 'success', 'success' => true, 'data' => $data, 'signature' => $signature,
        ]);
        self::assertSame(200, $response['status'], $response['body']);
        self::assertTrue($response['json']['data']['accepted']);
        self::assertTrue($response['json']['data']['confirmation_sample']);
    }

    public function testCreateClaimIsDurableAndEpochExpirySurvivesNonUtcSessionAndMissingProviderExpiry(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        $pdo = TestDatabaseGuard::connect();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $duration = strtotime($attempt['expires_at']) - strtotime($attempt['created_at']);
            self::assertGreaterThanOrEqual(898, $duration);
            self::assertLessThanOrEqual(900, $duration);
            $statement = $pdo->prepare('SELECT create_claimed_at FROM payments WHERE id=:id');
            $statement->execute(['id' => $attempt['id']]);
            self::assertNotFalse($statement->fetchColumn(), 'Provider create must have a durable claim before it runs.');

            $oldTimeZone = (string) $pdo->query('SELECT @@session.time_zone')->fetchColumn();
            try {
                $pdo->exec("SET time_zone = '+07:00'");
                $expiry = time() + 900;
                $attemptId = (new PaymentRepository($pdo))->create($order['id'], (string) random_int(100000000, 999999999999), $attempt['amount'], $expiry);
                $epoch = $pdo->prepare('SELECT UNIX_TIMESTAMP(expires_at) FROM payments WHERE id=:id');
                $epoch->execute(['id' => $attemptId]);
                self::assertSame($expiry, (int) $epoch->fetchColumn());

                $pdo->prepare('UPDATE payments SET payment_link_id=NULL, checkout_url=NULL, qr_code=NULL WHERE id=:id')->execute(['id' => $attemptId]);
                $pdo->prepare('UPDATE payments SET expires_at=FROM_UNIXTIME(:expiry) WHERE id=:id')->execute(['expiry' => $expiry, 'id' => $attemptId]);
                (new PaymentRepository($pdo))->updateLink($attemptId, 'expiry-preserved-' . $attemptId, 'https://mock.payos.invalid/checkout/preserved', 'QR', null);
                $epoch->execute(['id' => $attemptId]);
                self::assertSame($expiry, (int) $epoch->fetchColumn());
            } finally {
                $zone = $pdo->quote($oldTimeZone);
                $pdo->exec('SET time_zone = ' . $zone);
            }
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testExpiryCommandReconcilesProviderBeforeCancellingAndRestocksOnce(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $pdo = TestDatabaseGuard::connect();
            $pdo->prepare('UPDATE payments SET expires_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 1 MINUTE) WHERE id=:id')
                ->execute(['id' => $attempt['id']]);
            $command = [PHP_BINARY, dirname(__DIR__, 2) . '/scripts/expire-payments.php', '--limit=10'];
            $oldDriver = getenv('PAYOS_DRIVER');
            putenv('PAYOS_DRIVER=mock');
            try {
                $firstRun = $this->runExpiryWorker($command);
                $secondRun = $this->runExpiryWorker($command);
            } finally {
                if ($oldDriver === false) putenv('PAYOS_DRIVER'); else putenv('PAYOS_DRIVER=' . $oldDriver);
            }
            self::assertSame(0, $firstRun['exit_code'], $firstRun['stderr']);
            self::assertSame(0, $secondRun['exit_code'], $secondRun['stderr']);
            $output = $firstRun['stdout'];
            self::assertStringContainsString('expired and cancelled 1', (string) $output);
            self::assertStringContainsString('expired and cancelled 0', $secondRun['stdout']);
            self::assertSame('cancelled', $this->orderStatus($order['id']));
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testExpiryNotFoundAfterClaimKeepsOrderPendingAndStockReserved(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $pdo = TestDatabaseGuard::connect();
            $pdo->prepare('UPDATE payments SET expires_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 1 MINUTE), payment_link_id=\'not-the-provider-link\' WHERE id=:id')
                ->execute(['id' => $attempt['id']]);
            $command = [PHP_BINARY, dirname(__DIR__, 2) . '/scripts/expire-payments.php', '--limit=10'];
            $oldDriver = getenv('PAYOS_DRIVER');
            putenv('PAYOS_DRIVER=mock');
            try {
                $result = $this->runExpiryWorker($command);
            } finally {
                if ($oldDriver === false) putenv('PAYOS_DRIVER'); else putenv('PAYOS_DRIVER=' . $oldDriver);
            }
            self::assertSame(0, $result['exit_code'], $result['stderr']);
            self::assertStringContainsString('expired and cancelled 0', $result['stdout']);
            self::assertSame('pending', $this->orderStatus($order['id']));
            self::assertSame($stock - 1, $this->currentStock((string) $variant['id']));
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testStaffCanResolveQueuedNotFoundCreateWithEvidenceAndRepeatedResolutionIsIdempotent(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        $admin = $this->adminHeaders();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $pdo = TestDatabaseGuard::connect();
            $pdo->prepare("UPDATE payments SET payment_link_id=NULL, checkout_url=NULL, qr_code=NULL,
                           create_claimed_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 16 MINUTE) WHERE id=:id")
                ->execute(['id' => $attempt['id']]);
            $command = [PHP_BINARY, dirname(__DIR__, 2) . '/scripts/expire-payments.php', '--limit=10'];
            $oldDriver = getenv('PAYOS_DRIVER');
            putenv('PAYOS_DRIVER=mock');
            try {
                $run = $this->runExpiryWorker($command);
            } finally {
                if ($oldDriver === false) putenv('PAYOS_DRIVER'); else putenv('PAYOS_DRIVER=' . $oldDriver);
            }
            self::assertSame(0, $run['exit_code'], $run['stderr']);
            self::assertSame(401, $this->request('/api/v1/admin/payments/reconciliation')['status']);
            self::assertSame(403, $this->request('/api/v1/admin/payments/reconciliation', 'GET', null, $owner)['status']);
            $queue = $this->request('/api/v1/admin/payments/reconciliation?page=1&limit=10', 'GET', null, $admin);
            self::assertSame(200, $queue['status'], $queue['body']);
            self::assertSame((string) $order['id'], $queue['json']['data']['items'][0]['order_id']);
            self::assertSame((string) $attempt['reference'], $queue['json']['data']['items'][0]['payment_reference']);

            $path = '/api/v1/admin/orders/' . $order['id'] . '/payments/reconciliation/resolve';
            self::assertSame(422, $this->request($path, 'POST', ['note' => 'Reviewed provider evidence'], $admin)['status']);
            self::assertSame(403, $this->request($path, 'POST', ['evidence_source' => 'payos_dashboard', 'payment_reference' => 'PAYOS-CASE-41', 'note' => 'Reviewed provider evidence'], $owner)['status']);
            $body = ['evidence_source' => 'payos_dashboard', 'payment_reference' => 'PAYOS-CASE-41', 'note' => 'Verified payOS not-found in merchant portal.'];
            $resolved = $this->request($path, 'POST', $body, $admin);
            self::assertSame(200, $resolved['status'], $resolved['body']);
            self::assertSame('cancelled', $resolved['json']['data']['order_status']);
            self::assertSame('unpaid', $resolved['json']['data']['payment_status']);
            self::assertSame('closed_unpaid', $resolved['json']['data']['reconciliation']['status']);
            self::assertSame('payos_dashboard', $resolved['json']['data']['reconciliation']['evidence_source']);
            self::assertSame('PAYOS-CASE-41', $resolved['json']['data']['reconciliation']['evidence_reference']);
            self::assertSame($body['note'], $resolved['json']['data']['reconciliation']['staff_note']);
            self::assertArrayHasKey('resolved_by_user_id', $resolved['json']['data']['reconciliation']);
            $customerPayment = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner);
            self::assertArrayNotHasKey('evidence_source', $customerPayment['json']['data']['reconciliation']);
            self::assertArrayNotHasKey('evidence_reference', $customerPayment['json']['data']['reconciliation']);
            self::assertArrayNotHasKey('staff_note', $customerPayment['json']['data']['reconciliation']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
            self::assertSame(200, $this->request($path, 'POST', $body, $admin)['status']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
            self::assertSame(409, $this->request($path, 'POST', ['evidence_source' => 'payos_dashboard', 'payment_reference' => 'OTHER-CASE', 'note' => 'Changed'], $admin)['status']);
            self::assertSame(0, $this->request('/api/v1/admin/payments/reconciliation', 'GET', null, $admin)['json']['data']['total']);
            $late = $this->signedWebhook((int) $attempt['reference'], intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100), 'TF-MANUAL-LATE-1', $this->mockLinkId((int) $attempt['reference']));
            self::assertSame(200, $late['status'], $late['body']);
            self::assertSame('cancelled', $this->orderStatus($order['id']));
            self::assertSame('paid', $this->orderPaymentStatus($order['id']));
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
            $lateQueue = $this->request('/api/v1/admin/payments/reconciliation', 'GET', null, $admin);
            self::assertSame(1, $lateQueue['json']['data']['total']);
            self::assertSame('late_paid', $lateQueue['json']['data']['items'][0]['status']);
            $lateHistory = $this->request('/api/v1/admin/orders/' . $order['id'] . '/payments', 'GET', null, $admin);
            self::assertSame('late_paid', $lateHistory['json']['data']['reconciliation']['status']);
            self::assertSame('PAYOS-CASE-41', $lateHistory['json']['data']['reconciliation']['evidence_reference']);
            self::assertSame('payos_dashboard', $lateHistory['json']['data']['reconciliation']['evidence_source']);
            self::assertSame($body['note'], $lateHistory['json']['data']['reconciliation']['staff_note']);
            $lateFulfillment = $this->request('/api/v1/admin/orders/' . $order['id'] . '/status', 'PATCH', ['order_status' => 'preparing'], $admin);
            self::assertSame(409, $lateFulfillment['status']);
            $duplicateLate = $this->signedWebhook((int) $attempt['reference'], intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100), 'TF-MANUAL-LATE-1', $this->mockLinkId((int) $attempt['reference']));
            self::assertSame(200, $duplicateLate['status'], $duplicateLate['body']);
            self::assertTrue($duplicateLate['json']['data']['duplicate']);
            self::assertSame('cancelled', $this->orderStatus($order['id']));
            self::assertSame('paid', $this->orderPaymentStatus($order['id']));
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testManualResolutionRefusesAnActiveProviderLink(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        $admin = $this->adminHeaders();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $pdo = TestDatabaseGuard::connect();
            $insert = $pdo->prepare("INSERT INTO payment_reconciliation_queue (payment_id, status) VALUES (:payment_id, 'open')");
            $insert->execute(['payment_id' => $attempt['id']]);
            $result = $this->request('/api/v1/admin/orders/' . $order['id'] . '/payments/reconciliation/resolve', 'POST', [
                'evidence_source' => 'payos_dashboard', 'payment_reference' => 'PAYOS-ACTIVE-1', 'note' => 'Checked provider console',
            ], $admin);
            self::assertSame(409, $result['status'], $result['body']);
            self::assertSame('PAYMENT_PROVIDER_ACTIVE', $result['json']['error']['code']);
            self::assertSame('pending', $this->orderStatus($order['id']));
            self::assertSame($stock - 1, $this->currentStock((string) $variant['id']));
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testVerifiedPaidWebhookTakesPrecedenceOverManualResolution(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        $admin = $this->adminHeaders();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $pdo = TestDatabaseGuard::connect();
            $pdo->prepare("UPDATE payments SET payment_link_id=NULL, checkout_url=NULL, qr_code=NULL,
                           create_claimed_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 16 MINUTE) WHERE id=:id")
                ->execute(['id' => $attempt['id']]);
            $command = [PHP_BINARY, dirname(__DIR__, 2) . '/scripts/expire-payments.php', '--limit=10'];
            $oldDriver = getenv('PAYOS_DRIVER');
            putenv('PAYOS_DRIVER=mock');
            try {
                $run = $this->runExpiryWorker($command);
            } finally {
                if ($oldDriver === false) putenv('PAYOS_DRIVER'); else putenv('PAYOS_DRIVER=' . $oldDriver);
            }
            self::assertSame(0, $run['exit_code'], $run['stderr']);
            self::assertSame(1, $this->request('/api/v1/admin/payments/reconciliation', 'GET', null, $admin)['json']['data']['total']);
            $paid = $this->signedWebhook(
                (int) $attempt['reference'],
                intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100),
                'TF-PAID-PRECEDENCE',
                $this->mockLinkId((int) $attempt['reference']),
            );
            self::assertSame(200, $paid['status'], $paid['body']);
            $resolved = $this->request('/api/v1/admin/orders/' . $order['id'] . '/payments/reconciliation/resolve', 'POST', [
                'evidence_source' => 'payos_dashboard', 'payment_reference' => 'PAYOS-CASE-PAID', 'note' => 'Provider evidence reviewed',
            ], $admin);
            self::assertSame(409, $resolved['status'], $resolved['body']);
            self::assertSame('PAYMENT_ALREADY_PAID', $resolved['json']['error']['code']);
            self::assertSame('paid', $this->orderPaymentStatus($order['id']));
            self::assertSame('pending', $this->orderStatus($order['id']));
            self::assertSame($stock - 1, $this->currentStock((string) $variant['id']));
            self::assertSame('settled', $this->request('/api/v1/admin/orders/' . $order['id'] . '/payments', 'GET', null, $admin)['json']['data']['reconciliation']['status']);
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    public function testStaffLookupFindsLatePaidAfterManualClosureAndPreservesAudit(): void
    {
        [$order, $owner, $variant, $stock, $customerId] = $this->createPayosOrder();
        $admin = $this->adminHeaders();
        try {
            $attempt = $this->request('/api/v1/me/orders/' . $order['id'] . '/payment', 'GET', null, $owner)['json']['data']['attempts'][0];
            $pdo = TestDatabaseGuard::connect();
            $pdo->prepare("UPDATE payments SET payment_link_id=NULL, checkout_url=NULL, qr_code=NULL,
                           create_claimed_at=DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 16 MINUTE) WHERE id=:id")
                ->execute(['id' => $attempt['id']]);
            $command = [PHP_BINARY, dirname(__DIR__, 2) . '/scripts/expire-payments.php', '--limit=10'];
            $oldDriver = getenv('PAYOS_DRIVER');
            putenv('PAYOS_DRIVER=mock');
            try {
                $run = $this->runExpiryWorker($command);
            } finally {
                if ($oldDriver === false) putenv('PAYOS_DRIVER'); else putenv('PAYOS_DRIVER=' . $oldDriver);
            }
            self::assertSame(0, $run['exit_code'], $run['stderr']);
            $checkPath = '/api/v1/admin/orders/' . $order['id'] . '/payments/reconciliation/check';
            self::assertSame(401, $this->request($checkPath, 'POST')['status']);
            self::assertSame(403, $this->request($checkPath, 'POST', [], $owner)['status']);
            self::assertSame(409, $this->request($checkPath, 'POST', [], $admin)['status']);

            $body = ['evidence_source' => 'payos_support', 'payment_reference' => 'SUPPORT-CASE-88', 'note' => 'PayOS support confirmed no active link.'];
            $resolvePath = '/api/v1/admin/orders/' . $order['id'] . '/payments/reconciliation/resolve';
            $closed = $this->request($resolvePath, 'POST', $body, $admin);
            self::assertSame(200, $closed['status'], $closed['body']);
            self::assertSame('cancelled', $closed['json']['data']['order_status']);
            self::assertSame('unpaid', $closed['json']['data']['payment_status']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']));

            $paidLinkId = MockPaymentGateway::paidLinkIdFor((int) $attempt['reference']);
            $pdo->prepare('UPDATE payments SET payment_link_id=:link_id WHERE id=:id')
                ->execute(['link_id' => $paidLinkId, 'id' => $attempt['id']]);
            $latePaid = $this->request($checkPath, 'POST', [], $admin);
            self::assertSame(200, $latePaid['status'], $latePaid['body']);
            self::assertSame('cancelled', $latePaid['json']['data']['order_status']);
            self::assertSame('paid', $latePaid['json']['data']['payment_status']);
            self::assertSame('late_paid', $latePaid['json']['data']['reconciliation']['status']);
            self::assertSame('payos_support', $latePaid['json']['data']['reconciliation']['evidence_source']);
            self::assertSame('SUPPORT-CASE-88', $latePaid['json']['data']['reconciliation']['evidence_reference']);
            self::assertSame($body['note'], $latePaid['json']['data']['reconciliation']['staff_note']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
            $again = $this->request($checkPath, 'POST', [], $admin);
            self::assertSame(200, $again['status'], $again['body']);
            self::assertSame('late_paid', $again['json']['data']['reconciliation']['status']);
            self::assertSame('paid', $this->orderPaymentStatus($order['id']));
            self::assertSame($stock, $this->currentStock((string) $variant['id']));
            self::assertSame(409, $this->request($resolvePath, 'POST', $body, $admin)['status']);
        } finally {
            $this->removeCustomerAndOrder($customerId, $variant, $stock);
        }
    }

    private function createPayosOrder(): array
    {
        $variant = $this->variant('TEE-INK-S');
        $stock = (int) $variant['stock_quantity'];
        self::assertGreaterThan(0, $stock);
        $customer = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($customer['access_token']);
        $address = $this->request('/api/v1/me/addresses', 'POST', [
            'recipient_name' => 'PayOS Test', 'recipient_phone' => (string) $customer['user']['phone'],
            'province' => 'Ha Noi', 'ward' => 'Test Ward', 'street_address' => 'Payment test street',
        ], $headers);
        self::assertSame(201, $address['status'], $address['body']);
        $added = $this->request('/api/v1/me/cart/items', 'POST', ['variant_id' => $variant['id'], 'quantity' => 1], $headers);
        self::assertSame(201, $added['status'], $added['body']);
        $preview = $this->request('/api/v1/checkout/preview', 'POST', ['address_id' => $address['json']['data']['id']], $headers);
        self::assertSame(200, $preview['status'], $preview['body']);
        $created = $this->request('/api/v1/orders', 'POST', [
            'address_id' => $address['json']['data']['id'],
            'quote_token' => $preview['json']['data']['quote_token'],
            'payment_method' => 'payos',
        ], $headers);
        self::assertSame(201, $created['status'], $created['body']);
        self::assertSame('payos', $created['json']['data']['payment_method']);
        self::assertArrayHasKey('reference', $created['json']['data']['payment']);
        self::assertArrayHasKey('expires_at', $created['json']['data']['payment']);
        return [$created['json']['data'], $headers, $variant, $stock, (string) $customer['user']['id']];
    }

    private function signedWebhook(int $orderCode, int $amount, string $transactionId, string $linkId): array
    {
        $data = [
            'orderCode' => $orderCode, 'amount' => $amount, 'reference' => $transactionId,
            'code' => '00', 'desc' => 'Success', 'currency' => 'VND', 'paymentLinkId' => $linkId,
        ];
        $signature = hash_hmac('sha256', PayosWebhookVerifier::canonicalize($data), (string) getenv('PAYOS_CHECKSUM_KEY'));
        return $this->request('/api/v1/payments/payos/webhook', 'POST', ['code' => '00', 'data' => $data, 'signature' => $signature]);
    }

    private function mockLinkId(int $orderCode): string
    {
        return 'mock_' . substr(hash('sha256', 'threadline-payos-' . $orderCode), 0, 32);
    }

    private function adminHeaders(): array
    {
        $pdo = TestDatabaseGuard::connect();
        $id = (string) $pdo->query("SELECT id FROM users WHERE email='admin@threadline.local'")->fetchColumn();
        self::assertNotSame('', $id);
        return $this->bearer((new TokenService())->issue($id)['access_token']);
    }

    private function variant(string $sku): array
    {
        $response = $this->request('/api/v1/products/slug/ao-thun-relax');
        self::assertSame(200, $response['status'], $response['body']);
        foreach ($response['json']['data']['variants'] as $variant) if ($variant['sku'] === $sku) return $variant;
        self::fail('Expected seeded variant was not found.');
    }

    private function currentStock(string $variantId): int
    {
        $statement = TestDatabaseGuard::connect()->prepare('SELECT stock_quantity FROM product_variants WHERE id=:id');
        $statement->execute(['id' => $variantId]);
        return (int) $statement->fetchColumn();
    }

    private function orderStatus(string $orderId): string
    {
        $statement = TestDatabaseGuard::connect()->prepare('SELECT order_status FROM orders WHERE id=:id');
        $statement->execute(['id' => $orderId]);
        return (string) $statement->fetchColumn();
    }

    private function orderPaymentStatus(string $orderId): string
    {
        $statement = TestDatabaseGuard::connect()->prepare('SELECT payment_status FROM orders WHERE id=:id');
        $statement->execute(['id' => $orderId]);
        return (string) $statement->fetchColumn();
    }

    private function runExpiryWorker(array $command): array
    {
        $process = proc_open($command, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, dirname(__DIR__, 2));
        self::assertIsResource($process);
        fclose($pipes[0]);
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        return ['exit_code' => proc_close($process), 'stdout' => (string) $stdout, 'stderr' => (string) $stderr];
    }

    private function removeCustomerAndOrder(string $customerId, ?array $variant = null, ?int $stock = null): void
    {
        $pdo = TestDatabaseGuard::connect();
        $orders = $pdo->prepare('SELECT id FROM orders WHERE user_id=:id');
        $orders->execute(['id' => $customerId]);
        foreach ($orders->fetchAll(PDO::FETCH_COLUMN) as $orderId) {
            $pdo->prepare('DELETE FROM payment_webhook_events WHERE payos_order_code IN (SELECT payos_order_code FROM payments WHERE order_id=:id)')->execute(['id' => $orderId]);
            $pdo->prepare('DELETE FROM payment_reconciliation_queue WHERE payment_id IN (SELECT id FROM payments WHERE order_id=:id)')->execute(['id' => $orderId]);
            $pdo->prepare('DELETE FROM payments WHERE order_id=:id')->execute(['id' => $orderId]);
            $pdo->prepare('DELETE FROM order_status_histories WHERE order_id=:id')->execute(['id' => $orderId]);
            $pdo->prepare('DELETE FROM order_items WHERE order_id=:id')->execute(['id' => $orderId]);
            $pdo->prepare('DELETE FROM orders WHERE id=:id')->execute(['id' => $orderId]);
        }
        $cart = $pdo->prepare('SELECT id FROM carts WHERE user_id=:id');
        $cart->execute(['id' => $customerId]);
        if (($cartId = $cart->fetchColumn()) !== false) {
            $pdo->prepare('DELETE FROM cart_items WHERE cart_id=:id')->execute(['id' => $cartId]);
            $pdo->prepare('DELETE FROM carts WHERE id=:id')->execute(['id' => $cartId]);
        }
        $pdo->prepare('DELETE FROM user_addresses WHERE user_id=:id')->execute(['id' => $customerId]);
        $pdo->prepare('DELETE FROM password_resets WHERE user_id=:id')->execute(['id' => $customerId]);
        $pdo->prepare('DELETE FROM users WHERE id=:id')->execute(['id' => $customerId]);
        if ($variant !== null && $stock !== null) {
            $pdo->prepare('UPDATE product_variants SET stock_quantity=:stock WHERE id=:id')->execute(['stock' => $stock, 'id' => $variant['id']]);
        }
    }
}
