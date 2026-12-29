<?php

declare(strict_types=1);

use App\Core\Exception\ValidationException;
use App\Core\Validation\AuthInputValidator;
use App\Core\Validation\CharacterLength;
use App\Modules\Customer\Service\AddressInputValidator;
use PHPUnit\Framework\TestCase;

final class InputValidationTest extends TestCase
{
    public function testEmailNormalizationAndValidation(): void
    {
        self::assertSame('shop@example.test', AuthInputValidator::normalizeEmail(' shop@example.test '));
        self::assertTrue(AuthInputValidator::isValidEmail(' shop@example.test '));
        self::assertFalse(AuthInputValidator::isValidEmail('invalid email'));
    }

    public function testRegistrationPasswordUsesUnicodeCharactersAndUtf8ByteLimit(): void
    {
        self::assertTrue(AuthInputValidator::isValidRegistrationPassword('MậtKhẩu?'));
        self::assertTrue(AuthInputValidator::isValidRegistrationPassword(str_repeat('a', 72)));
        self::assertFalse(AuthInputValidator::isValidRegistrationPassword('MậtKhẩ'));
        self::assertFalse(AuthInputValidator::isValidRegistrationPassword(str_repeat('ậ', 25)));
        self::assertFalse(AuthInputValidator::isValidRegistrationPassword("invalid\xFFvalue"));
        self::assertSame(3, CharacterLength::of('áĐ🙂'));
    }

    public function testAddressValidationTrimsFieldsAndPreservesNullableDistrict(): void
    {
        $valid = AddressInputValidator::validate([
            'recipient_name' => ' Lan ',
            'recipient_phone' => ' 0900000000 ',
            'province' => ' Hà Nội ',
            'district' => null,
            'ward' => ' Ward ',
            'street_address' => ' 1 Street ',
            'is_default' => false,
        ], true);

        self::assertSame('Lan', $valid['recipient_name']);
        self::assertNull($valid['district']);
        self::assertFalse($valid['is_default']);
    }

    public function testAddressValidationRejectsInvalidRequiredValues(): void
    {
        try {
            AddressInputValidator::validate([
                'recipient_name' => ' ',
                'recipient_phone' => null,
                'province' => 'Hà Nội',
                'ward' => 'Ward',
                'street_address' => 'Street',
                'district' => 42,
            ], true);
            self::fail('Invalid address values should be rejected.');
        } catch (ValidationException $exception) {
            self::assertArrayHasKey('recipient_name', $exception->fields);
            self::assertArrayHasKey('recipient_phone', $exception->fields);
            self::assertArrayHasKey('district', $exception->fields);
        }
    }
}
