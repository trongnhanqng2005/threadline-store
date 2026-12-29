<?php

declare(strict_types=1);

use App\Core\Security\TokenService;
use App\Core\Database\Database;
use PHPUnit\Framework\TestCase;
use Tests\Support\TestDatabaseGuard;

require_once __DIR__ . '/ApiTestSupport.php';

final class AdminOrdersApiTest extends TestCase
{
    use ApiTestSupport;

    public function testAdminOrderRoutesRequireStaffOrAdmin(): void
    {
        self::assertSame(401, $this->request('/api/v1/admin/orders')['status']);
        $customer = $this->registerUser(bin2hex(random_bytes(6)));
        try {
            $headers = $this->bearer($customer['access_token']);
            self::assertSame(403, $this->request('/api/v1/admin/orders', 'GET', null, $headers)['status']);
            self::assertSame(403, $this->request('/api/v1/admin/orders?order_status=unknown', 'GET', null, $headers)['status']);
        } finally {
            $this->removeTestCustomer((string) $customer['user']['id']);
        }
    }

    public function testApplicationPdoUsesBusinessTimezone(): void
    {
        TestDatabaseGuard::connect();
        $database = new Database(require dirname(__DIR__, 2) . '/config/database.php');
        $pdo = $database->connection();

        self::assertSame(TestDatabaseGuard::DATABASE, $pdo->query('SELECT DATABASE()')->fetchColumn());
        self::assertSame('+07:00', $pdo->query('SELECT @@session.time_zone')->fetchColumn());
    }

    public function testOrderFiltersSnapshotDeliveryHistoryAndCodEligibility(): void
    {
        $admin = $this->adminHeaders();
        [$order, $customerHeaders, $variant, $stock, $customerId, $customerEmail, $recipientPhone] = $this->createOrder();
        $id = $order['id'];
        try {
            $orderDate = substr((string) $order['created_at'], 0, 10);
            self::assertSame(str_replace('-', '', $orderDate), substr($order['order_code'], 4, 8));
            $listed = $this->request('/api/v1/admin/orders?q=' . rawurlencode($order['order_code']) . '&order_status=pending&payment_status=unpaid&from=' . $orderDate . '&to=' . $orderDate . '&page=1&limit=10', 'GET', null, $admin);
            self::assertSame(200, $listed['status'], $listed['body']);
            self::assertSame($id, $listed['json']['data'][0]['id']);
            self::assertSame(1, $listed['json']['meta']['page']);
            foreach ([$order['order_code'], $customerEmail, $recipientPhone] as $term) {
                $search = $this->request('/api/v1/admin/orders?' . http_build_query([
                    'q' => $term,
                    'page' => 1,
                    'limit' => 10,
                ]), 'GET', null, $admin);
                self::assertSame(200, $search['status'], $search['body']);
                self::assertContains($id, array_column($search['json']['data'], 'id'));
            }

            $detail = $this->request('/api/v1/admin/orders/' . $id, 'GET', null, $admin);
            self::assertSame(200, $detail['status'], $detail['body']);
            self::assertSame('COD Snapshot', $detail['json']['data']['recipient_name']);
            self::assertNotEmpty($detail['json']['data']['items']);
            self::assertArrayHasKey('subtotal_amount', $detail['json']['data']);
            self::assertArrayHasKey('shipping_fee', $detail['json']['data']);
            self::assertSame('pending', $detail['json']['data']['status_history'][0]['to_status']);
            self::assertSame(422, $this->request('/api/v1/admin/orders?from=2026-12-30&to=2026-12-01', 'GET', null, $admin)['status']);

            $earlyCod = $this->request('/api/v1/admin/orders/' . $id . '/payment-status', 'PATCH', ['payment_status' => 'paid'], $admin);
            self::assertSame(409, $earlyCod['status'], $earlyCod['body']);
            self::assertSame('INVALID_STATE_TRANSITION', $earlyCod['json']['error']['code']);
            $firstStep = $this->request('/api/v1/admin/orders/' . $id . '/status', 'PATCH', ['order_status' => 'preparing'], $admin);
            self::assertSame(200, $firstStep['status'], $firstStep['body']);
            $lateCancellation = $this->request('/api/v1/me/orders/' . $id . '/cancellation', 'POST', ['cancel_reason' => 'Too late'], $customerHeaders);
            self::assertSame(409, $lateCancellation['status']);
            self::assertSame('INVALID_STATE_TRANSITION', $lateCancellation['json']['error']['code']);
            foreach (['shipping', 'delivered'] as $status) {
                $changed = $this->request('/api/v1/admin/orders/' . $id . '/status', 'PATCH', ['order_status' => $status], $admin);
                self::assertSame(200, $changed['status'], $changed['body']);
            }
            $paid = $this->request('/api/v1/admin/orders/' . $id . '/payment-status', 'PATCH', ['payment_status' => 'paid'], $admin);
            self::assertSame(200, $paid['status'], $paid['body']);
            self::assertSame('paid', $paid['json']['data']['payment_status']);
            $paidAgain = $this->request('/api/v1/admin/orders/' . $id . '/payment-status', 'PATCH', ['payment_status' => 'paid'], $admin);
            self::assertSame(409, $paidAgain['status']);
            self::assertSame('INVALID_STATE_TRANSITION', $paidAgain['json']['error']['code']);
            $history = $this->request('/api/v1/admin/orders/' . $id, 'GET', null, $admin)['json']['data']['status_history'];
            self::assertSame(['pending', 'preparing', 'shipping', 'delivered'], array_column($history, 'to_status'));
        } finally {
            $this->removeTestCustomer($customerId, $variant, $stock);
        }
    }

    public function testCancellationIsVisibleOnlyWhilePendingAndCanBeResolvedOnce(): void
    {
        $admin = $this->adminHeaders();
        [$order, $customerHeaders, $variant, $stock, $customerId] = $this->createOrder();
        $id = $order['id'];
        try {
            $requested = $this->request('/api/v1/me/orders/' . $id . '/cancellation', 'POST', ['cancel_reason' => 'Khách đổi ý'], $customerHeaders);
            self::assertSame(200, $requested['status'], $requested['body']);
            self::assertSame($stock - 1, $this->currentStock((string) $variant['id']));
            $visible = $this->request('/api/v1/admin/orders?order_status=cancel_requested', 'GET', null, $admin);
            self::assertContains($id, array_column($visible['json']['data'], 'id'));
            $detail = $this->request('/api/v1/admin/orders/' . $id, 'GET', null, $admin);
            self::assertSame('Khách đổi ý', $detail['json']['data']['cancel_reason']);
            self::assertSame('Khách đổi ý', $detail['json']['data']['status_history'][1]['note']);

            $resolutions = $this->concurrentTestApiRequests(
                '/api/v1/admin/orders/' . $id . '/status',
                'PATCH',
                ['order_status' => 'cancelled'],
                $admin,
            );
            $statuses = array_column($resolutions, 'status');
            sort($statuses);
            self::assertSame([200, 409], $statuses, json_encode($resolutions, JSON_THROW_ON_ERROR));
            $successful = array_values(array_filter($resolutions, static fn (array $result): bool => $result['status'] === 200));
            self::assertSame('cancelled', $successful[0]['json']['data']['order_status']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']), 'Concurrent cancellation approval must restock once.');

            $replay = $this->request('/api/v1/admin/orders/' . $id . '/status', 'PATCH', ['order_status' => 'cancelled'], $admin);
            self::assertSame(409, $replay['status']);
            self::assertSame('INVALID_STATE_TRANSITION', $replay['json']['error']['code']);
            self::assertSame($stock, $this->currentStock((string) $variant['id']), 'A replay must not restock twice.');
            $cancelled = $this->request('/api/v1/admin/orders/' . $id, 'GET', null, $admin);
            self::assertSame('cancelled', $cancelled['json']['data']['order_status']);
            self::assertSame(['pending', 'cancel_requested', 'cancelled'], array_column($cancelled['json']['data']['status_history'], 'to_status'));
        } finally {
            $this->removeTestCustomer($customerId, $variant, $stock);
        }
    }

    public function testCancellationRejectionRequiresBoundedNoteAndRestoresPersistedSource(): void
    {
        $admin = $this->adminHeaders();
        [$order, $customerHeaders, $variant, $stock, $customerId] = $this->createOrder();
        $id = $order['id'];
        try {
            $stockAfterOrder = $this->currentStock((string) $variant['id']);
            self::assertSame($stock - 1, $stockAfterOrder);
            self::assertSame(200, $this->request('/api/v1/me/orders/' . $id . '/cancellation', 'POST', ['cancel_reason' => 'Đổi ý'], $customerHeaders)['status']);
            self::assertSame($stockAfterOrder, $this->currentStock((string) $variant['id']));
            $blank = $this->request('/api/v1/admin/orders/' . $id . '/status', 'PATCH', ['order_status' => 'pending', 'note' => "  \n"], $admin);
            self::assertSame(422, $blank['status']);
            $rejected = $this->request('/api/v1/admin/orders/' . $id . '/status', 'PATCH', ['order_status' => 'pending', 'note' => str_repeat('ừ', 255)], $admin);
            self::assertSame(200, $rejected['status'], $rejected['body']);
            self::assertSame('pending', $rejected['json']['data']['order_status']);
            self::assertSame(str_repeat('ừ', 255), $rejected['json']['data']['note']);
            self::assertSame($stockAfterOrder, $this->currentStock((string) $variant['id']), 'Rejecting cancellation must not restock.');
            $detail = $this->request('/api/v1/admin/orders/' . $id, 'GET', null, $admin);
            self::assertSame('Đổi ý', $detail['json']['data']['cancel_reason']);
            $history = $detail['json']['data']['status_history'];
            self::assertSame('pending', $history[array_key_last($history)]['to_status']);
            self::assertSame('cancel_requested', $history[array_key_last($history)]['from_status']);
            self::assertSame(str_repeat('ừ', 255), $history[array_key_last($history)]['note']);
            $again = $this->request('/api/v1/admin/orders/' . $id . '/status', 'PATCH', ['order_status' => 'pending', 'note' => 'again'], $admin);
            self::assertSame(409, $again['status']);
            self::assertSame($stockAfterOrder, $this->currentStock((string) $variant['id']), 'Replaying rejection must not change stock.');
        } finally {
            $this->removeTestCustomer($customerId, $variant, $stock);
        }
    }

    /** @return array<string> */
    private function adminHeaders(): array
    {
        $pdo = TestDatabaseGuard::connect();
        $adminId = (string) $pdo->query("SELECT id FROM users WHERE email='admin@threadline.local'")->fetchColumn();
        self::assertNotSame('', $adminId, 'Order integration requires the guarded test database seed.');
        return $this->bearer((new TokenService())->issue($adminId)['access_token']);
    }

    /** @return array{array<string,mixed>,array<string,string>,array<string,mixed>,int,string,string,string} */
    private function createOrder(): array
    {
        $variant = $this->variant('TEE-INK-S');
        $stock = (int) $variant['stock_quantity'];
        self::assertGreaterThan(0, $stock);
        $suffix = bin2hex(random_bytes(6));
        try {
            $customer = $this->registerUser($suffix);
            $headers = $this->bearer($customer['access_token']);
            $customerCreatedAt = new DateTimeImmutable((string) $customer['user']['created_at']);
            self::assertSame('+07:00', $customerCreatedAt->format('P'));
            self::assertEqualsWithDelta(time(), $customerCreatedAt->getTimestamp(), 5);
            $recipientPhone = (string) $customer['user']['phone'];
            $address = $this->request('/api/v1/me/addresses', 'POST', [
                'recipient_name' => 'COD Snapshot', 'recipient_phone' => $recipientPhone,
                'province' => 'Ha Noi', 'ward' => 'Test Ward', 'street_address' => '2 Order Street', 'is_default' => true,
            ], $headers);
            self::assertSame(201, $address['status'], $address['body']);
            $added = $this->request('/api/v1/me/cart/items', 'POST', ['variant_id' => $variant['id'], 'quantity' => 1], $headers);
            self::assertSame(201, $added['status'], $added['body']);
            $preview = $this->request('/api/v1/checkout/preview', 'POST', ['address_id' => $address['json']['data']['id']], $headers);
            self::assertSame(200, $preview['status'], $preview['body']);
            $created = $this->request('/api/v1/orders', 'POST', [
                'address_id' => $address['json']['data']['id'], 'quote_token' => $preview['json']['data']['quote_token'],
            ], $headers);
            self::assertSame(201, $created['status'], $created['body']);
            return [
                $created['json']['data'], $headers, $variant, $stock,
                (string) $customer['user']['id'], (string) $customer['user']['email'], $recipientPhone,
            ];
        } catch (\Throwable $error) {
            $pdo = TestDatabaseGuard::connect();
            $lookup = $pdo->prepare('SELECT id FROM users WHERE email = :email');
            $lookup->execute(['email' => $suffix . '@example.test']);
            $customerId = $lookup->fetchColumn();
            if ($customerId !== false) $this->removeTestCustomer((string) $customerId, $variant, $stock);
            throw $error;
        }
    }

    /** @return array<string, mixed> */
    private function variant(string $sku): array
    {
        $response = $this->request('/api/v1/products/slug/ao-thun-relax');
        self::assertSame(200, $response['status'], $response['body']);
        foreach ($response['json']['data']['variants'] as $variant) {
            if ($variant['sku'] === $sku) return $variant;
        }
        self::fail('Expected seeded product variant was not found.');
    }

    private function currentStock(string $variantId): int
    {
        $pdo = TestDatabaseGuard::connect();
        $statement = $pdo->prepare('SELECT stock_quantity FROM product_variants WHERE id = :id');
        $statement->execute(['id' => $variantId]);
        $value = $statement->fetchColumn();
        self::assertNotFalse($value, 'Expected seeded order variant to remain available.');
        return (int) $value;
    }

    private function removeTestCustomer(string $customerId, ?array $variant = null, ?int $stock = null): void
    {
        $pdo = TestDatabaseGuard::connect();
        $pdo->beginTransaction();
        try {
            $orders = $pdo->prepare('SELECT id FROM orders WHERE user_id = :user_id');
            $orders->execute(['user_id' => $customerId]);
            foreach ($orders->fetchAll(PDO::FETCH_COLUMN) as $orderId) {
                foreach (['order_status_histories', 'order_items'] as $table) {
                    $delete = $pdo->prepare('DELETE FROM ' . $table . ' WHERE order_id = :order_id');
                    $delete->execute(['order_id' => $orderId]);
                }
                $deleteOrder = $pdo->prepare('DELETE FROM orders WHERE id = :id');
                $deleteOrder->execute(['id' => $orderId]);
            }

            $cart = $pdo->prepare('SELECT id FROM carts WHERE user_id = :user_id');
            $cart->execute(['user_id' => $customerId]);
            $cartId = $cart->fetchColumn();
            if ($cartId !== false) {
                $pdo->prepare('DELETE FROM cart_items WHERE cart_id = :cart_id')->execute(['cart_id' => $cartId]);
                $pdo->prepare('DELETE FROM carts WHERE id = :id')->execute(['id' => $cartId]);
            }
            $pdo->prepare('DELETE FROM user_addresses WHERE user_id = :user_id')->execute(['user_id' => $customerId]);
            $pdo->prepare('DELETE FROM password_resets WHERE user_id = :user_id')->execute(['user_id' => $customerId]);
            $pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $customerId]);
            if ($variant !== null && $stock !== null) {
                $pdo->prepare('UPDATE product_variants SET stock_quantity = :stock WHERE id = :id')
                    ->execute(['stock' => $stock, 'id' => $variant['id']]);
            }
            $pdo->commit();
        } catch (\Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
    }
}
