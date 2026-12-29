<?php

declare(strict_types=1);

trait ApiTestSupport
{
    /** @return array{status: int, body: string, json: array<string, mixed>} */
    protected function request(string $path, string $method = 'GET', ?array $json = null, array $headers = []): array
    {
        $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:18082';
        $curl = curl_init(rtrim($baseUrl, '/') . $path);
        self::assertNotFalse($curl);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_HTTPHEADER => array_merge(
                ['Accept: application/json', 'Content-Type: application/json'],
                $headers,
            ),
        ]);
        if ($json !== null) {
            curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($json, JSON_THROW_ON_ERROR));
        }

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

    /** @return array<string, string> */
    protected function bearer(string $token): array
    {
        return ['Authorization: Bearer ' . $token];
    }

    /** @return array{status: int, body: string, json: array<string, mixed>} */
    protected function upload(string $path, string $filePath, string $filename, string $mime, array $fields, array $headers): array
    {
        $baseUrl = getenv('HEALTH_TEST_BASE_URL') ?: 'http://127.0.0.1:18082';
        $curl = curl_init(rtrim($baseUrl, '/') . $path);
        self::assertNotFalse($curl);
        $fields['file'] = new CURLFile($filePath, $mime, $filename);
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $fields,
            CURLOPT_HTTPHEADER => array_merge(['Accept: application/json'], $headers),
        ]);
        $body = curl_exec($curl);
        $error = curl_error($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        self::assertIsString($body, $error);
        return ['status' => $status, 'body' => $body, 'json' => json_decode($body, true, 512, JSON_THROW_ON_ERROR)];
    }

    /** @return list<array{status: int, body: string, json: array<string, mixed>}> */
    protected function concurrentTestApiRequests(string $path, string $method, array $json, array $headers): array
    {
        $baseUrls = ['http://127.0.0.1:18082', 'http://127.0.0.1:18083'];
        foreach ($baseUrls as $baseUrl) {
            $ready = curl_init($baseUrl . '/__test/ready');
            self::assertNotFalse($ready);
            curl_setopt_array($ready, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 3]);
            $body = curl_exec($ready);
            $status = (int) curl_getinfo($ready, CURLINFO_RESPONSE_CODE);
            $error = curl_error($ready);
            curl_close($ready);
            self::assertIsString($body, $error);
            self::assertSame(200, $status, $baseUrl . ' test API readiness failed.');
            self::assertSame('{"status":"ready","database":"threadline_store_test"}', $body);
        }

        $multi = curl_multi_init();
        $handles = [];
        foreach ($baseUrls as $baseUrl) {
            $handle = curl_init($baseUrl . $path);
            self::assertNotFalse($handle);
            curl_setopt_array($handle, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
                CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_HTTPHEADER => array_merge(
                    ['Accept: application/json', 'Content-Type: application/json'],
                    $headers,
                ),
                CURLOPT_POSTFIELDS => json_encode($json, JSON_THROW_ON_ERROR),
            ]);
            curl_multi_add_handle($multi, $handle);
            $handles[] = $handle;
        }

        do {
            do {
                $result = curl_multi_exec($multi, $active);
            } while ($result === CURLM_CALL_MULTI_PERFORM);
            self::assertSame(CURLM_OK, $result, 'Concurrent test API requests could not execute.');
            if ($active > 0 && curl_multi_select($multi, 1.0) === -1) {
                usleep(1000);
            }
        } while ($active > 0);

        $responses = [];
        foreach ($handles as $handle) {
            $responseBody = curl_multi_getcontent($handle);
            self::assertIsString($responseBody, curl_error($handle));
            $responses[] = [
                'status' => (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE),
                'body' => $responseBody,
                'json' => json_decode($responseBody, true, 512, JSON_THROW_ON_ERROR),
            ];
            curl_multi_remove_handle($multi, $handle);
            curl_close($handle);
        }
        curl_multi_close($multi);

        return $responses;
    }

    /** @return array<string, mixed> */
    protected function registerUser(string $suffix): array
    {
        $response = $this->request('/api/v1/auth/register', 'POST', [
            'full_name' => 'Integration ' . $suffix,
            'email' => $suffix . '@example.test',
            'phone' => '09' . substr(hash('sha256', $suffix), 0, 8),
            'password' => 'StrongPass123!',
        ]);
        self::assertSame(201, $response['status'], $response['body']);

        return $response['json']['data'];
    }
}
