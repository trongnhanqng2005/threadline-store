<?php

declare(strict_types=1);

namespace App\Modules\Customer\Repository;

use PDO;

final readonly class AddressRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function transaction(callable $operation): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $result = $operation();
            $this->pdo->commit();
            return $result;
        } catch (\Throwable $exception) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $exception;
        }
    }

    public function lockUser(string $userId): void
    {
        $statement = $this->pdo->prepare('SELECT id FROM users WHERE id = :id FOR UPDATE');
        $statement->execute(['id' => $userId]);
    }

    public function list(string $userId, int $limit, int $offset): array
    {
        $count = $this->pdo->prepare('SELECT COUNT(*) FROM user_addresses WHERE user_id = :user_id');
        $count->execute(['user_id' => $userId]);
        $total = (int) $count->fetchColumn();
        $statement = $this->pdo->prepare(
            'SELECT id, recipient_name, recipient_phone, province, district, ward, street_address, is_default
             FROM user_addresses WHERE user_id = :user_id ORDER BY id DESC LIMIT :limit OFFSET :offset',
        );
        $statement->bindValue(':user_id', $userId);
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
        $statement->execute();
        return ['rows' => $statement->fetchAll(), 'total' => $total];
    }

    public function find(string $id, string $userId): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT id, recipient_name, recipient_phone, province, district, ward, street_address, is_default
             FROM user_addresses WHERE id = :id AND user_id = :user_id LIMIT 1',
        );
        $statement->execute(['id' => $id, 'user_id' => $userId]);
        return $statement->fetch() ?: null;
    }

    public function insert(string $userId, array $fields): string
    {
        $fields['is_default'] = $fields['is_default'] ? 1 : 0;
        $statement = $this->pdo->prepare(
            'INSERT INTO user_addresses (user_id, recipient_name, recipient_phone, province, district, ward, street_address, is_default)
             VALUES (:user_id, :recipient_name, :recipient_phone, :province, :district, :ward, :street_address, :is_default)',
        );
        $statement->execute(['user_id' => $userId] + $fields);
        return (string) $this->pdo->lastInsertId();
    }

    public function update(string $id, string $userId, array $fields): void
    {
        if (array_key_exists('is_default', $fields)) {
            $fields['is_default'] = $fields['is_default'] ? 1 : 0;
        }
        $columns = ['recipient_name', 'recipient_phone', 'province', 'district', 'ward', 'street_address', 'is_default'];
        $sets = [];
        foreach ($columns as $column) {
            if (array_key_exists($column, $fields)) {
                $sets[] = "$column = :$column";
            }
        }
        if ($sets === []) {
            return;
        }
        $fields['id'] = $id;
        $fields['user_id'] = $userId;
        $statement = $this->pdo->prepare(
            'UPDATE user_addresses SET ' . implode(', ', $sets) . ' WHERE id = :id AND user_id = :user_id',
        );
        $statement->execute($fields);
    }

    public function clearDefaults(string $userId, ?string $exceptId = null): void
    {
        $sql = 'UPDATE user_addresses SET is_default = 0 WHERE user_id = :user_id';
        $params = ['user_id' => $userId];
        if ($exceptId !== null) {
            $sql .= ' AND id <> :except_id';
            $params['except_id'] = $exceptId;
        }
        $statement = $this->pdo->prepare($sql);
        $statement->execute($params);
    }

    public function delete(string $id, string $userId): void
    {
        $statement = $this->pdo->prepare('DELETE FROM user_addresses WHERE id = :id AND user_id = :user_id');
        $statement->execute(['id' => $id, 'user_id' => $userId]);
    }
}
