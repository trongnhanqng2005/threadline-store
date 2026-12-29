<?php

declare(strict_types=1);

namespace App\Core\Middleware;

use App\Core\Exception\ApiException;
use App\Core\Http\Request;
use App\Core\Security\TokenService;
use App\Modules\Auth\Repository\AuthRepository;
use Closure;
use Firebase\JWT\ExpiredException;
use Throwable;

final readonly class AuthMiddleware
{
    public function __construct(
        private TokenService $tokens,
        private AuthRepository $users,
        private RoleMiddleware $roles,
    ) {
    }

    /** @param list<string> $roles */
    public function handle(Request $request, array $roles, Closure $next): mixed
    {
        $header = $request->header('authorization');
        if ($header === null || preg_match('/^Bearer\s+(\S+)$/i', $header, $matches) !== 1) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Cần token Bearer hợp lệ.');
        }

        try {
            $claims = $this->tokens->decode($matches[1]);
        } catch (ExpiredException) {
            throw new ApiException(401, 'TOKEN_EXPIRED', 'Token đã hết hạn.');
        } catch (Throwable) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Token không hợp lệ.');
        }

        $userId = isset($claims->sub) ? (string) $claims->sub : '';
        if ($userId === '' || preg_match('/^[1-9][0-9]*$/', $userId) !== 1) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Token không hợp lệ.');
        }
        $user = $this->users->findById($userId);
        if ($user === null) {
            throw new ApiException(401, 'UNAUTHENTICATED', 'Token không hợp lệ.');
        }
        if ($user['status'] === 'locked') {
            throw new ApiException(403, 'ACCOUNT_LOCKED', 'Tài khoản đã bị khóa.');
        }
        $this->roles->authorize($user['role_code'], $roles);

        return $next($user);
    }
}
