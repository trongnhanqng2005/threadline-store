<?php

declare(strict_types=1);

namespace App\Core\Database;

use PDO;

final class Database
{
    private ?PDO $connection = null;

    /** @param array{host: string, port: string, name: string, username: string, password: string} $config */
    public function __construct(private readonly array $config)
    {
    }

    public function connection(): PDO
    {
        return $this->connection ??= new PDO(
            sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                $this->config['host'],
                $this->config['port'],
                $this->config['name'],
            ),
            $this->config['username'],
            $this->config['password'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ],
        );
    }
}
