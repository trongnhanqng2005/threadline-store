<?php

declare(strict_types=1);

namespace App\Modules\Customer\Service;

use App\Core\Exception\ApiException;
use App\Core\Exception\ValidationException;
use App\Modules\Customer\Repository\AddressRepository;

final readonly class AddressService
{

    public function __construct(private AddressRepository $repository)
    {
    }

    public function list(string $userId, array $query): array
    {
        $page = $this->paginationValue($query, 'page', 1, PHP_INT_MAX, 1);
        $limit = $this->paginationValue($query, 'limit', 1, 100, 20);
        if ($page - 1 > intdiv(PHP_INT_MAX, $limit)) {
            throw new ValidationException(['page' => ['page nằm ngoài phạm vi hỗ trợ.']]);
        }
        $result = $this->repository->list($userId, $limit, ($page - 1) * $limit);
        return [
            'data' => array_map([$this, 'serialize'], $result['rows']),
            'meta' => ['page' => $page, 'limit' => $limit, 'total' => $result['total'], 'total_pages' => $result['total'] === 0 ? 0 : (int) ceil($result['total'] / $limit)],
        ];
    }

    public function get(string $userId, string $id): array
    {
        return $this->owned($id, $userId);
    }

    public function create(string $userId, array $input): array
    {
        $fields = AddressInputValidator::validate($input, true);
        $fields['district'] ??= null;
        $fields['is_default'] ??= false;
        $id = $this->repository->transaction(function () use ($userId, $fields): string {
            if ($fields['is_default']) {
                $this->repository->lockUser($userId);
            }
            $id = $this->repository->insert($userId, $fields);
            if ($fields['is_default']) {
                $this->repository->clearDefaults($userId, $id);
            }
            return $id;
        });
        return $this->owned($id, $userId);
    }

    public function update(string $userId, string $id, array $input): array
    {
        $fields = AddressInputValidator::validate($input, false);
        if ($fields === []) {
            throw new ValidationException(['body' => ['Cần gửi ít nhất một trường có thể cập nhật.']]);
        }
        if (array_key_exists('is_default', $fields)) {
            $this->repository->transaction(function () use ($userId, $id, $fields): void {
                $this->repository->lockUser($userId);
                $this->owned($id, $userId);
                if ($fields['is_default']) {
                    $this->repository->clearDefaults($userId, $id);
                }
                $this->repository->update($id, $userId, $fields);
            });
        } else {
            $this->owned($id, $userId);
            $this->repository->update($id, $userId, $fields);
        }
        return $this->owned($id, $userId);
    }

    public function setDefault(string $userId, string $id): array
    {
        $this->repository->transaction(function () use ($userId, $id): void {
            $this->repository->lockUser($userId);
            $this->owned($id, $userId);
            $this->repository->clearDefaults($userId, $id);
            $this->repository->update($id, $userId, ['is_default' => true]);
        });
        return ['id' => $id, 'is_default' => true];
    }

    public function delete(string $userId, string $id): array
    {
        $this->repository->transaction(function () use ($userId, $id): void {
            $this->repository->lockUser($userId);
            $this->owned($id, $userId);
            $this->repository->delete($id, $userId);
        });
        return ['deleted' => true];
    }

    private function owned(string $id, string $userId): array
    {
        if (preg_match('/^[1-9][0-9]*$/', $id) !== 1 || ($address = $this->repository->find($id, $userId)) === null) {
            throw new ApiException(404, 'NOT_FOUND', 'Không tìm thấy địa chỉ.');
        }
        return $this->serialize($address);
    }

    private function serialize(array $row): array
    {
        return [
            'id' => (string) $row['id'],
            'recipient_name' => $row['recipient_name'],
            'recipient_phone' => $row['recipient_phone'],
            'province' => $row['province'],
            'district' => $row['district'],
            'ward' => $row['ward'],
            'street_address' => $row['street_address'],
            'is_default' => (bool) $row['is_default'],
        ];
    }

    private function paginationValue(array $query, string $field, int $min, int $max, int $default): int
    {
        if (!array_key_exists($field, $query)) {
            return $default;
        }
        $value = $query[$field];
        if (!is_string($value) || preg_match('/^[0-9]+$/', $value) !== 1 || strlen(ltrim($value, '0') ?: '0') > strlen((string) $max)
            || (int) $value < $min || (int) $value > $max) {
            throw new ValidationException([$field => ["$field nằm ngoài phạm vi hỗ trợ."]]);
        }
        return (int) $value;
    }
}
