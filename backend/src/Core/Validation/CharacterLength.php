<?php

declare(strict_types=1);

namespace App\Core\Validation;

final class CharacterLength
{
    public static function of(string $value): ?int
    {
        $count = preg_match_all('/./us', $value);
        return $count === false ? null : $count;
    }
}
