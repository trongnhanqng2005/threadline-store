<?php

declare(strict_types=1);

namespace App\Core\Security;

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

final class TokenService
{
    private readonly string $secret;
    private readonly int $ttl;
    private readonly int $rememberTtl;

    public function __construct()
    {
        $secret = getenv('JWT_SECRET') ?: ($_ENV['JWT_SECRET'] ?? $_SERVER['JWT_SECRET'] ?? '');
        if (strlen($secret) < 32) {
            throw new \RuntimeException('JWT_SECRET must contain at least 32 bytes.');
        }
        $ttl = self::configuredTtl('JWT_TTL_SECONDS', 3600, 3600);
        $rememberTtl = self::configuredTtl('JWT_REMEMBER_TTL_SECONDS', 604800, 604800);
        if ($rememberTtl <= $ttl) {
            throw new \RuntimeException('JWT_REMEMBER_TTL_SECONDS must be greater than JWT_TTL_SECONDS.');
        }
        $this->secret = $secret;
        $this->ttl = (int) $ttl;
        $this->rememberTtl = (int) $rememberTtl;
    }

    private static function configuredTtl(string $key, int $default, int $maximum): int
    {
        $value = getenv($key);
        $value = $value !== false && $value !== '' ? $value : ($_ENV[$key] ?? $_SERVER[$key] ?? (string) $default);
        $maximumText = (string) $maximum;
        $value = (string) $value;
        if (preg_match('/^[0-9]+$/', $value) !== 1
            || strlen($value) > strlen($maximumText)
            || (strlen($value) === strlen($maximumText) && strcmp($value, $maximumText) > 0)
            || (int) $value < 1) {
            throw new \RuntimeException($key . ' must be between 1 and ' . $maximum . ' seconds.');
        }

        return (int) $value;
    }

    /** @return array{access_token: string, token_type: string, expires_at: string} */
    public function issue(string $userId, bool $rememberMe = false): array
    {
        $now = time();
        $expiresAt = $now + ($rememberMe ? $this->rememberTtl : $this->ttl);
        return [
            'access_token' => JWT::encode(['sub' => $userId, 'iat' => $now, 'exp' => $expiresAt], $this->secret, 'HS256'),
            'token_type' => 'Bearer',
            'expires_at' => date(DATE_ATOM, $expiresAt),
        ];
    }

    public function decode(string $token): object
    {
        return JWT::decode($token, new Key($this->secret, 'HS256'));
    }
}
