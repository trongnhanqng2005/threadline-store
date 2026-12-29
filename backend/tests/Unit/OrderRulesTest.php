<?php

declare(strict_types=1);

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Modules\Admin\Service\OrderRules;
use PHPUnit\Framework\TestCase;

final class OrderRulesTest extends TestCase
{
    public function testDeliveryTransitionsAreStrictlySequential(): void
    {
        foreach ([
            'pending' => 'preparing',
            'preparing' => 'shipping',
            'shipping' => 'delivered',
            'cancel_requested' => null,
            'delivered' => null,
            'cancelled' => null,
            'unknown' => null,
        ] as $current => $expected) {
            self::assertSame($expected, OrderRules::nextDeliveryStatus($current), $current);
        }
    }

    public function testCancellationRestoresPersistedSourceAndRequiresHistory(): void
    {
        self::assertSame('pending', OrderRules::cancellationSource([
            ['from_status' => 'pending', 'to_status' => 'cancel_requested'],
            ['from_status' => 'cancel_requested', 'to_status' => 'pending'],
            ['from_status' => 'pending', 'to_status' => 'preparing'],
        ]));
        $this->expectException(ApiException::class);
        OrderRules::cancellationSource([]);
    }

    public function testRejectNoteValidation(): void
    {
        self::assertSame('Không thể tiếp nhận', OrderRules::rejectionNote(' Không thể tiếp nhận '));
        self::assertSame(str_repeat('ừ', 255), OrderRules::rejectionNote(str_repeat('ừ', 255)));
        try {
            OrderRules::rejectionNote(" \n ");
            self::fail('Blank notes must be rejected.');
        } catch (ValidationException) {
            self::assertTrue(true);
        }
        try {
            OrderRules::rejectionNote(str_repeat('ừ', 256));
            self::fail('Notes over 255 Unicode code points must be rejected.');
        } catch (ValidationException) {
            self::assertTrue(true);
        }
        $this->expectException(ValidationException::class);
        OrderRules::rejectionNote(str_repeat('x', 256));
    }

    public function testCodIsOnlyEligibleAfterDeliveryWhileUnpaid(): void
    {
        OrderRules::assertCodEligible('delivered', 'unpaid');
        foreach ([
            ['pending', 'unpaid'],
            ['preparing', 'unpaid'],
            ['shipping', 'unpaid'],
            ['cancelled', 'unpaid'],
            ['delivered', 'paid'],
        ] as [$status, $payment]) {
            try {
                OrderRules::assertCodEligible($status, $payment);
                self::fail("COD transition should reject {$status}/{$payment}.");
            } catch (ApiException) {
                self::assertTrue(true);
            }
        }
    }
}
