<?php

declare(strict_types=1);

namespace App\Payment\Gateway;

final class PayosWebhookVerifier
{
    public function __construct(private readonly string $checksumKey)
    {
        if ($checksumKey === '') {
            throw new \InvalidArgumentException('PayOS checksum key is required.');
        }
    }

    public function verify(array $data, string $signature): bool
    {
        if ($signature === '' || preg_match('/\A[0-9a-f]{64}\z/i', $signature) !== 1) {
            return false;
        }

        try {
            $expected = hash_hmac('sha256', self::canonicalize($data), $this->checksumKey);
        } catch (\InvalidArgumentException) {
            return false;
        }

        return hash_equals($expected, $signature);
    }

    public static function canonicalize(array $data): string
    {
        ksort($data, SORT_STRING);
        $pairs = [];
        foreach ($data as $key => $value) {
            if ($value === null) {
                $value = '';
            } elseif (is_bool($value)) {
                $value = $value ? 'true' : 'false';
            } elseif (!is_scalar($value)) {
                throw new \InvalidArgumentException('PayOS signature data must contain scalar values.');
            }
            $pairs[] = $key . '=' . (string) $value;
        }

        return implode('&', $pairs);
    }
}
