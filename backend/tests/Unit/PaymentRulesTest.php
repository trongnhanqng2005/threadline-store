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

    public function testPayosAmountsMustBeWholeVnd(): void
    {
        self::assertTrue(PaymentRules::isIntegerVndAmount('270000.00'));
        self::assertFalse(PaymentRules::isIntegerVndAmount('270000.01'));
        self::assertFalse(PaymentRules::isIntegerVndAmount('0.00'));
        self::assertFalse(PaymentRules::isIntegerVndAmount('invalid'));
    }

    public function testOnlyVerifiedExistingTerminalProviderStatesAllowRetryOrExpiry(): void
    {
        self::assertTrue(PaymentRules::isVerifiedTerminalNonPaid(['exists' => true, 'status' => 'failed']));
        self::assertTrue(PaymentRules::isVerifiedTerminalNonPaid(['exists' => true, 'status' => 'expired']));
        self::assertFalse(PaymentRules::isVerifiedTerminalNonPaid(['exists' => false, 'status' => 'failed']));
        self::assertFalse(PaymentRules::isVerifiedTerminalNonPaid(['exists' => true, 'status' => 'unknown']));
        self::assertFalse(PaymentRules::isVerifiedTerminalNonPaid(['exists' => true, 'status' => 'pending']));
    }

    public function testFractionalVndAttemptCannotMatchSuccessfulProviderResult(): void
    {
        self::assertFalse(PaymentRules::matchesSuccessfulLookup(
            ['payos_order_code' => '90123', 'amount' => '100.01', 'payment_link_id' => 'link_90123'],
            ['exists' => true, 'settled' => true, 'amount' => 100, 'reference' => 90123, 'status' => 'paid', 'linkId' => 'link_90123'],
        ));
    }
}
