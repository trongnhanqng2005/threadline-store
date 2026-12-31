<?php

declare(strict_types=1);

use App\Payment\Gateway\MockPaymentGateway;
use App\Payment\Gateway\PayosClient;
use App\Payment\Gateway\PayosWebhookVerifier;
use PHPUnit\Framework\TestCase;

final class PaymentGatewayTest extends TestCase
{
    public function testWebhookSignatureUsesAlphabeticalKeysAndRejectsTampering(): void
    {
        $data = ['orderCode' => 123, 'amount' => 3000, 'desc' => 'Thanh toán', 'code' => '00'];
        $verifier = new PayosWebhookVerifier('test-checksum');
        $signature = hash_hmac('sha256', 'amount=3000&code=00&desc=Thanh toán&orderCode=123', 'test-checksum');

        self::assertSame('amount=3000&code=00&desc=Thanh toán&orderCode=123', PayosWebhookVerifier::canonicalize($data));
        self::assertTrue($verifier->verify($data, $signature));
        self::assertFalse($verifier->verify([...$data, 'amount' => 3001], $signature));
        self::assertFalse($verifier->verify($data, strtoupper($signature)));
    }

    public function testPayosStatusMappingIsExplicit(): void
    {
        self::assertSame('pending', PayosClient::mapStatus('PENDING'));
        self::assertSame('paid', PayosClient::mapStatus('PAID'));
        self::assertSame('cancelled', PayosClient::mapStatus('CANCELLED'));
        self::assertSame('expired', PayosClient::mapStatus('EXPIRED'));
        self::assertSame('pending', PayosClient::mapStatus('PROCESSING'));
        self::assertSame('unknown', PayosClient::mapStatus('UNRECOGNIZED'));
        self::assertSame('failed', PayosClient::mapStatus('FAILED'));
        self::assertSame('TXN-1', PayosClient::transactionReference([
            ['reference' => 'TXN-1'],
        ]));
        self::assertSame('TXN-1', PayosClient::transactionReference(['reference' => 'TXN-1']));
        self::assertNull(PayosClient::transactionReference([]));
        self::assertNull(PayosClient::transactionReference([
            ['reference' => 'TXN-1'],
            ['reference' => 'TXN-2'],
        ]));
        self::assertTrue(PayosClient::isFullyPaid('paid', 125000, 125000, 0));
        self::assertFalse(PayosClient::isFullyPaid('paid', 125000, 124999, 1));
        self::assertFalse(PayosClient::isFullyPaid('pending', 125000, 125000, 0));
        self::assertFalse(PayosClient::isFullyPaid('paid', 125000, null, null));
    }

    public function testPayosPaidLookupSignatureUsesPayosNestedTransactionJsonEncoding(): void
    {
        $data = [
            'id' => 'LINK-SYNTHETIC-1',
            'orderCode' => 987654321,
            'amount' => 33000,
            'amountPaid' => 33000,
            'amountRemaining' => 0,
            'status' => 'PAID',
            'createdAt' => '2026-01-01T00:00:00.000Z',
            'transactions' => [[
                'accountNumber' => 'SYNTHETIC-ACCOUNT',
                'amount' => 33000,
                'counterAccountBankId' => 'SYNTHETIC-BANK',
                'counterAccountBankName' => null,
                'counterAccountName' => 'SYNTHETIC PAYER',
                'counterAccountNumber' => 'SYNTHETIC-TRANSFER',
                'description' => 'Thanh toán đã nhận https://bank.example/receipt',
                'reference' => 'TXN-SYNTHETIC-1',
                'transactionDateTime' => '2026-01-01 00:00:00',
                'virtualAccountName' => null,
                'virtualAccountNumber' => null,
            ]],
            'canceledAt' => null,
            'cancellationReason' => null,
        ];
        $serialized = 'amount=33000&amountPaid=33000&amountRemaining=0&canceledAt=&cancellationReason='
            . '&createdAt=2026-01-01T00:00:00.000Z&id=LINK-SYNTHETIC-1&orderCode=987654321'
            . '&status=PAID&transactions=[{"accountNumber":"SYNTHETIC-ACCOUNT","amount":33000'
            . ',"counterAccountBankId":"SYNTHETIC-BANK","counterAccountBankName":null'
            . ',"counterAccountName":"SYNTHETIC PAYER","counterAccountNumber":"SYNTHETIC-TRANSFER"'
            . ',"description":"Thanh toán đã nhận https://bank.example/receipt"'
            . ',"reference":"TXN-SYNTHETIC-1","transactionDateTime":"2026-01-01 00:00:00"'
            . ',"virtualAccountName":null,"virtualAccountNumber":null}]';
        $signature = hash_hmac('sha256', $serialized, 'test-checksum');
        $invalidSignature = ($signature[0] === '0' ? '1' : '0') . substr($signature, 1);
        $tamperedData = $data;
        $tamperedData['transactions'][0]['description'] = 'Thanh toán chưa xác nhận';

        self::assertTrue(PayosClient::verifyResponseSignature($data, $signature, 'test-checksum'));
        self::assertFalse(PayosClient::verifyResponseSignature($data, $invalidSignature, 'test-checksum'));
        self::assertFalse(PayosClient::verifyResponseSignature($tamperedData, $signature, 'test-checksum'));
        self::assertFalse(PayosClient::verifyResponseSignature($data, '', 'test-checksum'));
    }

    public function testMockGatewayIsDeterministicAcrossInstances(): void
    {
        $request = [
            'orderCode' => 918273,
            'amount' => 125000,
            'description' => 'THREADLINE-918273',
            'returnUrl' => 'https://example.test/return',
            'cancelUrl' => 'https://example.test/cancel',
            'expiredAt' => 1_900_000_000,
        ];
        $first = new MockPaymentGateway();
        $created = $first->createCheckout($request);
        $second = new MockPaymentGateway();

        $lookedUp = $second->lookup(918273, $created['linkId'], 125000, 1_900_000_000);
        self::assertSame($created['linkId'], $lookedUp['linkId']);
        self::assertSame(125000, $lookedUp['amount']);
        self::assertSame(1_900_000_000, $lookedUp['expiry']);
        self::assertSame('https://mock.payos.invalid/checkout/' . $created['linkId'], $lookedUp['checkoutUrl']);
        self::assertSame('MOCK-PAYOS-918273', $lookedUp['qrCode']);
        self::assertNull($lookedUp['transactionId']);
        self::assertSame('pending', $lookedUp['status']);
        self::assertFalse($second->lookup(918273, 'unknown-link')['exists']);
        self::assertSame('cancelled', $second->cancel(918273, 'customer requested')['status']);
    }
}
