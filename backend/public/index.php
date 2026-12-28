<?php

declare(strict_types=1);

use App\Core\Database\Database;
use App\Core\ExceptionHandler;
use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Core\Http\Router;
use App\Core\Middleware\CorsMiddleware;
use App\Modules\Catalog\Controller\CatalogController;
use App\Modules\Catalog\Repository\CatalogRepository;
use App\Modules\Catalog\Service\CatalogService;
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

$catalogController = new CatalogController(new CatalogService(new CatalogRepository($database->connection())));
$router->get('/api/v1/categories', static fn (Request $request): JsonResponse => $catalogController->categories($request));
$router->get('/api/v1/colors', static fn (): JsonResponse => $catalogController->colors());
$router->get('/api/v1/sizes', static fn (Request $request): JsonResponse => $catalogController->sizes($request));
$router->get('/api/v1/products', static fn (Request $request): JsonResponse => $catalogController->products($request));
$router->get('/api/v1/products/{product_id}', static fn (Request $request, array $params): JsonResponse => $catalogController->productById($request, $params));
$router->get('/api/v1/products/slug/{slug}', static fn (Request $request, array $params): JsonResponse => $catalogController->productBySlug($request, $params));
$router->get('/api/v1/storefront/settings', static fn (): JsonResponse => $catalogController->storefrontSettings());

$request = Request::fromGlobals();
(new CorsMiddleware($app['cors_allowed_origins']))->handle($request, $router)->send();
