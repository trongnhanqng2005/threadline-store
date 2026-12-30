<?php

declare(strict_types=1);

namespace App\Modules\Payment\Service;

use App\Modules\Checkout\Service\CheckoutRules;

final class PaymentRules
{
    public static function isIntegerVndAmount(string $amount): bool
    {
        return preg_match('/^(0|[1-9][0-9]{0,9})\.00$/', $amount) === 1
            && $amount !== '0.00';
    }

    public static function isVerifiedTerminalNonPaid(array $provider): bool
    {
        return ($provider['exists'] ?? false) === true
            && in_array($provider['status'] ?? null, ['failed', 'cancelled', 'expired'], true);
    }

    public static function matchesSuccessfulLookup(array $attempt, array $provider): bool
    {
        $code = $attempt['payos_order_code'] ?? null;
        $amount = $attempt['amount'] ?? null;
        $reference = $provider['reference'] ?? null;
        $providerAmount = $provider['amount'] ?? null;
        if (!is_string($code) || preg_match('/^[1-9][0-9]*$/', $code) !== 1
            || !is_string($amount) || !self::isIntegerVndAmount($amount)
            || !is_int($reference) || !is_int($providerAmount)) {
            return false;
        }
        $attemptLink = $attempt['payment_link_id'] ?? null;
        $providerLink = $provider['linkId'] ?? null;
        if (!is_string($providerLink) || $providerLink === ''
            || ($attemptLink !== null && (!is_string($attemptLink) || !hash_equals($attemptLink, $providerLink)))) {
            return false;
        }
        return ($provider['exists'] ?? false) === true
            && ($provider['settled'] ?? false) === true
            && ($provider['status'] ?? null) === 'paid'
            && $reference > 0
            && (string) $reference === $code
            && $providerAmount === intdiv(CheckoutRules::moneyToMinorUnits($amount), 100);
    }

    public static function canSettleOrder(string $orderStatus, string $paymentStatus): bool
    {
        return $orderStatus === 'pending' && $paymentStatus === 'unpaid';
    }

    public static function shouldKeepCancelled(string $orderStatus): bool
    {
        return $orderStatus === 'cancelled';
    }
}
