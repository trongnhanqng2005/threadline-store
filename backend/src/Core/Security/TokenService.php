<?php

declare(strict_types=1);

namespace App\Core\Security;

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

final class TokenService
{
    private readonly string $secret;
    private readonly int $ttl;

    public function __construct()
    {
        $secret = getenv('JWT_SECRET') ?: ($_ENV['JWT_SECRET'] ?? $_SERVER['JWT_SECRET'] ?? '');
        if (strlen($secret) < 32) {
            throw new \RuntimeException('JWT_SECRET must contain at least 32 bytes.');
        }
        $ttl = getenv('JWT_TTL_SECONDS') ?: ($_ENV['JWT_TTL_SECONDS'] ?? $_SERVER['JWT_TTL_SECONDS'] ?? '3600');
        if (preg_match('/^[1-9][0-9]*$/', (string) $ttl) !== 1) {
            throw new \RuntimeException('JWT_TTL_SECONDS must be a positive integer.');
        }
        $this->secret = $secret;
        $this->ttl = (int) $ttl;
    }

    /** @return array{access_token: string, token_type: string, expires_at: string} */
    public function issue(string $userId): array
    {
        $now = time();
        return [
            'access_token' => JWT::encode(['sub' => $userId, 'iat' => $now, 'exp' => $now + $this->ttl], $this->secret, 'HS256'),
            'token_type' => 'Bearer',
            'expires_at' => date(DATE_ATOM, $now + $this->ttl),
        ];
    }

    public function decode(string $token): object
    {
        return JWT::decode($token, new Key($this->secret, 'HS256'));
    }
}
