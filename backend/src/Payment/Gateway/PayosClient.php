<?php

declare(strict_types=1);

namespace App\Payment\Gateway;

final class PayosClient implements PaymentGatewayInterface
{
    private const API_BASE_URL = 'https://api-merchant.payos.vn/v2/payment-requests';

    public function __construct(
        private readonly string $clientId,
        private readonly string $apiKey,
        private readonly string $checksumKey,
    ) {
        if ($clientId === '' || $apiKey === '' || $checksumKey === '') {
            throw new \InvalidArgumentException('PayOS credentials are required.');
        }
    }

    public function createCheckout(array $request): array
    {
        $orderCode = $this->positiveInt($request['orderCode'] ?? null, 'orderCode');
        $amount = $this->positiveInt($request['amount'] ?? null, 'amount');
        $description = $request['description'] ?? null;
        $returnUrl = $request['returnUrl'] ?? null;
        $cancelUrl = $request['cancelUrl'] ?? null;
        if (!is_string($description) || $description === '' || !is_string($returnUrl) || !is_string($cancelUrl)) {
            throw new \InvalidArgumentException('PayOS checkout description and URLs are required.');
        }

        $signed = [
            'amount' => $amount,
            'cancelUrl' => $cancelUrl,
            'description' => $description,
            'orderCode' => $orderCode,
            'returnUrl' => $returnUrl,
        ];
        $body = $signed + ['signature' => hash_hmac('sha256', PayosWebhookVerifier::canonicalize($signed), $this->checksumKey)];
        if (isset($request['expiredAt'])) {
            $body['expiredAt'] = $this->positiveInt($request['expiredAt'], 'expiredAt');
        }

        return $this->normalize($this->request('POST', '', $body), $orderCode, $amount, true);
    }

    public function lookup(
        int $orderCode,
        ?string $expectedLinkId = null,
        ?int $expectedAmount = null,
        ?int $expectedExpiry = null,
    ): array
    {
        $orderCode = $this->positiveInt($orderCode, 'orderCode');
        $response = $this->request('GET', '/' . $orderCode, null, true);
        if (($response['_notFound'] ?? false) === true) {
            return [
                'exists' => false,
                'settled' => false,
                'amount' => 0,
                'amountPaid' => null,
                'amountRemaining' => null,
                'reference' => $orderCode,
                'transactionId' => null,
                'expiry' => null,
                'linkId' => null,
                'status' => 'failed',
                'checkoutUrl' => null,
                'qrCode' => null,
            ];
        }
        return $this->normalize($response, $orderCode, null, false);
    }

    public function cancel(int $orderCode, string $reason): array
    {
        $orderCode = $this->positiveInt($orderCode, 'orderCode');
        $response = $this->request('POST', '/' . $orderCode . '/cancel', ['cancellationReason' => $reason]);
        return $this->normalize($response, $orderCode, null, false);
    }

    public static function mapStatus(string $status): string
    {
        return match (strtoupper($status)) {
            'PENDING', 'PROCESSING' => 'pending',
            'PAID' => 'paid',
            'CANCELLED', 'CANCELED' => 'cancelled',
            'EXPIRED' => 'expired',
            'FAILED' => 'failed',
            default => 'unknown',
        };
    }

    public static function verifyResponseSignature(array $data, string $signature, string $checksumKey): bool
    {
        if ($checksumKey === '' || preg_match('/\A[0-9a-f]{64}\z/i', $signature) !== 1) {
            return false;
        }

        try {
            $expected = hash_hmac('sha256', self::canonicalizeResponseData($data), $checksumKey);
        } catch (\InvalidArgumentException|\JsonException) {
            return false;
        }

        return hash_equals($expected, strtolower($signature));
    }

    public static function transactionReference(array $transactions): ?string
    {
        $references = [];
        if (is_string($transactions['reference'] ?? null) && trim($transactions['reference']) !== '') {
            $references[] = trim($transactions['reference']);
        }
        foreach ($transactions as $transaction) {
            if (!is_array($transaction)) {
                continue;
            }
            $reference = $transaction['reference'] ?? null;
            if (is_string($reference) && trim($reference) !== '') {
                $references[] = trim($reference);
            }
        }
        $references = array_values(array_unique($references));

        return count($references) === 1 ? $references[0] : null;
    }

    public static function isFullyPaid(string $status, int $amount, ?int $amountPaid, ?int $amountRemaining): bool
    {
        return $status === 'paid' && $amountPaid === $amount && $amountRemaining === 0;
    }

    private function normalize(array $response, int $orderCode, ?int $fallbackAmount, bool $includeCheckout): array
    {
        $data = $response['data'] ?? null;
        if (!is_array($data) || ($response['code'] ?? null) !== '00') {
            throw new \RuntimeException('PayOS returned an invalid payment response.');
        }
        $signature = $response['signature'] ?? null;
        if (!is_string($signature) || !self::verifyResponseSignature($data, $signature, $this->checksumKey)) {
            throw new \RuntimeException('PayOS returned an invalid payment response signature.');
        }
        $providerOrderCode = $this->positiveInt($data['orderCode'] ?? null, 'provider orderCode');
        if ($providerOrderCode !== $orderCode) {
            throw new \RuntimeException('PayOS returned a mismatched order code.');
        }
        $amount = $this->positiveInt($data['amount'] ?? $fallbackAmount, 'provider amount');
        $status = self::mapStatus(is_string($data['status'] ?? null) ? $data['status'] : '');
        $linkId = $data['paymentLinkId'] ?? $data['id'] ?? null;
        if ($linkId !== null && !is_string($linkId)) {
            throw new \RuntimeException('PayOS returned an invalid payment link ID.');
        }
        $amountPaid = isset($data['amountPaid']) ? $this->nonNegativeInt($data['amountPaid'], 'provider amountPaid') : null;
        $amountRemaining = isset($data['amountRemaining'])
            ? $this->nonNegativeInt($data['amountRemaining'], 'provider amountRemaining')
            : null;
        $transactions = $data['transactions'] ?? [];
        if (!is_array($transactions)) {
            throw new \RuntimeException('PayOS returned invalid transaction details.');
        }
        $result = [
            'exists' => true,
            'settled' => self::isFullyPaid($status, $amount, $amountPaid, $amountRemaining),
            'amount' => $amount,
            'amountPaid' => $amountPaid,
            'amountRemaining' => $amountRemaining,
            'reference' => $providerOrderCode,
            'transactionId' => self::transactionReference($transactions),
            'expiry' => isset($data['expiredAt']) && is_numeric($data['expiredAt']) ? (int) $data['expiredAt'] : null,
            'linkId' => $linkId,
            'status' => $status,
            'checkoutUrl' => is_string($data['checkoutUrl'] ?? null) ? $data['checkoutUrl'] : null,
            'qrCode' => is_string($data['qrCode'] ?? null) ? $data['qrCode'] : null,
        ];
        if ($includeCheckout) {
            $checkoutUrl = $data['checkoutUrl'] ?? null;
            $qrCode = $data['qrCode'] ?? null;
            if (!is_string($checkoutUrl) || !is_string($qrCode)) {
                throw new \RuntimeException('PayOS returned incomplete checkout details.');
            }
            $result['checkoutUrl'] = $checkoutUrl;
            $result['qrCode'] = $qrCode;
        }

        return $result;
    }

    private static function canonicalizeResponseData(array $data): string
    {
        ksort($data, SORT_STRING);
        $pairs = [];
        foreach ($data as $key => $value) {
            if ($value === null || $value === 'null' || $value === 'undefined') {
                $value = '';
            } elseif (is_bool($value)) {
                $value = $value ? 'true' : 'false';
            } elseif (is_array($value)) {
                $value = json_encode(
                    self::sortResponseValue($value),
                    JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES,
                );
            } elseif (!is_scalar($value)) {
                throw new \InvalidArgumentException('PayOS response signature data must contain scalar values or arrays.');
            }
            $pairs[] = $key . '=' . (string) $value;
        }

        return implode('&', $pairs);
    }

    private static function sortResponseValue(array $value): array
    {
        if (!array_is_list($value)) {
            ksort($value, SORT_STRING);
        }
        foreach ($value as $key => $item) {
            if (is_array($item)) {
                $value[$key] = self::sortResponseValue($item);
            } elseif ($item === null || $item === 'null' || $item === 'undefined') {
                $value[$key] = '';
            }
        }

        return $value;
    }

    private function request(string $method, string $path, ?array $body = null, bool $notFoundIsEmpty = false): array
    {
        if (!function_exists('curl_init')) {
            throw new \RuntimeException('PayOS transport is unavailable.');
        }
        $handle = curl_init(self::API_BASE_URL . $path);
        if ($handle === false) {
            throw new \RuntimeException('PayOS transport could not be initialized.');
        }
        $headers = [
            'x-client-id: ' . $this->clientId,
            'x-api-key: ' . $this->apiKey,
            'Accept: application/json',
        ];
        $options = [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 15,
            CURLOPT_HTTPHEADER => $headers,
        ];
        if ($body !== null) {
            $encoded = json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $options[CURLOPT_POSTFIELDS] = $encoded;
            $options[CURLOPT_HTTPHEADER][] = 'Content-Type: application/json';
        }
        curl_setopt_array($handle, $options);
        $raw = curl_exec($handle);
        $status = (int) curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        curl_close($handle);
        if ($notFoundIsEmpty && $status === 404) {
            return ['_notFound' => true];
        }
        if (!is_string($raw) || $status < 200 || $status >= 300) {
            throw new \RuntimeException('PayOS request failed with HTTP status ' . $status . '.');
        }
        try {
            $decoded = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new \RuntimeException('PayOS returned invalid JSON.');
        }
        if (!is_array($decoded)) {
            throw new \RuntimeException('PayOS returned an invalid response.');
        }

        return $decoded;
    }

    private function positiveInt(mixed $value, string $field): int
    {
        if ((!is_int($value) && !(is_string($value) && ctype_digit($value))) || (int) $value <= 0) {
            throw new \InvalidArgumentException('PayOS ' . $field . ' must be a positive integer.');
        }
        return (int) $value;
    }

    private function nonNegativeInt(mixed $value, string $field): int
    {
        if ((!is_int($value) && !(is_string($value) && ctype_digit($value))) || (int) $value < 0) {
            throw new \RuntimeException('PayOS returned invalid ' . $field . '.');
        }
        return (int) $value;
    }
}
