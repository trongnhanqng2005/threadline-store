<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final class HealthTest extends TestCase
{
    public function testHealthEndpointReachesMySql(): void
    {
        $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:18080';
        $curl = curl_init(rtrim($baseUrl, '/') . '/api/v1/health');
        self::assertNotFalse($curl);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 5,
        ]);

        $body = curl_exec($curl);
        self::assertIsString($body, curl_error($curl));
        self::assertSame(200, curl_getinfo($curl, CURLINFO_RESPONSE_CODE));
        self::assertSame('application/json; charset=utf-8', curl_getinfo($curl, CURLINFO_CONTENT_TYPE));

        self::assertJsonStringEqualsJsonString(
            '{"success":true,"data":{"status":"ok"},"error":null,"meta":{}}',
            $body,
        );
    }
}
