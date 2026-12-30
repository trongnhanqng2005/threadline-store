<?php

declare(strict_types=1);

namespace App\Modules\Payment\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Modules\Checkout\Service\CheckoutRules;
use App\Modules\Payment\Repository\PaymentRepository;
use App\Payment\Gateway\PaymentGatewayInterface;
use App\Payment\Gateway\PayosWebhookVerifier;

final readonly class PaymentService
{
    public function __construct(
        private PaymentRepository $payments,
        private PaymentGatewayInterface $gateway,
        private PayosWebhookVerifier $verifier,
        private string $returnUrl,
        private string $cancelUrl,
        private int $expiryMinutes = 15,
    ) {
        if ($expiryMinutes < 1 || $expiryMinutes > 1440) {
            throw new \InvalidArgumentException('PayOS expiry minutes must be between 1 and 1440.');
        }
        foreach ([$returnUrl, $cancelUrl] as $url) {
            $candidate = str_contains($url, '{orderId}') ? str_replace('{orderId}', '1', $url) : $url;
            $parts = parse_url($candidate);
            if (!is_array($parts) || !in_array($parts['scheme'] ?? null, ['http', 'https'], true) || !isset($parts['host'])) {
                throw new \InvalidArgumentException('PayOS return and cancel URLs must be absolute HTTP URLs.');
            }
        }
    }

    public function start(string $orderId): array
    {
        $order = $this->payments->order($orderId);
        if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        if (!PaymentRules::isIntegerVndAmount((string) $order['total_amount'])) {
            throw new ApiException(422, 'INVALID_PAYMENT_AMOUNT', 'Tổng tiền PayOS phải là số nguyên đồng Việt Nam.');
        }
        if ($order['payment_method'] !== 'payos' || !PaymentRules::canSettleOrder($order['order_status'], $order['payment_status'])) {
            throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Đơn hàng không thể bắt đầu thanh toán PayOS.');
        }
        $attempt = $this->payments->transaction(function () use ($orderId, $order): array {
            $locked = $this->payments->order($orderId, null, true);
            if ($locked === null || !PaymentRules::canSettleOrder($locked['order_status'], $locked['payment_status'])) {
                throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Đơn hàng không thể bắt đầu thanh toán PayOS.');
            }
            $last = $this->payments->latest($orderId, true);
            if ($last !== null && $last['status'] === 'pending') return $last;
            $code = (string) random_int(100000000, 999999999999);
            $expiry = time() + ($this->expiryMinutes * 60);
            $this->payments->create($orderId, $code, $locked['total_amount'], $expiry);
            return $this->payments->latest($orderId, true) ?? throw new \RuntimeException('Payment attempt was not created.');
        });
        if ($attempt['checkout_url'] !== null && $attempt['payment_link_id'] !== null) return $this->payments->presentAttempt($attempt);
        return $this->createProviderLink($order, $attempt);
    }

    public function get(string $userId, string $orderId): array
    {
        $order = $this->ownedOrder($userId, $orderId);
        return $this->payments->paymentData((string) $order['id']);
    }

    public function check(string $userId, string $orderId): array
    {
        $order = $this->ownedOrder($userId, $orderId);
        if ($order['payment_method'] !== 'payos') return $this->payments->paymentData($orderId);
        $attempt = $this->payments->latest($orderId);
        if ($attempt !== null && $attempt['status'] === 'pending') $this->reconcile($attempt);
        return $this->payments->paymentData($orderId);
    }

    public function retry(string $userId, string $orderId): array
    {
        $order = $this->ownedOrder($userId, $orderId);
        if ($order['payment_method'] !== 'payos' || !PaymentRules::canSettleOrder($order['order_status'], $order['payment_status'])) {
            throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Đơn hàng không thể tiếp tục thanh toán PayOS.');
        }
        $last = $this->payments->latest($orderId);
        if ($last !== null && $last['status'] === 'pending') {
            $provider = $this->lookup($last);
            if ($provider['exists'] && $provider['status'] === 'pending') {
                if (!$this->matchesProviderIdentity($last, $provider)) {
                    throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
                }
                if (PaymentRules::matchesSuccessfulLookup($last, $provider)) $this->settleLookup($last, $provider);
                if (($last['payment_link_id'] === null || $last['checkout_url'] === null)
                    && is_string($provider['linkId'] ?? null)
                    && is_string($provider['checkoutUrl'] ?? null)
                    && is_string($provider['qrCode'] ?? null)) {
                    $this->payments->transaction(function () use ($last, $provider): void {
                        $this->payments->order($last['order_id'], null, true);
                        $locked = $this->payments->byCode($last['payos_order_code'], true);
                        if ($locked !== null && $locked['status'] === 'pending') {
                            $this->payments->updateLink((string) $locked['id'], $provider['linkId'], $provider['checkoutUrl'], $provider['qrCode'], $provider['expiry'] ?? null);
                        }
                    });
                }
                return $this->payments->paymentData($orderId);
            }
            if ($provider['exists'] && $provider['settled']) {
                if (!PaymentRules::matchesSuccessfulLookup($last, $provider)) {
                    throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
                }
                $this->settleLookup($last, $provider);
                return $this->payments->paymentData($orderId);
            }
            if ($provider['exists'] && !$this->matchesProviderIdentity($last, $provider)) {
                throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
            }
            if ($provider['exists'] && in_array($provider['status'], ['cancelled', 'expired'], true)) {
                $this->reconcile($last);
                throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Liên kết PayOS đã kết thúc; hãy tạo đơn hàng mới.');
            }
            if (!PaymentRules::isVerifiedTerminalNonPaid($provider)) {
                throw new ApiException(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Chưa thể xác định trạng thái thanh toán.');
            }
            $this->payments->transaction(function () use ($orderId, $last): void {
                $this->payments->order($orderId, null, true);
                $lockedAttempt = $this->payments->byCode($last['payos_order_code'], true);
                if ($lockedAttempt !== null && $lockedAttempt['status'] === 'pending') {
                    $this->payments->setStatus((string) $lockedAttempt['id'], 'failed');
                }
            });
        }
        $this->start($orderId);
        return $this->payments->paymentData($orderId);
    }

    public function cancel(string $userId, string $orderId): array
    {
        $order = $this->ownedOrder($userId, $orderId);
        if ($order['payment_method'] !== 'payos' || !PaymentRules::canSettleOrder($order['order_status'], $order['payment_status'])) {
            throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Đơn hàng không thể hủy thanh toán.');
        }
        $attempt = $this->payments->latest($orderId);
        if ($attempt === null || $attempt['status'] !== 'pending') {
            throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Phiên thanh toán không còn hiệu lực.');
        }
        $provider = $this->lookup($attempt);
        if (!$provider['exists']) {
            throw new ApiException(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Chưa thể xác minh trạng thái thanh toán.');
        }
        if ($provider['settled']) {
            if (!PaymentRules::matchesSuccessfulLookup($attempt, $provider)) {
                throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
            }
            $this->settleLookup($attempt, $provider);
            throw new ApiException(409, 'ALREADY_PAID', 'Đơn hàng đã được thanh toán.');
        }
        if ($provider['exists'] && !$this->matchesProviderIdentity($attempt, $provider)) {
            throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
        }
        if ($provider['exists'] && $provider['status'] === 'pending') {
            try {
                $provider = $this->gateway->cancel((int) $attempt['payos_order_code'], 'Customer cancelled payment');
            } catch (\Throwable) {
                throw new ApiException(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Chưa thể hủy phiên thanh toán trên cổng.');
            }
            if (($provider['reference'] ?? null) !== (int) $attempt['payos_order_code']
                || !in_array($provider['status'] ?? null, ['cancelled', 'expired'], true)) {
                throw new ApiException(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Cổng thanh toán chưa xác nhận hủy phiên.');
            }
        } elseif ($provider['exists'] && !in_array($provider['status'], ['cancelled', 'expired'], true)) {
            throw new ApiException(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Chưa thể xác minh trạng thái thanh toán.');
        }
        $this->payments->transaction(function () use ($orderId, $attempt): void {
            $locked = $this->payments->order($orderId, null, true);
            if ($locked === null || !PaymentRules::canSettleOrder($locked['order_status'], $locked['payment_status'])) {
                throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Đơn hàng đã thay đổi trạng thái.');
            }
            $current = $this->payments->byCode($attempt['payos_order_code'], true);
            if ($current === null || $current['status'] !== 'pending') {
                throw new ApiException(409, 'INVALID_PAYMENT_STATE', 'Phiên thanh toán đã thay đổi trạng thái.');
            }
            $this->payments->setStatus((string) $current['id'], 'cancelled');
            $this->payments->cancelOrderAndRestock($orderId, 'Customer cancelled PayOS payment');
        });
        return $this->payments->paymentData($orderId);
    }

    public function staffHistory(string $orderId): array
    {
        if ($this->payments->order($orderId) === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        return $this->payments->paymentData($orderId, true);
    }

    public function reconciliationQueue(int $page, int $limit): array
    {
        if ($page < 1 || $limit < 1 || $limit > 100) {
            throw new ValidationException(['pagination' => ['page must be positive and limit must be between 1 and 100.']]);
        }
        return $this->payments->reconciliationQueue($page, $limit);
    }

    public function resolveReconciliation(string $orderId, string $staffId, array $input): array
    {
        $source = $input['evidence_source'] ?? null;
        $evidence = $input['payment_reference'] ?? null;
        $note = $input['note'] ?? null;
        if (count($input) !== 3 || !is_string($source) || !in_array($source, ['payos_dashboard', 'payos_support'], true)) {
            throw new ValidationException(['evidence_source' => ['Choose payos_dashboard or payos_support.']]);
        }
        if (!is_string($evidence) || trim($evidence) === '' || strlen(trim($evidence)) > 191) {
            throw new ValidationException(['payment_reference' => ['A non-empty external evidence reference of at most 191 characters is required.']]);
        }
        if (!is_string($note) || trim($note) === '' || strlen(trim($note)) > 500) {
            throw new ValidationException(['note' => ['A non-empty staff attestation note of at most 500 characters is required.']]);
        }
        $evidence = trim($evidence);
        $note = trim($note);
        $order = $this->payments->order($orderId);
        if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        $queue = $this->payments->reconciliationForOrder($orderId);
        if ($queue === null) throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Đơn hàng chưa có mục đối soát cần xử lý.');
        if ($order['payment_status'] === 'paid' || $queue['status'] === 'settled') {
            throw new ApiException(409, 'PAYMENT_ALREADY_PAID', 'Đơn hàng đã được thanh toán.');
        }
        if ($queue['status'] === 'closed_unpaid') {
            if ($queue['evidence_source'] !== $source || $queue['evidence_reference'] !== $evidence || $queue['staff_note'] !== $note) {
                throw new ApiException(409, 'PAYMENT_RECONCILIATION_ALREADY_RESOLVED', 'Mục đối soát đã được xử lý bằng bằng chứng khác.');
            }
            return $this->payments->paymentData($orderId, true);
        }
        if ($order['payment_method'] !== 'payos') {
            throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Chỉ hỗ trợ đối soát PayOS.');
        }
        $attempt = $this->payments->byCode((string) $queue['payos_order_code']);
        if ($attempt === null) throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Không tìm thấy lần thanh toán cần đối soát.');
        $provider = $this->lookup($attempt);
        if ($provider['settled']) {
            if (!PaymentRules::matchesSuccessfulLookup($attempt, $provider)) {
                throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
            }
            $this->settleLookup($attempt, $provider);
            throw new ApiException(409, 'PAYMENT_ALREADY_PAID', 'Nhà cung cấp xác nhận đơn hàng đã được thanh toán.');
        }
        if ($provider['exists'] && $provider['status'] === 'pending') {
            throw new ApiException(409, 'PAYMENT_PROVIDER_ACTIVE', 'Liên kết thanh toán vẫn đang hoạt động.');
        }
        if ($provider['exists'] && (!$this->matchesProviderIdentity($attempt, $provider)
            || !$this->isVerifiedUnpaidTerminal($attempt, $provider))) {
            throw new ApiException(409, 'PAYMENT_PROVIDER_AMBIGUOUS', 'Kết quả nhà cung cấp chưa đủ căn cứ để đóng đối soát.');
        }
        if (!$provider['exists'] && $attempt['payment_link_id'] !== null) {
            throw new ApiException(409, 'PAYMENT_PROVIDER_AMBIGUOUS', 'Không thể xác minh liên kết đã lưu với nhà cung cấp.');
        }

        $lookupResult = $provider['exists'] ? (string) $provider['status'] : 'http_404';
        $this->payments->transaction(function () use ($orderId, $attempt, $staffId, $source, $evidence, $note, $lookupResult): void {
            $lockedOrder = $this->payments->order($orderId, null, true);
            $lockedAttempt = $this->payments->byCode($attempt['payos_order_code'], true);
            $queue = $this->payments->reconciliationForOrder($orderId, true);
            if ($lockedOrder === null || $lockedAttempt === null || $queue === null) {
                throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Mục đối soát đã thay đổi.');
            }
            if ($queue['status'] === 'closed_unpaid') {
                if ($queue['evidence_source'] === $source && $queue['evidence_reference'] === $evidence && $queue['staff_note'] === $note) return;
                throw new ApiException(409, 'PAYMENT_RECONCILIATION_ALREADY_RESOLVED', 'Mục đối soát đã được xử lý bằng bằng chứng khác.');
            }
            if ($lockedOrder['payment_status'] === 'paid' || $lockedAttempt['status'] === 'paid') {
                throw new ApiException(409, 'PAYMENT_ALREADY_PAID', 'Đơn hàng đã được thanh toán.');
            }
            if ($lockedOrder['order_status'] !== 'pending' || $lockedOrder['payment_status'] !== 'unpaid'
                || $lockedAttempt['status'] !== 'pending' || $lockedAttempt['payment_link_id'] !== null) {
                throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Trạng thái thanh toán đã thay đổi.');
            }
            $this->payments->setStatus((string) $lockedAttempt['id'], 'failed');
            $this->payments->cancelOrderAndRestock($orderId, 'PayOS payment manually reconciled as not paid');
            if (!$this->payments->closeReconciliation((string) $queue['id'], $staffId, $source, $evidence, $note, $lookupResult)) {
                throw new ApiException(409, 'PAYMENT_RECONCILIATION_ALREADY_RESOLVED', 'Mục đối soát đã được xử lý.');
            }
        });
        return $this->payments->paymentData($orderId, true);
    }

    public function checkReconciliation(string $orderId): array
    {
        $order = $this->payments->order($orderId);
        if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        $queue = $this->payments->reconciliationForOrder($orderId);
        if ($queue === null) throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Đơn hàng chưa có mục đối soát cần kiểm tra.');
        if (in_array($queue['status'], ['settled', 'late_paid'], true)) return $this->payments->paymentData($orderId, true);
        if ($queue['status'] !== 'closed_unpaid') {
            throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Chỉ có thể kiểm tra lại mục đã đóng thủ công.');
        }
        $attempt = $this->payments->byCode((string) $queue['payos_order_code']);
        if ($attempt === null) throw new ApiException(409, 'PAYMENT_RECONCILIATION_NOT_ELIGIBLE', 'Không tìm thấy lần thanh toán cần kiểm tra.');
        $provider = $this->lookup($attempt);
        if ($provider['settled']) {
            if (!PaymentRules::matchesSuccessfulLookup($attempt, $provider)) {
                throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
            }
            $this->settleLookup($attempt, $provider);
        } elseif ($provider['exists'] && (!$this->matchesProviderIdentity($attempt, $provider)
            || ($provider['status'] === 'paid' && !$this->isVerifiedUnpaidTerminal($attempt, $provider)))) {
            throw new ApiException(409, 'PAYMENT_PROVIDER_AMBIGUOUS', 'Kết quả nhà cung cấp chưa đủ căn cứ để cập nhật đối soát.');
        }
        return $this->payments->paymentData($orderId, true);
    }

    public function webhook(array $envelope, string $rawBody): array
    {
        $data = $envelope['data'] ?? null;
        $signature = $envelope['signature'] ?? null;
        if (!is_array($data) || !is_string($signature) || !$this->verifier->verify($data, $signature)) {
            throw new ApiException(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook PayOS không hợp lệ.');
        }
        $code = $this->positiveInt($data['orderCode'] ?? null);
        $eventKey = $this->positiveString($data['reference'] ?? null);
        $amount = $data['amount'] ?? null;
        $success = ($data['code'] ?? null) === '00';
        if ($code === null || $eventKey === null || !is_int($amount) || $amount <= 0 || !$success || ($data['currency'] ?? null) !== 'VND') {
            throw new ApiException(422, 'INVALID_PAYMENT_EVENT', 'Webhook thanh toán không hợp lệ.');
        }
        $result = $this->payments->transaction(function () use ($code, $eventKey, $amount, $data, $rawBody): array {
            $attempt = $this->payments->byCode((string) $code);
            if ($attempt === null) return ['confirmation_sample' => true];
            $order = $this->payments->order((string) $attempt['order_id'], null, true);
            $locked = $this->payments->byCode((string) $code, true);
            if ($order === null || $locked === null) throw new ApiException(404, 'PAYMENT_NOT_FOUND', 'Không tìm thấy phiên thanh toán.');
            if (PaymentRules::matchesSuccessfulLookup($locked, [
                'exists' => true, 'settled' => true, 'amount' => $amount, 'reference' => $code,
                'status' => 'paid', 'linkId' => $data['paymentLinkId'] ?? null,
            ]) === false) {
                throw new ApiException(422, 'PAYMENT_MISMATCH', 'Số tiền hoặc mã đơn thanh toán không khớp.');
            }
            $reconciliation = $this->payments->reconciliationForOrder((string) $order['id'], true);
            $queuedUnknownLink = $reconciliation !== null && in_array($reconciliation['status'], ['open', 'closed_unpaid'], true)
                && $locked['payment_link_id'] === null;
            $latePaidEventReplay = $locked['payment_link_id'] === null && is_string($data['paymentLinkId'] ?? null)
                && $this->payments->hasMatchingRecordedPaymentEvent($eventKey, (string) $code, $amount, $data['paymentLinkId']);
            if ((!is_string($locked['payment_link_id']) || !is_string($data['paymentLinkId'] ?? null)
                || !hash_equals($locked['payment_link_id'], $data['paymentLinkId'])) && !$queuedUnknownLink && !$latePaidEventReplay) {
                throw new ApiException(422, 'PAYMENT_MISMATCH', 'Liên kết thanh toán không khớp đơn hàng.');
            }
            $recorded = $this->payments->recordEvent(
                $eventKey, hash('sha256', $rawBody), (string) $code,
                $order['order_status'] === 'cancelled' || $locked['status'] === 'expired' ? 'late_success' : 'paid',
                $data,
            );
            if (!$recorded) return ['duplicate' => true];
            $this->payments->setStatus((string) $locked['id'], 'paid', true);
            if ($order['order_status'] === 'cancelled' && $reconciliation !== null && $reconciliation['status'] === 'closed_unpaid') {
                $this->payments->markManualLatePaid((string) $locked['id'], (string) $order['id']);
            } else {
                $this->payments->settleReconciliation((string) $locked['id']);
            }
            if (PaymentRules::canSettleOrder($order['order_status'], $order['payment_status'])) {
                $this->payments->updateOrderPaid((string) $order['id']);
            }
            return ['duplicate' => false];
        });
        return ['accepted' => true, ...$result];
    }

    public function expireDue(int $now, int $limit = 100, bool $enqueueUnresolved = true): int
    {
        if ($enqueueUnresolved) $this->queueUnresolvedCreates($now, $limit);
        $candidates = $this->payments->expiredCodes($now, $limit);
        $expired = 0;
        foreach ($candidates as $candidate) {
            $attempt = $this->payments->byCode($candidate['payos_order_code']);
            if ($attempt === null) continue;
            try {
                $provider = $this->lookup($attempt);
            } catch (ApiException) {
                continue;
            }
            if ($provider['settled']) {
                if (PaymentRules::matchesSuccessfulLookup($attempt, $provider)) $this->settleLookup($attempt, $provider);
                continue;
            }
            if (!$provider['exists'] || !$this->matchesProviderIdentity($attempt, $provider)
                || !in_array($provider['status'], ['pending', 'failed', 'cancelled', 'expired'], true)) continue;
            if ($provider['exists'] && $provider['status'] === 'pending') {
                try {
                    $cancelled = $this->gateway->cancel((int) $attempt['payos_order_code'], 'Payment expired');
                } catch (\Throwable) {
                    continue;
                }
                if (($cancelled['reference'] ?? null) !== (int) $attempt['payos_order_code']
                    || !in_array($cancelled['status'] ?? null, ['cancelled', 'expired'], true)) continue;
            }
            $changed = $this->payments->transaction(function () use ($candidate, $now): bool {
                $order = $this->payments->order($candidate['order_id'], null, true);
                $locked = $this->payments->byCode($candidate['payos_order_code'], true);
                if ($order === null || $locked === null || $locked['status'] !== 'pending'
                    || $locked['expires_at_epoch'] === null || (int) $locked['expires_at_epoch'] > $now
                    || $order['order_status'] !== 'pending' || $order['payment_status'] !== 'unpaid') return false;
                $this->payments->setStatus((string) $locked['id'], 'expired');
                $this->payments->cancelOrderAndRestock((string) $order['id'], 'PayOS payment expired');
                return true;
            });
            if ($changed) $expired++;
        }
        return $expired;
    }

    public function queueUnresolvedCreates(int $now, int $limit = 100): int
    {
        $queued = 0;
        foreach ($this->payments->unresolvedCreateClaims($now - 900, $limit) as $candidate) {
            $attempt = $this->payments->byCode($candidate['payos_order_code']);
            if ($attempt === null) continue;
            try {
                $provider = $this->lookup($attempt);
            } catch (ApiException) {
                continue;
            }
            if ($provider['settled']) {
                if (PaymentRules::matchesSuccessfulLookup($attempt, $provider)) $this->settleLookup($attempt, $provider);
                continue;
            }
            if ($provider['exists']) continue;
            $this->payments->transaction(function () use ($candidate, &$queued): void {
                $order = $this->payments->order($candidate['order_id'], null, true);
                $attempt = $this->payments->byCode($candidate['payos_order_code'], true);
                if ($order === null || $attempt === null || $attempt['status'] !== 'pending'
                    || $attempt['payment_link_id'] !== null || $order['payment_method'] !== 'payos'
                    || $order['order_status'] !== 'pending' || $order['payment_status'] !== 'unpaid') return;
                $this->payments->enqueueReconciliation((string) $attempt['id']);
                $queued++;
            });
        }
        return $queued;
    }

    private function createProviderLink(array $order, array $attempt): array
    {
        $claimed = $this->payments->transaction(function () use ($attempt): bool {
            $this->payments->order($attempt['order_id'], null, true);
            $locked = $this->payments->byCode($attempt['payos_order_code'], true);
            return $locked !== null && $locked['status'] === 'pending'
                && $this->payments->claimCreate((string) $locked['id']);
        });
        if (!$claimed) {
            return $this->payments->presentAttempt($this->payments->latest((string) $order['id']) ?? $attempt);
        }
        $expiry = (int) $attempt['expires_at_epoch'];
        $orderSuffix = substr((string) preg_replace('/[^A-Za-z0-9]/', '', (string) $order['order_code']), -4);
        try {
            $response = $this->gateway->createCheckout([
                'orderCode' => (int) $attempt['payos_order_code'],
                'amount' => intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100),
                'description' => 'Order' . str_pad($orderSuffix, 4, '0', STR_PAD_LEFT),
                'returnUrl' => $this->orderReturnUrl($this->returnUrl, (string) $order['id']),
                'cancelUrl' => $this->orderReturnUrl($this->cancelUrl, (string) $order['id']),
                'expiredAt' => $expiry,
            ]);
        } catch (\Throwable) {
            return $this->payments->presentAttempt($this->payments->latest((string) $order['id']) ?? $attempt);
        }
        if (($response['reference'] ?? null) !== (int) $attempt['payos_order_code']
            || ($response['amount'] ?? null) !== intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100)
            || !is_string($response['linkId'] ?? null)
            || !is_string($response['checkoutUrl'] ?? null)
            || !is_string($response['qrCode'] ?? null)) {
            return $this->payments->presentAttempt($this->payments->latest((string) $order['id']) ?? $attempt);
        }
        $this->payments->transaction(function () use ($attempt, $response): void {
            $this->payments->order($attempt['order_id'], null, true);
            $locked = $this->payments->byCode($attempt['payos_order_code'], true);
            if ($locked !== null && $locked['status'] === 'pending') {
                $this->payments->updateLink((string) $locked['id'], $response['linkId'], $response['checkoutUrl'], $response['qrCode'], $response['expiry'] ?? null);
            }
        });
        return $this->payments->presentAttempt($this->payments->latest((string) $attempt['order_id']) ?? $attempt);
    }

    private function reconcile(array $attempt): void
    {
        $provider = $this->lookup($attempt);
        if (!$provider['exists']) return;
        if ($provider['settled']) {
            if (!PaymentRules::matchesSuccessfulLookup($attempt, $provider)) {
                throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
            }
            $this->settleLookup($attempt, $provider);
        } elseif (PaymentRules::isVerifiedTerminalNonPaid($provider)) {
            if (!$this->matchesProviderIdentity($attempt, $provider)) {
                throw new ApiException(409, 'PAYMENT_MISMATCH', 'Dữ liệu thanh toán không khớp đơn hàng.');
            }
            $this->payments->transaction(function () use ($attempt, $provider): void {
                $this->payments->order($attempt['order_id'], null, true);
                $locked = $this->payments->byCode($attempt['payos_order_code'], true);
                if ($locked !== null && $locked['status'] === 'pending') {
                    $this->payments->setStatus((string) $locked['id'], $provider['status']);
                    if (in_array($provider['status'], ['cancelled', 'expired'], true)) {
                        $this->payments->cancelOrderAndRestock($attempt['order_id'], 'PayOS payment expired');
                    }
                }
            });
        }
    }

    private function lookup(array $attempt): array
    {
        try {
            return $this->gateway->lookup(
                (int) $attempt['payos_order_code'], $attempt['payment_link_id'],
                intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100),
                $attempt['expires_at_epoch'] === null ? null : (int) $attempt['expires_at_epoch'],
            );
        } catch (\Throwable) {
            throw new ApiException(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Chưa thể xác minh trạng thái trên cổng thanh toán.');
        }
    }

    private function settleLookup(array $attempt, array $provider): void
    {
        $this->payments->transaction(function () use ($attempt, $provider): void {
            $order = $this->payments->order($attempt['order_id'], null, true);
            $locked = $this->payments->byCode($attempt['payos_order_code'], true);
            $reconciliation = $this->payments->reconciliationForOrder((string) $attempt['order_id'], true);
            if ($order === null || $locked === null || !PaymentRules::matchesSuccessfulLookup($locked, $provider)) return;
            $transactionId = $provider['transactionId'] ?? null;
            $eventKey = is_string($transactionId) && $transactionId !== ''
                ? $transactionId : 'lookup:' . $locked['payos_order_code'];
            $payload = [
                'orderCode' => (int) $locked['payos_order_code'],
                'amount' => $provider['amount'],
                'reference' => $transactionId,
                'code' => '00',
                'currency' => 'VND',
                'paymentLinkId' => $provider['linkId'],
            ];
            $late = $order['order_status'] === 'cancelled' || $locked['status'] === 'expired';
            $this->payments->recordEvent(
                $eventKey,
                hash('sha256', json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)),
                (string) $locked['payos_order_code'],
                $late ? 'late_success' : ($transactionId === null ? 'lookup_paid' : 'paid'),
                $payload,
            );
            if ($locked['status'] !== 'paid') $this->payments->setStatus((string) $locked['id'], 'paid', true);
            if ($order['order_status'] === 'cancelled' && $reconciliation !== null && $reconciliation['status'] === 'closed_unpaid') {
                $this->payments->markManualLatePaid((string) $locked['id'], (string) $order['id']);
            } else {
                $this->payments->settleReconciliation((string) $locked['id']);
            }
            if (PaymentRules::canSettleOrder($order['order_status'], $order['payment_status'])) {
                $this->payments->updateOrderPaid((string) $order['id']);
            }
        });
    }

    private function ownedOrder(string $userId, string $orderId): array
    {
        if (preg_match('/^[1-9][0-9]*$/', $orderId) !== 1) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        $order = $this->payments->order($orderId, $userId);
        if ($order === null) throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
        return $order;
    }

    private function positiveInt(mixed $value): ?int
    {
        if ((!is_int($value) && !(is_string($value) && ctype_digit($value))) || (int) $value <= 0) return null;
        return (int) $value;
    }

    private function positiveString(mixed $value): ?string
    {
        if ((!is_int($value) && !is_string($value)) || preg_match('/^[A-Za-z0-9_-]{1,191}$/', (string) $value) !== 1) return null;
        return (string) $value;
    }

    private function matchesProviderIdentity(array $attempt, array $provider): bool
    {
        $providerLink = $provider['linkId'] ?? null;
        return PaymentRules::isIntegerVndAmount((string) $attempt['amount'])
            && ($provider['reference'] ?? null) === (int) $attempt['payos_order_code']
            && ($provider['amount'] ?? null) === intdiv(CheckoutRules::moneyToMinorUnits($attempt['amount']), 100)
            && ($providerLink === null || (is_string($providerLink) && $providerLink !== ''))
            && ($attempt['payment_link_id'] === null || (is_string($providerLink) && hash_equals((string) $attempt['payment_link_id'], $providerLink)));
    }

    private function isVerifiedUnpaidTerminal(array $attempt, array $provider): bool
    {
        if (!PaymentRules::isVerifiedTerminalNonPaid($provider)) return false;
        if (!is_string($provider['linkId'] ?? null) || $provider['linkId'] === '') return false;
        $amount = intdiv(CheckoutRules::moneyToMinorUnits((string) $attempt['amount']), 100);
        return (($provider['amountPaid'] ?? null) === null || $provider['amountPaid'] === 0)
            && (($provider['amountRemaining'] ?? null) === null || $provider['amountRemaining'] === $amount);
    }

    private function orderReturnUrl(string $baseUrl, string $orderId): string
    {
        if (str_contains($baseUrl, '{orderId}')) return str_replace('{orderId}', rawurlencode($orderId), $baseUrl);
        $parts = parse_url($baseUrl);
        if (!is_array($parts) || !isset($parts['scheme'], $parts['host'])) {
            throw new ApiException(503, 'PAYMENT_UNAVAILABLE', 'Địa chỉ quay lại PayOS chưa được cấu hình.');
        }
        $path = rtrim($parts['path'] ?? '', '/') . '/' . rawurlencode($orderId);
        $url = $parts['scheme'] . '://' . $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '') . $path;
        if (isset($parts['query'])) $url .= '?' . $parts['query'];
        return $url;
    }
}
