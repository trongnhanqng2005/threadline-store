<?php

declare(strict_types=1);

use Firebase\JWT\JWT;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/ApiTestSupport.php';

Dotenv\Dotenv::createImmutable(dirname(__DIR__, 2))->safeLoad();

final class AuthAndAddressesApiTest extends TestCase
{
    use ApiTestSupport;

    public function testTokenServiceRejectsSecretShorterThanThirtyTwoBytes(): void
    {
        $previousSecret = getenv('JWT_SECRET');
        putenv('JWT_SECRET=too-short');
        try {
            $this->expectException(RuntimeException::class);
            $this->expectExceptionMessage('JWT_SECRET must contain at least 32 bytes.');
            new App\Core\Security\TokenService();
        } finally {
            if ($previousSecret === false) {
                putenv('JWT_SECRET');
            } else {
                putenv('JWT_SECRET=' . $previousSecret);
            }
        }
    }

    public function testRegistrationRejectsDuplicateEmailAndPhoneAndDoesNotExposeSecrets(): void
    {
        $suffix = bin2hex(random_bytes(6));
        $user = $this->registerUser($suffix);
        self::assertSame('customer', $user['user']['role_code']);
        self::assertArrayNotHasKey('password', $user['user']);
        self::assertArrayNotHasKey('password_hash', $user['user']);
        self::assertArrayNotHasKey('access_token', $user['user']);

        $email = $this->request('/api/v1/auth/register', 'POST', [
            'full_name' => 'Duplicate Email',
            'email' => $suffix . '@example.test',
            'password' => 'StrongPass123!',
        ]);
        self::assertSame(409, $email['status']);
        self::assertSame('DUPLICATE_EMAIL', $email['json']['error']['code']);

        $phone = $this->request('/api/v1/auth/register', 'POST', [
            'full_name' => 'Duplicate Phone',
            'email' => 'other-' . $suffix . '@example.test',
            'phone' => '09' . substr(hash('sha256', $suffix), 0, 8),
            'password' => 'StrongPass123!',
        ]);
        self::assertSame(409, $phone['status']);
        self::assertSame('DUPLICATE_PHONE', $phone['json']['error']['code']);
    }

    public function testLoginRejectsInvalidCredentialsAndLockedAccounts(): void
    {
        $suffix = bin2hex(random_bytes(6));
        $registered = $this->registerUser($suffix);
        $invalid = $this->request('/api/v1/auth/login', 'POST', [
            'email' => $registered['user']['email'],
            'password' => 'incorrect-password',
        ]);
        self::assertSame(401, $invalid['status']);
        self::assertSame('INVALID_CREDENTIALS', $invalid['json']['error']['code']);

        $this->setUserStatus($registered['user']['id'], 'locked');
        $locked = $this->request('/api/v1/auth/login', 'POST', [
            'email' => $registered['user']['email'],
            'password' => 'StrongPass123!',
        ]);
        self::assertSame(403, $locked['status']);
        self::assertSame('ACCOUNT_LOCKED', $locked['json']['error']['code']);
    }

    public function testLoginRememberMeRequiresJsonBooleanAndReturnsMatchingTokenExpiry(): void
    {
        $registered = $this->registerUser(bin2hex(random_bytes(6)));
        $base = ['email' => $registered['user']['email'], 'password' => 'StrongPass123!'];

        foreach (['true', 1, null] as $invalidRememberMe) {
            $invalid = $this->request('/api/v1/auth/login', 'POST', $base + ['remember_me' => $invalidRememberMe]);
            self::assertSame(422, $invalid['status'], $invalid['body']);
            self::assertSame('VALIDATION_ERROR', $invalid['json']['error']['code']);
        }

        $secret = getenv('JWT_SECRET') ?: ($_ENV['JWT_SECRET'] ?? null);
        self::assertIsString($secret);
        foreach ([[$base, 3600], [$base + ['remember_me' => false], 3600], [$base + ['remember_me' => true], 604800]] as [$input, $expectedTtl]) {
            $response = $this->request('/api/v1/auth/login', 'POST', $input);
            self::assertSame(200, $response['status'], $response['body']);
            $claims = JWT::decode($response['json']['data']['access_token'], new Firebase\JWT\Key($secret, 'HS256'));
            self::assertSame((int) $claims->exp, strtotime($response['json']['data']['expires_at']));
            self::assertGreaterThanOrEqual(time() + $expectedTtl - 1, $claims->exp);
            self::assertLessThanOrEqual(time() + $expectedTtl + 1, $claims->exp);
        }
    }

    public function testBearerJwtMissingInvalidAndExpiredAreRejectedAndValidTokenLoadsCurrentUser(): void
    {
        $missing = $this->request('/api/v1/me');
        self::assertSame(401, $missing['status']);
        self::assertSame('UNAUTHENTICATED', $missing['json']['error']['code']);

        $invalid = $this->request('/api/v1/me', 'GET', null, $this->bearer('not.a.jwt'));
        self::assertSame(401, $invalid['status']);

        $suffix = bin2hex(random_bytes(6));
        $registered = $this->registerUser($suffix);
        $token = $registered['access_token'];
        $valid = $this->request('/api/v1/me', 'GET', null, $this->bearer($token));
        self::assertSame(200, $valid['status'], $valid['body']);
        self::assertSame($registered['user']['id'], $valid['json']['data']['id']);
        $logout = $this->request('/api/v1/auth/logout', 'POST', [], $this->bearer($token));
        self::assertSame(200, $logout['status']);
        self::assertTrue($logout['json']['data']['logged_out']);

        $secret = getenv('JWT_SECRET') ?: ($_ENV['JWT_SECRET'] ?? null);
        self::assertIsString($secret);
        $claims = ['sub' => $registered['user']['id'], 'iat' => time(), 'exp' => time() + 600];
        $wrongKey = JWT::encode($claims, 'different-signing-key-with-sufficient-length', 'HS256');
        $wrongKeyResponse = $this->request('/api/v1/me', 'GET', null, $this->bearer($wrongKey));
        self::assertSame(401, $wrongKeyResponse['status']);
        $wrongAlgorithm = JWT::encode($claims, $secret, 'HS384');
        $wrongAlgorithmResponse = $this->request('/api/v1/me', 'GET', null, $this->bearer($wrongAlgorithm));
        self::assertSame(401, $wrongAlgorithmResponse['status']);
        $expiredToken = JWT::encode([
            'sub' => $registered['user']['id'],
            'iat' => time() - 7200,
            'exp' => time() - 3600,
        ], $secret, 'HS256');
        $expired = $this->request('/api/v1/me', 'GET', null, $this->bearer($expiredToken));
        self::assertSame(401, $expired['status']);
        self::assertSame('TOKEN_EXPIRED', $expired['json']['error']['code']);

        $this->setUserStatus($registered['user']['id'], 'locked');
        $locked = $this->request('/api/v1/me', 'GET', null, $this->bearer($token));
        self::assertSame(403, $locked['status']);
        self::assertSame('ACCOUNT_LOCKED', $locked['json']['error']['code']);
    }

    public function testRegistrationUsesUnicodeCharacterLimitsAndAcceptsNullPhoneAndMultibytePassword(): void
    {
        $suffix = bin2hex(random_bytes(6));
        $accepted = $this->request('/api/v1/auth/register', 'POST', [
            'full_name' => str_repeat('ấ', 120),
            'email' => 'unicode-' . $suffix . '@example.test',
            'phone' => null,
            'password' => 'MậtKhẩu?',
        ]);
        self::assertSame(201, $accepted['status'], $accepted['body']);
        self::assertNull($accepted['json']['data']['user']['phone']);

        foreach ([
            ['full_name' => str_repeat('ấ', 121)],
            ['full_name' => null],
            ['full_name' => 123],
            ['password' => 'MậtKhẩ'],
            ['password' => str_repeat('ậ', 25)],
        ] as $invalidField) {
            $response = $this->request('/api/v1/auth/register', 'POST', array_merge([
                'full_name' => 'Boundary User',
                'email' => 'invalid-' . bin2hex(random_bytes(6)) . '@example.test',
                'phone' => null,
                'password' => 'GoodPass123!',
            ], $invalidField));
            self::assertSame(422, $response['status'], $response['body']);
            self::assertSame('VALIDATION_ERROR', $response['json']['error']['code']);
            if (array_key_exists('password', $invalidField)) {
                $message = implode(' ', $response['json']['error']['details']['fields']['password']);
                self::assertStringContainsString('ít nhất 8 ký tự', $message);
                self::assertStringContainsString('72 byte', $message);
            }
        }
    }

    public function testProfileCanBeReadAndPartiallyUpdated(): void
    {
        $registered = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($registered['access_token']);
        $updated = $this->request('/api/v1/me', 'PATCH', ['full_name' => 'Updated Name', 'phone' => null], $headers);
        self::assertSame(200, $updated['status'], $updated['body']);
        self::assertSame('Updated Name', $updated['json']['data']['full_name']);
        self::assertNull($updated['json']['data']['phone']);
        self::assertArrayNotHasKey('password_hash', $updated['json']['data']);
        self::assertSame(200, $this->request('/api/v1/me', 'GET', null, $headers)['status']);
    }

    public function testAddressCrudDefaultSemanticsNullableDistrictAndForeignOwnerIsolation(): void
    {
        $first = $this->registerUser(bin2hex(random_bytes(6)));
        $second = $this->registerUser(bin2hex(random_bytes(6)));
        $firstHeaders = $this->bearer($first['access_token']);
        $secondHeaders = $this->bearer($second['access_token']);
        $address = [
            'recipient_name' => 'Address Owner',
            'recipient_phone' => '0912345678',
            'province' => 'Ha Noi',
            'ward' => 'Ward One',
            'street_address' => '1 Test Street',
        ];

        $created = $this->request('/api/v1/me/addresses', 'POST', $address + ['is_default' => true], $firstHeaders);
        self::assertSame(201, $created['status'], $created['body']);
        $id = $created['json']['data']['id'];
        self::assertNull($created['json']['data']['district']);
        self::assertTrue($created['json']['data']['is_default']);

        $secondAddress = $this->request('/api/v1/me/addresses', 'POST', $address + ['district' => null], $firstHeaders);
        self::assertSame(201, $secondAddress['status'], $secondAddress['body']);
        self::assertFalse($secondAddress['json']['data']['is_default']);
        $secondId = $secondAddress['json']['data']['id'];

        $setDefault = $this->request('/api/v1/me/addresses/' . $secondId . '/default', 'PUT', [], $firstHeaders);
        self::assertSame(200, $setDefault['status']);
        self::assertTrue($setDefault['json']['data']['is_default']);
        $cleared = $this->request('/api/v1/me/addresses/' . $secondId, 'PATCH', ['is_default' => false], $firstHeaders);
        self::assertFalse($cleared['json']['data']['is_default']);
        self::assertFalse($this->request('/api/v1/me/addresses/' . $id, 'GET', null, $firstHeaders)['json']['data']['is_default']);

        $updated = $this->request('/api/v1/me/addresses/' . $id, 'PATCH', ['district' => 'District One'], $firstHeaders);
        self::assertSame('District One', $updated['json']['data']['district']);
        $updated = $this->request('/api/v1/me/addresses/' . $id, 'PATCH', ['district' => null], $firstHeaders);
        self::assertNull($updated['json']['data']['district']);
        self::assertSame(200, $this->request('/api/v1/me/addresses/' . $id, 'GET', null, $firstHeaders)['status']);

        foreach ([
            ['GET', null],
            ['PATCH', ['street_address' => 'Changed']],
            ['DELETE', null],
        ] as [$method, $body]) {
            $response = $this->request('/api/v1/me/addresses/' . $id, $method, $body, $secondHeaders);
            self::assertSame(404, $response['status']);
        }
        $foreignDefault = $this->request('/api/v1/me/addresses/' . $id . '/default', 'PUT', [], $secondHeaders);
        self::assertSame(404, $foreignDefault['status']);
        $list = $this->request('/api/v1/me/addresses?page=1&limit=10', 'GET', null, $firstHeaders);
        self::assertSame(200, $list['status']);
        self::assertSame(2, $list['json']['meta']['total']);
        $this->request('/api/v1/me/addresses/' . $id . '/default', 'PUT', [], $firstHeaders);
        $deleted = $this->request('/api/v1/me/addresses/' . $secondId, 'DELETE', null, $firstHeaders);
        self::assertSame(200, $deleted['status']);
        self::assertTrue($deleted['json']['data']['deleted']);
        self::assertTrue($this->request('/api/v1/me/addresses/' . $id, 'GET', null, $firstHeaders)['json']['data']['is_default']);
        $deletedDefault = $this->request('/api/v1/me/addresses/' . $id, 'DELETE', null, $firstHeaders);
        self::assertSame(200, $deletedDefault['status']);
        self::assertFalse($this->request('/api/v1/me/addresses', 'GET', null, $firstHeaders)['json']['data'][0]['is_default'] ?? false);
    }

    public function testAddressValidationCountsUnicodeCharactersAndRejectsInvalidRequiredValues(): void
    {
        $registered = $this->registerUser(bin2hex(random_bytes(6)));
        $headers = $this->bearer($registered['access_token']);
        $address = [
            'recipient_name' => str_repeat('ấ', 120),
            'recipient_phone' => '0912345678',
            'province' => str_repeat('ế', 100),
            'district' => null,
            'ward' => str_repeat('ộ', 100),
            'street_address' => str_repeat('Đ', 255),
        ];
        $accepted = $this->request('/api/v1/me/addresses', 'POST', $address, $headers);
        self::assertSame(201, $accepted['status'], $accepted['body']);
        self::assertNull($accepted['json']['data']['district']);

        foreach ([
            ['recipient_name' => str_repeat('ấ', 121)],
            ['province' => str_repeat('ế', 101)],
            ['ward' => str_repeat('ộ', 101)],
            ['street_address' => str_repeat('Đ', 256)],
            ['recipient_name' => null],
            ['recipient_name' => 42],
            ['province' => null],
            ['recipient_phone' => null],
            ['district' => 42],
        ] as $invalidField) {
            $response = $this->request('/api/v1/me/addresses', 'POST', array_merge($address, $invalidField), $headers);
            self::assertSame(422, $response['status'], $response['body']);
            self::assertSame('VALIDATION_ERROR', $response['json']['error']['code']);
        }
    }

    private function setUserStatus(string $userId, string $status): void
    {
        $config = require dirname(__DIR__, 2) . '/config/database.php';
        $pdo = new PDO(
            sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $config['host'], $config['port'], $config['name']),
            $config['username'],
            $config['password'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false],
        );
        $statement = $pdo->prepare('UPDATE users SET status = :status WHERE id = :id');
        $statement->execute(['status' => $status, 'id' => $userId]);
    }
}
