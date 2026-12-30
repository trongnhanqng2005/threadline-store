<?php

declare(strict_types=1);

namespace App\Payment\Gateway;

final class MockPaymentGateway implements PaymentGatewayInterface
{
    public function createCheckout(array $request): array
    {
        $orderCode = $this->positiveInt($request['orderCode'] ?? null);
        $amount = $this->positiveInt($request['amount'] ?? null);
        $expiry = isset($request['expiredAt']) ? $this->positiveInt($request['expiredAt']) : null;
        $linkId = self::linkIdFor($orderCode);

        return [
            ...$this->record($orderCode, $amount, $expiry, $linkId, 'pending'),
            'checkoutUrl' => 'https://mock.payos.invalid/checkout/' . $linkId,
            'qrCode' => 'MOCK-PAYOS-' . $orderCode,
        ];
    }

    public function lookup(
        int $orderCode,
        ?string $expectedLinkId = null,
        ?int $expectedAmount = null,
        ?int $expectedExpiry = null,
    ): array
    {
        $orderCode = $this->positiveInt($orderCode);
        $linkId = self::linkIdFor($orderCode);
        if ($expectedLinkId === self::paidLinkIdFor($orderCode) && $expectedAmount !== null) {
            return [
                ...$this->record($orderCode, $expectedAmount, $expectedExpiry, $expectedLinkId, 'paid'),
                'checkoutUrl' => 'https://mock.payos.invalid/checkout/' . $expectedLinkId,
                'qrCode' => 'MOCK-PAYOS-' . $orderCode,
            ];
        }
        if ($expectedLinkId === null || !hash_equals($linkId, $expectedLinkId)) {
            return [
                'exists' => false,
                'settled' => false,
                'amount' => 0,
                'amountPaid' => null,
                'amountRemaining' => null,
                'reference' => $orderCode,
                'transactionId' => null,
                'expiry' => null,
                'linkId' => null,
                'status' => 'failed',
                'checkoutUrl' => null,
                'qrCode' => null,
            ];
        }

        return [
            ...$this->record($orderCode, $expectedAmount ?? 0, $expectedExpiry, $linkId, 'pending'),
            'checkoutUrl' => 'https://mock.payos.invalid/checkout/' . $linkId,
            'qrCode' => 'MOCK-PAYOS-' . $orderCode,
        ];
    }

    public function cancel(int $orderCode, string $reason): array
    {
        $orderCode = $this->positiveInt($orderCode);
        return $this->record($orderCode, 0, null, self::linkIdFor($orderCode), 'cancelled');
    }

    private static function linkIdFor(int $orderCode): string
    {
        return 'mock_' . substr(hash('sha256', 'threadline-payos-' . $orderCode), 0, 32);
    }

    public static function paidLinkIdFor(int $orderCode): string
    {
        return 'mock_paid_' . $orderCode;
    }

    private function record(int $orderCode, int $amount, ?int $expiry, string $linkId, string $status): array
    {
        return [
            'exists' => true,
            'settled' => $status === 'paid',
            'amount' => $amount,
            'amountPaid' => $status === 'paid' ? $amount : 0,
            'amountRemaining' => $status === 'paid' ? 0 : $amount,
            'reference' => $orderCode,
            'transactionId' => null,
            'expiry' => $expiry,
            'linkId' => $linkId,
            'status' => $status,
            'checkoutUrl' => 'https://mock.payos.invalid/checkout/' . $linkId,
            'qrCode' => 'MOCK-PAYOS-' . $orderCode,
        ];
    }

    private function positiveInt(mixed $value): int
    {
        if ((!is_int($value) && !(is_string($value) && ctype_digit($value))) || (int) $value <= 0) {
            throw new \InvalidArgumentException('Mock PayOS identifiers and amounts must be positive integers.');
        }
        return (int) $value;
    }
}
