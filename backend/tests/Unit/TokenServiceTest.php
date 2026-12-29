<?php

declare(strict_types=1);

use App\Core\Security\TokenService;
use PHPUnit\Framework\TestCase;

final class TokenServiceTest extends TestCase
{
    private array $previousEnvironment = [];

    protected function setUp(): void
    {
        foreach (['JWT_SECRET', 'JWT_TTL_SECONDS', 'JWT_REMEMBER_TTL_SECONDS'] as $key) {
            $this->previousEnvironment[$key] = getenv($key);
        }
        putenv('JWT_SECRET=unit-test-secret-with-more-than-32-bytes');
        putenv('JWT_TTL_SECONDS=3600');
        putenv('JWT_REMEMBER_TTL_SECONDS=604800');
    }

    protected function tearDown(): void
    {
        foreach ($this->previousEnvironment as $key => $value) {
            $value === false ? putenv($key) : putenv($key . '=' . $value);
        }
    }

    public function testIssuesDefaultAndRememberedTokensWithMatchingExpiry(): void
    {
        $service = new TokenService();
        $before = time();
        $short = $service->issue('42');
        $remembered = $service->issue('42', true);
        $shortClaims = $service->decode($short['access_token']);
        $rememberedClaims = $service->decode($remembered['access_token']);

        self::assertSame('Bearer', $short['token_type']);
        self::assertGreaterThanOrEqual($before + 3600, $shortClaims->exp);
        self::assertLessThanOrEqual($before + 3601, $shortClaims->exp);
        self::assertSame(date(DATE_ATOM, $shortClaims->exp), $short['expires_at']);
        self::assertGreaterThanOrEqual($before + 604800, $rememberedClaims->exp);
        self::assertLessThanOrEqual($before + 604801, $rememberedClaims->exp);
        self::assertSame(date(DATE_ATOM, $rememberedClaims->exp), $remembered['expires_at']);
    }

    public function testRejectsInvalidRememberedTtl(): void
    {
        putenv('JWT_REMEMBER_TTL_SECONDS=0');

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('JWT_REMEMBER_TTL_SECONDS must be between 1 and 604800 seconds.');
        new TokenService();
    }

    public function testAcceptsShorterDeploymentTtls(): void
    {
        putenv('JWT_TTL_SECONDS=30');
        putenv('JWT_REMEMBER_TTL_SECONDS=31');
        $service = new TokenService();
        $shortClaims = $service->decode($service->issue('42')['access_token']);
        $rememberedClaims = $service->decode($service->issue('42', true)['access_token']);

        self::assertSame(30, $shortClaims->exp - $shortClaims->iat);
        self::assertSame(31, $rememberedClaims->exp - $rememberedClaims->iat);
    }

    public function testRejectsOutOfRangeOverflowAndNonIncreasingRememberTtls(): void
    {
        foreach ([
            ['JWT_TTL_SECONDS', '3601'],
            ['JWT_TTL_SECONDS', '999999999999999999999999999999'],
            ['JWT_REMEMBER_TTL_SECONDS', '604801'],
            ['JWT_REMEMBER_TTL_SECONDS', '999999999999999999999999999999'],
            ['JWT_REMEMBER_TTL_SECONDS', '3600'],
            ['JWT_REMEMBER_TTL_SECONDS', '3599'],
        ] as [$key, $value]) {
            putenv('JWT_TTL_SECONDS=3600');
            putenv('JWT_REMEMBER_TTL_SECONDS=604800');
            putenv($key . '=' . $value);
            try {
                new TokenService();
                self::fail($key . '=' . $value . ' should be rejected.');
            } catch (RuntimeException) {
                self::assertTrue(true);
            }
        }
    }
}
