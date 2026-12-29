<?php

declare(strict_types=1);

use App\Modules\Checkout\Service\CheckoutRules;
use PHPUnit\Framework\TestCase;

final class CheckoutRulesTest extends TestCase
{
    public function testMoneyArithmeticUsesIntegerMinorUnitsAndDecimalStrings(): void
    {
        self::assertSame('240000.00', CheckoutRules::multiplyMoney('120000.00', 2));
        self::assertSame('270000.00', CheckoutRules::addMoney('240000.00', '30000.00'));
    }

    public function testMoneyRejectsMalformedAmountsAndInvalidQuantities(): void
    {
        foreach (['1', '1.0', '-1.00', '1.000', '1,00'] as $amount) {
            try {
                CheckoutRules::moneyToMinorUnits($amount);
                self::fail('Malformed amount should be rejected: ' . $amount);
            } catch (InvalidArgumentException) {
                self::assertTrue(true);
            }
        }

        foreach ([0, -1, 1001] as $quantity) {
            self::assertFalse(CheckoutRules::isValidQuantity($quantity));
        }
        self::assertTrue(CheckoutRules::isValidQuantity(1));
        self::assertTrue(CheckoutRules::isValidQuantity(1000));
    }

    public function testCustomerCanRequestCancellationOnlyFromPending(): void
    {
        self::assertTrue(CheckoutRules::canRequestCancellation('pending'));
        self::assertFalse(CheckoutRules::canRequestCancellation('preparing'));
        self::assertFalse(CheckoutRules::canRequestCancellation('cancel_requested'));
        self::assertFalse(CheckoutRules::canRequestCancellation('shipping'));
    }
}
