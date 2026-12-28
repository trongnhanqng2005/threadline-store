<?php

declare(strict_types=1);

use App\Core\Database\Database;
use App\Core\ExceptionHandler;
use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Core\Http\Router;
use App\Core\Middleware\CorsMiddleware;
use Dotenv\Dotenv;

$root = dirname(__DIR__);
ini_set('display_errors', '0');
require $root . '/vendor/autoload.php';
set_exception_handler([ExceptionHandler::class, 'respond']);

Dotenv::createImmutable($root)->safeLoad();

$app = require $root . '/config/app.php';
$database = new Database(require $root . '/config/database.php');
$router = new Router();
$router->get('/api/v1/health', static function () use ($database): JsonResponse {
    header('Cache-Control: no-store');
    $probe = $database->connection()->prepare('SELECT 1');
    $probe->execute();

    return (int) $probe->fetchColumn() === 1
        ? JsonResponse::success(['status' => 'ok'])
        : ExceptionHandler::databaseUnavailable();
});

$request = Request::fromGlobals();
(new CorsMiddleware($app['cors_allowed_origins']))->handle($request, $router)->send();
