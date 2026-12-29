<?php

declare(strict_types=1);

namespace App\Modules\Admin\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Core\Validation\CharacterLength;

final class OrderRules
{
    private const DELIVERY = [
        'pending' => 'preparing',
        'preparing' => 'shipping',
        'shipping' => 'delivered',
    ];

    public static function nextDeliveryStatus(string $current): ?string
    {
        return self::DELIVERY[$current] ?? null;
    }

    public static function cancellationSource(array $history): string
    {
        foreach (array_reverse($history) as $event) {
            if ($event['to_status'] === 'cancel_requested') {
                return (string) ($event['from_status'] ?? '');
            }
        }
        throw new ApiException(409, 'INVALID_STATE_TRANSITION', 'Không tìm thấy yêu cầu hủy đã lưu.');
    }

    public static function rejectionNote(mixed $note): string
    {
        $length = is_string($note) ? CharacterLength::of(trim($note)) : null;
        if (!is_string($note) || trim($note) === '' || $length === null || $length > 255) {
            throw new ValidationException(['note' => ['note là bắt buộc và tối đa 255 ký tự.']]);
        }
        return trim($note);
    }

    public static function assertCodEligible(string $orderStatus, string $paymentStatus): void
    {
        if ($orderStatus !== 'delivered' || $paymentStatus !== 'unpaid') {
            throw new ApiException(409, 'INVALID_STATE_TRANSITION', 'Chỉ ghi nhận COD chưa thanh toán sau khi giao thành công.');
        }
    }
}
