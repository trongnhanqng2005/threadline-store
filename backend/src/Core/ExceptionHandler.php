<?php

declare(strict_types=1);

namespace App\Core;

use App\Core\Exception\ValidationException;
use App\Core\Exception\ApiException;
use App\Core\Exception\BadRequestException;
use App\Core\Http\JsonResponse;
use PDOException;
use Throwable;

final class ExceptionHandler
{
    public static function respond(Throwable $exception): void
    {
        if ($exception instanceof ValidationException) {
            JsonResponse::validationError($exception->fields)->send();
            return;
        }

        if ($exception instanceof ApiException) {
            JsonResponse::error($exception->status, $exception->errorCode, $exception->getMessage())->send();
            return;
        }

        if ($exception instanceof BadRequestException) {
            JsonResponse::error(400, 'MALFORMED_JSON', 'JSON request không hợp lệ.')->send();
            return;
        }

        if ($exception instanceof PDOException) {
            error_log('Threadline Store: database operation failed.');
            self::databaseUnavailable()->send();
            return;
        }

        error_log('Threadline Store: unhandled ' . $exception::class);
        JsonResponse::error(500, 'INTERNAL_ERROR', 'Đã xảy ra lỗi máy chủ.')->send();
    }

    public static function databaseUnavailable(): JsonResponse
    {
        return JsonResponse::error(503, 'DATABASE_UNAVAILABLE', 'Cơ sở dữ liệu chưa sẵn sàng.');
    }
}
