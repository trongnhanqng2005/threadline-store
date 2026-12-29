<?php

declare(strict_types=1);

use App\Core\ExceptionHandler;
use PHPUnit\Framework\TestCase;

final class ExceptionHandlerTest extends TestCase
{
    public function testOnlyConnectionFailuresMapToUnavailableDatabase(): void
    {
        $connectionFailure = new PDOException('opaque');
        $connectionFailure->errorInfo = ['HY000', 2002, 'opaque'];
        $queryFailure = new PDOException('opaque');
        $queryFailure->errorInfo = ['23000', 1062, 'opaque'];

        self::assertTrue(ExceptionHandler::isDatabaseUnavailable($connectionFailure));
        self::assertFalse(ExceptionHandler::isDatabaseUnavailable($queryFailure));
    }

    public function testRespondMapsConnectionAndUnexpectedDatabaseFailuresToSafeEnvelopes(): void
    {
        foreach ([
            [['HY000', 2002, 'private connection details'], 503, 'DATABASE_UNAVAILABLE'],
            [['23000', 1062, 'private query details'], 500, 'INTERNAL_ERROR'],
        ] as [$errorInfo, $expectedStatus, $expectedCode]) {
            $exception = new PDOException('private exception details');
            $exception->errorInfo = $errorInfo;
            ob_start();
            try {
                ExceptionHandler::respond($exception);
                $body = ob_get_contents();
            } finally {
                ob_end_clean();
            }

            self::assertSame($expectedStatus, http_response_code());
            $response = json_decode((string) $body, true, 512, JSON_THROW_ON_ERROR);
            self::assertFalse($response['success']);
            self::assertSame($expectedCode, $response['error']['code']);
            self::assertArrayHasKey('details', $response['error']);
            self::assertStringNotContainsString('private', (string) $body);
        }
        http_response_code(200);
    }
}
