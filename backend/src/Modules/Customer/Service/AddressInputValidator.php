<?php

declare(strict_types=1);

namespace App\Modules\Customer\Service;

use App\Core\Exception\ValidationException;
use App\Core\Validation\CharacterLength;

final class AddressInputValidator
{
    private const REQUIRED_FIELDS = ['recipient_name', 'recipient_phone', 'province', 'ward', 'street_address'];
    private const ALL_FIELDS = ['recipient_name', 'recipient_phone', 'province', 'district', 'ward', 'street_address', 'is_default'];

    public static function validate(array $input, bool $create): array
    {
        $errors = [];
        $fields = [];
        foreach ($input as $key => $value) {
            if (!in_array($key, self::ALL_FIELDS, true)) {
                $errors[$key][] = "$key không được hỗ trợ.";
                continue;
            }
            if ($key === 'is_default') {
                if (!is_bool($value) && !in_array($value, [0, 1, '0', '1'], true)) {
                    $errors[$key][] = 'is_default phải là boolean.';
                } else {
                    $fields[$key] = (bool) $value;
                }
                continue;
            }
            $maximum = match ($key) {
                'recipient_name' => 120,
                'recipient_phone' => 20,
                'province', 'district', 'ward' => 100,
                default => 255,
            };
            if ($key === 'district' && $value === null) {
                $fields[$key] = null;
            } elseif (!is_string($value) || CharacterLength::of($value) === null
                || trim($value) === '' || CharacterLength::of(trim($value)) > $maximum) {
                $errors[$key][] = "$key phải là chuỗi không rỗng, tối đa $maximum ký tự.";
            } else {
                $fields[$key] = trim($value);
            }
        }
        if ($create) {
            foreach (self::REQUIRED_FIELDS as $field) {
                if (!array_key_exists($field, $fields)) {
                    $errors[$field][] = "$field là bắt buộc.";
                }
            }
        }
        if ($errors !== []) {
            throw new ValidationException($errors);
        }
        return $fields;
    }
}
