<?php

declare(strict_types=1);

namespace App\Payment\Gateway;

interface PaymentGatewayInterface
{
    /**
     * `reference` is PayOS orderCode; `transactionId` is PayOS transaction reference or null.
     * `settled` is true only when the provider reports PAID and the full amount is paid.
     *
     * @return array{exists: bool, settled: bool, amount: int, amountPaid: ?int, amountRemaining: ?int, reference: int, transactionId: ?string, expiry: ?int, linkId: ?string, status: string, checkoutUrl: ?string, qrCode: ?string}
     */
    public function createCheckout(array $request): array;

    /** @return array{exists: bool, settled: bool, amount: int, amountPaid: ?int, amountRemaining: ?int, reference: int, transactionId: ?string, expiry: ?int, linkId: ?string, status: string, checkoutUrl: ?string, qrCode: ?string} */
    public function lookup(
        int $orderCode,
        ?string $expectedLinkId = null,
        ?int $expectedAmount = null,
        ?int $expectedExpiry = null,
    ): array;

    /** @return array{exists: bool, settled: bool, amount: int, amountPaid: ?int, amountRemaining: ?int, reference: int, transactionId: ?string, expiry: ?int, linkId: ?string, status: string, checkoutUrl: ?string, qrCode: ?string} */
    public function cancel(int $orderCode, string $reason): array;
}
