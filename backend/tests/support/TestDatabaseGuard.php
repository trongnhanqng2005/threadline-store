<?php

declare(strict_types=1);

namespace Tests\Support;

use Dotenv\Dotenv;
use PDO;
use RuntimeException;
use Throwable;

final class TestDatabaseGuard
{
    public const HOST = '127.0.0.1';
    public const PORT = '3306';
    public const DATABASE = 'threadline_store_test';
    public const API_PORT = '18082';

    public static function connect(): PDO
    {
        $backendRoot = dirname(__DIR__, 2);
        $config = require $backendRoot . '/config/database.php';
        if ($config['host'] !== self::HOST || (string) $config['port'] !== self::PORT || $config['name'] !== self::DATABASE) {
            throw new RuntimeException('Test database guard rejected the configured host, port, or database.');
        }

        try {
            $pdo = new PDO(
                sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', self::HOST, self::PORT, self::DATABASE),
                $config['username'],
                $config['password'],
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false],
            );
            $actualDatabase = $pdo->query('SELECT DATABASE()')->fetchColumn();
        } catch (Throwable) {
            throw new RuntimeException('Test database guard could not verify the configured MySQL database.');
        }

        if ($actualDatabase !== self::DATABASE) {
            throw new RuntimeException('Test database guard rejected the connected MySQL database.');
        }

        return $pdo;
    }

    public static function verifyApiServer(): void
    {
        $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:' . self::API_PORT;
        $parts = parse_url($baseUrl);
        if (($parts['scheme'] ?? null) !== 'http'
            || ($parts['host'] ?? null) !== self::HOST
            || (string) ($parts['port'] ?? '') !== self::API_PORT
            || array_key_exists('user', $parts)
            || array_key_exists('pass', $parts)
            || array_key_exists('query', $parts)
            || array_key_exists('fragment', $parts)
            || rtrim($parts['path'] ?? '', '/') !== '') {
            throw new RuntimeException('Test API guard rejected the configured HTTP endpoint.');
        }

        $curl = curl_init($baseUrl . '/__test/ready');
        if ($curl === false) {
            throw new RuntimeException('Test API guard could not initialize its readiness check.');
        }
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 3]);
        $body = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);

        if ($status !== 200 || $body !== '{"status":"ready","database":"threadline_store_test"}') {
            throw new RuntimeException('Test API guard did not receive the test server readiness proof.');
        }
    }

    public static function loadLocalTestEnvironment(): void
    {
        $backendRoot = dirname(__DIR__, 2);

        foreach ([
            'DB_HOST' => self::HOST,
            'DB_PORT' => self::PORT,
            'DB_DATABASE' => self::DATABASE,
        ] as $key => $expected) {
            $current = getenv($key);
            if ($current !== false && $current !== $expected) {
                throw new RuntimeException('Test database guard rejected the supplied ' . $key . '.');
            }
        }

        $healthBaseUrl = getenv('HEALTH_TEST_BASE_URL');
        if ($healthBaseUrl !== false && $healthBaseUrl !== 'http://127.0.0.1:' . self::API_PORT) {
            throw new RuntimeException('Test API guard rejected the supplied HTTP endpoint.');
        }

        Dotenv::createMutable($backendRoot, '.env.test.local')->safeLoad();

        foreach ([
            'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD', 'JWT_SECRET', 'JWT_TTL_SECONDS',
            'APP_ENV', 'PAYOS_DRIVER', 'PAYOS_CHECKSUM_KEY', 'PAYOS_RETURN_URL', 'PAYOS_CANCEL_URL', 'PAYOS_EXPIRE_MINUTES',
        ] as $key) {
            $value = $_ENV[$key] ?? $_SERVER[$key] ?? null;
            if (is_string($value)) {
                putenv($key . '=' . $value);
            }
        }

        if (getenv('APP_ENV') === false) putenv('APP_ENV=test');
        if (getenv('PAYOS_CHECKSUM_KEY') === false) putenv('PAYOS_CHECKSUM_KEY=threadline-test-payos-checksum');

        if ($healthBaseUrl === false) {
            putenv('HEALTH_TEST_BASE_URL');
            unset($_ENV['HEALTH_TEST_BASE_URL'], $_SERVER['HEALTH_TEST_BASE_URL']);
        } else {
            putenv('HEALTH_TEST_BASE_URL=' . $healthBaseUrl);
            $_ENV['HEALTH_TEST_BASE_URL'] = $healthBaseUrl;
            $_SERVER['HEALTH_TEST_BASE_URL'] = $healthBaseUrl;
        }
    }
}
