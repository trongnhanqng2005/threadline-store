<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/ApiTestSupport.php';

final class CartCheckoutOrdersApiTest extends TestCase
{
    use ApiTestSupport;

    public function testGuestCartMergeCheckoutCancellationAndOrderOwnership(): void
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $other = $this->registerUser(bin2hex(random_bytes(6)));
        $ownerHeaders = $this->bearer($owner['access_token']);
        $otherHeaders = $this->bearer($other['access_token']);
        $variant = $this->variant('TEE-INK-S');
        self::assertGreaterThanOrEqual(2, $variant['stock_quantity']);

        $address = $this->request('/api/v1/me/addresses', 'POST', [
            'recipient_name' => 'Checkout Owner',
            'recipient_phone' => '0900000000',
            'province' => 'Ha Noi',
            'ward' => 'Test Ward',
            'street_address' => '1 Test Street',
            'is_default' => true,
        ], $ownerHeaders);
        self::assertSame(201, $address['status'], $address['body']);

        $added = $this->request('/api/v1/me/cart/items', 'POST', [
            'variant_id' => $variant['id'],
            'quantity' => 1,
        ], $ownerHeaders);
        self::assertSame(201, $added['status'], $added['body']);
        $synced = $this->request('/api/v1/me/cart/sync', 'PUT', [
            'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
        ], $ownerHeaders);
        self::assertSame(200, $synced['status'], $synced['body']);
        self::assertSame(2, $synced['json']['data']['items'][0]['quantity']);

        $preview = $this->request('/api/v1/checkout/preview', 'POST', [
            'address_id' => $address['json']['data']['id'],
        ], $ownerHeaders);
        self::assertSame(200, $preview['status'], $preview['body']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $preview['json']['data']['quote_token']);
        self::assertSame('cod', $preview['json']['data']['payment_method']);

        $order = $this->request('/api/v1/orders', 'POST', [
            'address_id' => $address['json']['data']['id'],
            'quote_token' => $preview['json']['data']['quote_token'],
            'customer_note' => 'Call before delivery',
        ], $ownerHeaders);
        self::assertSame(201, $order['status'], $order['body']);
        self::assertSame('pending', $order['json']['data']['order_status']);
        $this->assertTimestampIsNearNow($order['json']['data']['created_at']);
        $orderId = $order['json']['data']['id'];
        try {
            $duplicateSubmit = $this->request('/api/v1/orders', 'POST', [
                'address_id' => $address['json']['data']['id'],
                'quote_token' => $preview['json']['data']['quote_token'],
            ], $ownerHeaders);
            self::assertSame(409, $duplicateSubmit['status'], $duplicateSubmit['body']);

            self::assertSame(200, $this->request('/api/v1/me/orders/' . $orderId, 'GET', null, $ownerHeaders)['status']);
            self::assertSame(404, $this->request('/api/v1/me/orders/' . $orderId, 'GET', null, $otherHeaders)['status']);
            self::assertSame(
                404,
                $this->request('/api/v1/me/orders/' . $orderId . '/status-history', 'GET', null, $otherHeaders)['status'],
            );
            self::assertSame(
                404,
                $this->request('/api/v1/me/orders/' . $orderId . '/cancellation', 'POST', [
                    'cancel_reason' => 'Foreign order',
                ], $otherHeaders)['status'],
            );

            $cancel = $this->request('/api/v1/me/orders/' . $orderId . '/cancellation', 'POST', [
                'cancel_reason' => 'Ordered wrong size',
            ], $ownerHeaders);
            self::assertSame(200, $cancel['status'], $cancel['body']);
            self::assertSame('cancel_requested', $cancel['json']['data']['order_status']);
            $history = $this->request(
                '/api/v1/me/orders/' . $orderId . '/status-history',
                'GET',
                null,
                $ownerHeaders,
            );
            self::assertSame(200, $history['status'], $history['body']);
            self::assertNotEmpty($history['json']['data']);
            $this->assertTimestampIsNearNow($history['json']['data'][array_key_last($history['json']['data'])]['created_at']);
            $repeatedCancel = $this->request('/api/v1/me/orders/' . $orderId . '/cancellation', 'POST', [
                'cancel_reason' => 'Repeated request',
            ], $ownerHeaders);
            self::assertSame(409, $repeatedCancel['status'], $repeatedCancel['body']);
            self::assertSame('INVALID_STATE_TRANSITION', $repeatedCancel['json']['error']['code']);
            self::assertSame([], $this->request('/api/v1/me/cart', 'GET', null, $ownerHeaders)['json']['data']['items']);
        } finally {
            $pdo = \Tests\Support\TestDatabaseGuard::connect();
            foreach (['order_status_histories', 'order_items'] as $table) {
                $delete = $pdo->prepare('DELETE FROM ' . $table . ' WHERE order_id = :order_id');
                $delete->execute(['order_id' => $orderId]);
            }
            $deleteOrder = $pdo->prepare('DELETE FROM orders WHERE id = :id');
            $deleteOrder->execute(['id' => $orderId]);
            $restoreStock = $pdo->prepare(
                'UPDATE product_variants SET stock_quantity = :quantity WHERE id = :id',
            );
            $restoreStock->execute(['quantity' => $variant['stock_quantity'], 'id' => $variant['id']]);
        }
    }

    public function testSyncConflictPreservesExistingCartAndQuoteIsRequired(): void
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($owner['access_token']);
        $available = $this->variant('TEE-INK-S');
        $unavailable = $this->variant('TEE-INK-M');
        self::assertSame(0, $unavailable['stock_quantity']);

        $added = $this->request('/api/v1/me/cart/items', 'POST', [
            'variant_id' => $available['id'],
            'quantity' => 1,
        ], $headers);
        self::assertSame(201, $added['status'], $added['body']);
        $operationKey = '243c9b4e-92fa-4c68-908b-a132a44e3f8a';
        $conflict = $this->request('/api/v1/me/cart/sync', 'PUT', [
            'items' => [['variant_id' => $unavailable['id'], 'quantity' => 1]],
            'idempotency_key' => $operationKey,
        ], $headers);
        self::assertSame(409, $conflict['status'], $conflict['body']);
        self::assertSame('OUT_OF_STOCK', $conflict['json']['error']['code']);
        self::assertSame('insufficient_stock', $conflict['json']['error']['details']['items'][0]['reason']);
        self::assertSame(0, $conflict['json']['error']['details']['items'][0]['available_quantity']);
        self::assertCount(1, $this->request('/api/v1/me/cart', 'GET', null, $headers)['json']['data']['items']);
        $retried = $this->request('/api/v1/me/cart/sync', 'PUT', [
            'items' => [['variant_id' => $available['id'], 'quantity' => 1]],
            'idempotency_key' => $operationKey,
        ], $headers);
        self::assertSame(200, $retried['status'], $retried['body']);
        self::assertSame(2, $retried['json']['data']['items'][0]['quantity']);

        $missingQuote = $this->request('/api/v1/orders', 'POST', ['address_id' => '1'], $headers);
        self::assertSame(422, $missingQuote['status']);
    }

    public function testCartSyncReplayIsIdempotentAndKeysAreScopedToEachCart(): void
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $other = $this->registerUser(bin2hex(random_bytes(6)));
        $variant = $this->variant('TEE-INK-S');
        self::assertGreaterThanOrEqual(3, $variant['stock_quantity']);
        $key = '4bdf27e7-75e5-4dd0-982b-b1a429aef0a5';
        $body = [
            'items' => [['variant_id' => $variant['id'], 'quantity' => 1]],
            'idempotency_key' => $key,
        ];

        $overlapping = $this->concurrentRequests(
            '/api/v1/me/cart/sync',
            $body,
            $this->bearer($owner['access_token']),
            'PUT',
        );
        self::assertCount(2, $overlapping);
        self::assertSame([200, 200], array_column($overlapping, 'status'));
        // Simulate the committed response being lost: replay the exact operation.
        $replay = $this->request('/api/v1/me/cart/sync', 'PUT', $body, $this->bearer($owner['access_token']));
        self::assertSame(200, $replay['status'], $replay['body']);
        self::assertSame(1, $replay['json']['data']['items'][0]['quantity']);

        $distinct = $this->request('/api/v1/me/cart/sync', 'PUT', [
            'items' => $body['items'],
            'idempotency_key' => 'd871acef-cc95-46e5-93f8-7fa7ed4f437b',
        ], $this->bearer($owner['access_token']));
        self::assertSame(200, $distinct['status'], $distinct['body']);
        self::assertSame(2, $distinct['json']['data']['items'][0]['quantity']);

        $otherCart = $this->request('/api/v1/me/cart/sync', 'PUT', $body, $this->bearer($other['access_token']));
        self::assertSame(200, $otherCart['status'], $otherCart['body']);
        self::assertSame(1, $otherCart['json']['data']['items'][0]['quantity']);

        $reused = $this->request('/api/v1/me/cart/sync', 'PUT', [
            'items' => [['variant_id' => $variant['id'], 'quantity' => 2]],
            'idempotency_key' => $key,
        ], $this->bearer($owner['access_token']));
        self::assertSame(409, $reused['status'], $reused['body']);
        self::assertSame('IDEMPOTENCY_KEY_REUSED', $reused['json']['error']['code']);
    }

    public function testCheckoutRejectsQuoteWhenSelectedAddressChanges(): void
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($owner['access_token']);
        $variant = $this->variant('TEE-INK-S');
        $firstAddress = $this->createAddress($headers, 'First address');
        $secondAddress = $this->createAddress($headers, 'Second address');
        $added = $this->request('/api/v1/me/cart/items', 'POST', [
            'variant_id' => $variant['id'],
            'quantity' => 1,
        ], $headers);
        self::assertSame(201, $added['status'], $added['body']);

        $preview = $this->request('/api/v1/checkout/preview', 'POST', [
            'address_id' => $firstAddress,
        ], $headers);
        self::assertSame(200, $preview['status'], $preview['body']);
        $stale = $this->request('/api/v1/orders', 'POST', [
            'address_id' => $secondAddress,
            'quote_token' => $preview['json']['data']['quote_token'],
        ], $headers);
        self::assertSame(409, $stale['status'], $stale['body']);
        self::assertSame('CHECKOUT_CHANGED', $stale['json']['error']['code']);
        self::assertArrayHasKey('quote_token', $stale['json']['error']['details']);
        self::assertCount(1, $this->request('/api/v1/me/cart', 'GET', null, $headers)['json']['data']['items']);
    }

    public function testCheckoutRejectsStalePriceWithoutLosingCart(): void
    {
        [$headers, $variant, $addressId, $preview] = $this->prepareCheckout('Stale price');
        $pdo = \Tests\Support\TestDatabaseGuard::connect();
        $priceQuery = $pdo->prepare('SELECT price FROM product_variants WHERE id = :id');
        $priceQuery->execute(['id' => $variant['id']]);
        $originalPrice = (string) $priceQuery->fetchColumn();
        $createdOrderIds = [];

        try {
            $updatePrice = $pdo->prepare('UPDATE product_variants SET price = :price WHERE id = :id');
            $updatePrice->execute(['price' => $this->increaseMoney($originalPrice), 'id' => $variant['id']]);
            $stale = $this->request('/api/v1/orders', 'POST', [
                'address_id' => $addressId,
                'quote_token' => $preview['json']['data']['quote_token'],
            ], $headers);
            if ($stale['status'] === 201) {
                $createdOrderIds[] = $stale['json']['data']['id'];
            }
            self::assertSame(409, $stale['status'], $stale['body']);
            self::assertSame('CHECKOUT_CHANGED', $stale['json']['error']['code']);
            self::assertCount(1, $this->request('/api/v1/me/cart', 'GET', null, $headers)['json']['data']['items']);
        } finally {
            $this->removeOrdersAndRestoreStock($pdo, $createdOrderIds, $variant);
            $restorePrice = $pdo->prepare('UPDATE product_variants SET price = :price WHERE id = :id');
            $restorePrice->execute(['price' => $originalPrice, 'id' => $variant['id']]);
        }
    }

    public function testCheckoutRejectsStaleShippingFeeWithoutLosingCart(): void
    {
        [$headers, $variant, $addressId, $preview] = $this->prepareCheckout('Stale fee');
        $pdo = \Tests\Support\TestDatabaseGuard::connect();
        $feeQuery = $pdo->prepare("SELECT setting_value FROM store_settings WHERE setting_key = 'shipping_flat_fee'");
        $feeQuery->execute();
        $originalFee = $feeQuery->fetchColumn();
        self::assertIsString($originalFee);
        $createdOrderIds = [];

        try {
            $updateFee = $pdo->prepare(
                "UPDATE store_settings SET setting_value = :value WHERE setting_key = 'shipping_flat_fee'",
            );
            $updateFee->execute(['value' => $this->increaseMoney($originalFee)]);
            $stale = $this->request('/api/v1/orders', 'POST', [
                'address_id' => $addressId,
                'quote_token' => $preview['json']['data']['quote_token'],
            ], $headers);
            if ($stale['status'] === 201) {
                $createdOrderIds[] = $stale['json']['data']['id'];
            }
            self::assertSame(409, $stale['status'], $stale['body']);
            self::assertSame('CHECKOUT_CHANGED', $stale['json']['error']['code']);
            self::assertCount(1, $this->request('/api/v1/me/cart', 'GET', null, $headers)['json']['data']['items']);
        } finally {
            $this->removeOrdersAndRestoreStock($pdo, $createdOrderIds, $variant);
            $restoreFee = $pdo->prepare(
                "UPDATE store_settings SET setting_value = :value WHERE setting_key = 'shipping_flat_fee'",
            );
            $restoreFee->execute(['value' => $originalFee]);
        }
    }

    public function testMissingShippingFeeIsNotSilentlyTreatedAsFreeShipping(): void
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($owner['access_token']);
        $variant = $this->variant('TEE-INK-S');
        $addressId = $this->createAddress($headers, 'Missing fee test');
        $added = $this->request('/api/v1/me/cart/items', 'POST', [
            'variant_id' => $variant['id'],
            'quantity' => 1,
        ], $headers);
        self::assertSame(201, $added['status'], $added['body']);

        $pdo = \Tests\Support\TestDatabaseGuard::connect();
        $select = $pdo->prepare(
            "SELECT setting_value, description, updated_by_user_id
             FROM store_settings WHERE setting_key = 'shipping_flat_fee'",
        );
        $select->execute();
        $setting = $select->fetch(PDO::FETCH_ASSOC);
        self::assertIsArray($setting);
        $delete = $pdo->prepare("DELETE FROM store_settings WHERE setting_key = 'shipping_flat_fee'");
        $delete->execute();
        try {
            $response = $this->request('/api/v1/checkout/preview', 'POST', [
                'address_id' => $addressId,
            ], $headers);
            self::assertSame(500, $response['status'], $response['body']);
            self::assertSame('INTERNAL_ERROR', $response['json']['error']['code']);
            self::assertStringNotContainsString('shipping_flat_fee', $response['body']);
        } finally {
            $restore = $pdo->prepare(
                "INSERT INTO store_settings (setting_key, setting_value, description, updated_by_user_id)
                 VALUES ('shipping_flat_fee', :setting_value, :description, :updated_by_user_id)",
            );
            $restore->execute([
                'setting_value' => $setting['setting_value'],
                'description' => $setting['description'],
                'updated_by_user_id' => $setting['updated_by_user_id'],
            ]);
        }
    }

    public function testCartSyncVariantLockReadSeesInventoryChangedAfterTransactionSnapshot(): void
    {
        $variant = $this->variant('TEE-INK-S');
        $firstConnection = \Tests\Support\TestDatabaseGuard::connect();
        $secondConnection = \Tests\Support\TestDatabaseGuard::connect();
        $firstConnection->beginTransaction();
        $snapshot = $firstConnection->prepare('SELECT stock_quantity FROM product_variants WHERE id = :id');
        $snapshot->execute(['id' => $variant['id']]);
        self::assertSame((int) $variant['stock_quantity'], (int) $snapshot->fetchColumn());
        $newStock = (int) $variant['stock_quantity'] + 1;

        try {
            $changeStock = $secondConnection->prepare('UPDATE product_variants SET stock_quantity = :stock WHERE id = :id');
            $changeStock->execute(['stock' => $newStock, 'id' => $variant['id']]);

            $repository = new \App\Modules\Checkout\Repository\CheckoutRepository($firstConnection);
            $lockedVariant = $repository->findVariant((string) $variant['id'], true);
            self::assertNotNull($lockedVariant);
            self::assertSame($newStock, (int) $lockedVariant['stock_quantity']);
        } finally {
            if ($firstConnection->inTransaction()) {
                $firstConnection->rollBack();
            }
            $restoreStock = $secondConnection->prepare(
                'UPDATE product_variants SET stock_quantity = :stock WHERE id = :id',
            );
            $restoreStock->execute(['stock' => $variant['stock_quantity'], 'id' => $variant['id']]);
        }
    }

    public function testOverlappingOrderSubmissionsCreateAtMostOneOrderForCart(): void
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($owner['access_token']);
        $variant = $this->variant('TEE-INK-S');
        $addressId = $this->createAddress($headers, 'Concurrent submit');
        $added = $this->request('/api/v1/me/cart/items', 'POST', [
            'variant_id' => $variant['id'],
            'quantity' => 1,
        ], $headers);
        self::assertSame(201, $added['status'], $added['body']);
        $preview = $this->request('/api/v1/checkout/preview', 'POST', ['address_id' => $addressId], $headers);
        self::assertSame(200, $preview['status'], $preview['body']);
        $body = [
            'address_id' => $addressId,
            'quote_token' => $preview['json']['data']['quote_token'],
        ];
        $orderIds = [];
        try {
            $responses = $this->concurrentRequests('/api/v1/orders', $body, $headers, 'POST');
            foreach ($responses as $response) {
                if ($response['status'] === 201 && isset($response['json']['data']['id'])) {
                    $orderIds[] = $response['json']['data']['id'];
                }
            }
            self::assertCount(2, $responses);
            $statuses = array_values(array_unique(array_column($responses, 'status')));
            sort($statuses);
            self::assertSame([201, 409], $statuses);
            self::assertCount(1, $orderIds);
        } finally {
            if ($orderIds !== []) {
                $pdo = \Tests\Support\TestDatabaseGuard::connect();
                $this->removeOrdersAndRestoreStock($pdo, $orderIds, $variant);
            }
        }
    }

    private function createAddress(array $headers, string $street): string
    {
        $response = $this->request('/api/v1/me/addresses', 'POST', [
            'recipient_name' => 'Checkout Owner',
            'recipient_phone' => '0900000000',
            'province' => 'Ha Noi',
            'ward' => 'Test Ward',
            'street_address' => $street,
        ], $headers);
        self::assertSame(201, $response['status'], $response['body']);
        return $response['json']['data']['id'];
    }

    private function prepareCheckout(string $street): array
    {
        $owner = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($owner['access_token']);
        $variant = $this->variant('TEE-INK-S');
        $addressId = $this->createAddress($headers, $street);
        $added = $this->request('/api/v1/me/cart/items', 'POST', [
            'variant_id' => $variant['id'],
            'quantity' => 1,
        ], $headers);
        self::assertSame(201, $added['status'], $added['body']);
        $preview = $this->request('/api/v1/checkout/preview', 'POST', [
            'address_id' => $addressId,
        ], $headers);
        self::assertSame(200, $preview['status'], $preview['body']);
        return [$headers, $variant, $addressId, $preview];
    }

    private function removeOrdersAndRestoreStock(PDO $pdo, array $orderIds, array $variant): void
    {
        foreach ($orderIds as $orderId) {
            foreach (['order_status_histories', 'order_items'] as $table) {
                $delete = $pdo->prepare('DELETE FROM ' . $table . ' WHERE order_id = :order_id');
                $delete->execute(['order_id' => $orderId]);
            }
            $deleteOrder = $pdo->prepare('DELETE FROM orders WHERE id = :id');
            $deleteOrder->execute(['id' => $orderId]);
        }
        $restoreStock = $pdo->prepare(
            'UPDATE product_variants SET stock_quantity = :quantity WHERE id = :id',
        );
        $restoreStock->execute(['quantity' => $variant['stock_quantity'], 'id' => $variant['id']]);
    }

    private function increaseMoney(string $amount): string
    {
        [$whole, $fraction] = explode('.', $amount);
        $minorUnits = ((int) $whole * 100) + (int) $fraction + 100;
        return intdiv($minorUnits, 100) . '.' . str_pad((string) ($minorUnits % 100), 2, '0', STR_PAD_LEFT);
    }

    private function assertTimestampIsNearNow(string $timestamp): void
    {
        self::assertEqualsWithDelta(time(), (new DateTimeImmutable($timestamp))->getTimestamp(), 5);
    }

    private function concurrentRequests(string $path, array $body, array $headers, string $method): array
    {
        $baseUrls = ['http://127.0.0.1:18082', 'http://127.0.0.1:18083'];
        foreach ($baseUrls as $baseUrl) {
            $this->assertGuardedEndpointReady($baseUrl);
        }

        $multi = curl_multi_init();
        $handles = [];
        foreach ($baseUrls as $baseUrl) {
            $handle = curl_init($baseUrl . $path);
            self::assertNotFalse($handle);
            curl_setopt_array($handle, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
                CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_HTTPHEADER => array_merge(
                    ['Accept: application/json', 'Content-Type: application/json'],
                    $headers,
                ),
                CURLOPT_POSTFIELDS => json_encode($body, JSON_THROW_ON_ERROR),
            ]);
            curl_multi_add_handle($multi, $handle);
            $handles[] = $handle;
        }

        do {
            do {
                $result = curl_multi_exec($multi, $active);
            } while ($result === CURLM_CALL_MULTI_PERFORM);
            if ($active > 0) {
                curl_multi_select($multi, 1.0);
            }
        } while ($active > 0 && $result === CURLM_OK);

        $responses = [];
        foreach ($handles as $handle) {
            $responseBody = curl_multi_getcontent($handle);
            self::assertIsString($responseBody, curl_error($handle));
            $responses[] = [
                'status' => (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE),
                'json' => json_decode($responseBody, true, 512, JSON_THROW_ON_ERROR),
            ];
            curl_multi_remove_handle($multi, $handle);
            curl_close($handle);
        }
        curl_multi_close($multi);
        return $responses;
    }

    private function assertGuardedEndpointReady(string $baseUrl): void
    {
        $curl = curl_init($baseUrl . '/__test/ready');
        self::assertNotFalse($curl);
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 3]);
        $body = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $error = curl_error($curl);
        curl_close($curl);

        self::assertIsString($body, $error);
        self::assertSame(200, $status, $baseUrl . ' readiness response: ' . $body);
        self::assertSame('{"status":"ready","database":"threadline_store_test"}', $body);
    }

    /** @return array<string, mixed> */
    private function successfulData(string $path): array
    {
        $response = $this->request($path);
        self::assertSame(200, $response['status'], $response['body']);
        self::assertArrayHasKey('data', $response['json']);
        self::assertIsArray($response['json']['data']);

        return $response['json']['data'];
    }

    private function variant(string $sku): array
    {
        $product = $this->successfulData('/api/v1/products/slug/ao-thun-relax');
        foreach ($product['variants'] as $variant) {
            if ($variant['sku'] === $sku) {
                return $variant;
            }
        }
        self::fail('Required seeded variant not found: ' . $sku);
    }
}
