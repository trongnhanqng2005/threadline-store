<?php

declare(strict_types=1);

namespace App\Modules\Auth\Repository;

use PDO;
use PDOException;

final readonly class AuthRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public function customerRoleId(): int
    {
        $statement = $this->pdo->prepare("SELECT id FROM roles WHERE code = 'customer'");
        $statement->execute();
        return (int) $statement->fetchColumn();
    }

    public function create(array $input): string
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO users (role_id, full_name, email, phone, password_hash, status)
             VALUES (:role_id, :full_name, :email, :phone, :password_hash, 'active')",
        );
        $statement->execute($input);
        return (string) $this->pdo->lastInsertId();
    }

    public function findByEmail(string $email): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT u.id, u.role_id, u.full_name, u.email, u.phone, u.password_hash, u.status, u.created_at, r.code AS role_code
             FROM users u JOIN roles r ON r.id = u.role_id WHERE u.email = :email LIMIT 1',
        );
        $statement->execute(['email' => $email]);
        return $statement->fetch() ?: null;
    }

    public function findById(string $id): ?array
    {
        $statement = $this->pdo->prepare(
            'SELECT u.id, u.full_name, u.email, u.phone, u.status, u.created_at, r.code AS role_code
             FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = :id LIMIT 1',
        );
        $statement->execute(['id' => $id]);
        return $statement->fetch() ?: null;
    }

    public function updateProfile(string $id, array $fields): void
    {
        $allowed = ['full_name', 'email', 'phone'];
        $sets = [];
        foreach ($allowed as $field) {
            if (array_key_exists($field, $fields)) {
                $sets[] = "$field = :$field";
            }
        }
        if ($sets === []) {
            return;
        }
        $fields['id'] = $id;
        $statement = $this->pdo->prepare('UPDATE users SET ' . implode(', ', $sets) . ' WHERE id = :id');
        $statement->execute($fields);
    }

    public function uniqueConflict(PDOException $exception): ?string
    {
        if ((string) ($exception->errorInfo[0] ?? '') !== '23000') {
            return null;
        }
        $message = strtolower((string) ($exception->errorInfo[2] ?? ''));
        if (str_contains($message, 'email')) {
            return 'DUPLICATE_EMAIL';
        }
        if (str_contains($message, 'phone')) {
            return 'DUPLICATE_PHONE';
        }
        return null;
    }
}
