<?php

declare(strict_types=1);

use App\Modules\Payment\Service\PaymentRules;
use PHPUnit\Framework\TestCase;

final class PaymentRulesTest extends TestCase
{
    public function testOnlyTrustedExactSuccessfulProviderDataMatchesAttempt(): void
    {
        $attempt = ['payos_order_code' => '90123', 'amount' => '270000.00', 'payment_link_id' => 'link_90123'];
        self::assertTrue(PaymentRules::matchesSuccessfulLookup($attempt, [
            'exists' => true, 'settled' => true, 'amount' => 270000, 'reference' => 90123, 'status' => 'paid', 'linkId' => 'link_90123',
        ]));
        self::assertFalse(PaymentRules::matchesSuccessfulLookup($attempt, [
            'exists' => true, 'settled' => true, 'amount' => 269999, 'reference' => 90123, 'status' => 'paid', 'linkId' => 'link_90123',
        ]));
        self::assertFalse(PaymentRules::matchesSuccessfulLookup($attempt, [
            'exists' => true, 'settled' => true, 'amount' => 270000, 'reference' => 90124, 'status' => 'paid', 'linkId' => 'link_90123',
        ]));
        self::assertFalse(PaymentRules::matchesSuccessfulLookup($attempt, [
            'exists' => true, 'settled' => false, 'amount' => 270000, 'reference' => 90123, 'status' => 'pending', 'linkId' => 'link_90123',
        ]));
    }

    public function testSettlementRequiresPendingUnpaidOrder(): void
    {
        self::assertTrue(PaymentRules::canSettleOrder('pending', 'unpaid'));
        self::assertFalse(PaymentRules::canSettleOrder('cancelled', 'unpaid'));
        self::assertFalse(PaymentRules::canSettleOrder('pending', 'paid'));
        self::assertTrue(PaymentRules::shouldKeepCancelled('cancelled'));
        self::assertFalse(PaymentRules::shouldKeepCancelled('pending'));
    }
}
