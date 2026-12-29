<?php

declare(strict_types=1);

namespace App\Modules\Checkout\Service;

final class CheckoutRules
{
    public static function isValidQuantity(mixed $quantity): bool
    {
        return is_int($quantity) && $quantity >= 1 && $quantity <= 1000;
    }

    public static function canRequestCancellation(string $status): bool
    {
        return $status === 'pending';
    }

    public static function moneyToMinorUnits(string $amount): int
    {
        if (preg_match('/^(0|[1-9][0-9]{0,9})\.[0-9]{2}$/', $amount) !== 1) {
            throw new \InvalidArgumentException('Invalid decimal money amount.');
        }

        [$whole, $fraction] = explode('.', $amount);
        return ((int) $whole * 100) + (int) $fraction;
    }

    public static function minorUnitsToMoney(int $amount): string
    {
        if ($amount < 0) {
            throw new \InvalidArgumentException('Money amount cannot be negative.');
        }

        return intdiv($amount, 100) . '.' . str_pad((string) ($amount % 100), 2, '0', STR_PAD_LEFT);
    }

    public static function multiplyMoney(string $unitAmount, int $quantity): string
    {
        if (!self::isValidQuantity($quantity)) {
            throw new \InvalidArgumentException('Invalid quantity.');
        }

        return self::minorUnitsToMoney(self::moneyToMinorUnits($unitAmount) * $quantity);
    }

    public static function addMoney(string ...$amounts): string
    {
        return self::minorUnitsToMoney(array_sum(array_map(self::moneyToMinorUnits(...), $amounts)));
    }
}
