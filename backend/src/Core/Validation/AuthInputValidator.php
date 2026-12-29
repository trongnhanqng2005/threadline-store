<?php

declare(strict_types=1);

namespace App\Core\Validation;

final class AuthInputValidator
{
    public static function normalizeEmail(string $email): string
    {
        return trim($email);
    }

    public static function isValidEmail(string $email): bool
    {
        $email = self::normalizeEmail($email);
        return CharacterLength::of($email) !== null
            && CharacterLength::of($email) <= 150
            && filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
    }

    public static function isValidRegistrationPassword(mixed $password): bool
    {
        return is_string($password)
            && CharacterLength::of($password) !== null
            && CharacterLength::of($password) >= 8
            && strlen($password) <= 72;
    }
}
