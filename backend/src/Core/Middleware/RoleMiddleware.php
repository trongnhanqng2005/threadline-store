<?php

declare(strict_types=1);

namespace App\Core\Middleware;

use App\Core\Exception\ApiException;

final class RoleMiddleware
{
    /** @param list<string> $allowedRoles */
    public function authorize(string $role, array $allowedRoles): void
    {
        if (!in_array($role, $allowedRoles, true)) {
            throw new ApiException(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
        }
    }
}
