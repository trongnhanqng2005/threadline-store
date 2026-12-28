<?php

declare(strict_types=1);

trait ApiTestSupport
{
    /** @return array{status: int, body: string, json: array<string, mixed>} */
    protected function request(string $path): array
    {
        $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:18080';
        $curl = curl_init(rtrim($baseUrl, '/') . $path);
        self::assertNotFalse($curl);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
        ]);

        $body = curl_exec($curl);
        $error = curl_error($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        self::assertIsString($body, $error);

        return [
            'status' => $status,
            'body' => $body,
            'json' => json_decode($body, true, 512, JSON_THROW_ON_ERROR),
        ];
    }
}
