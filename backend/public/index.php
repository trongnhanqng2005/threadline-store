<?php

declare(strict_types=1);

use App\Core\Database\Database;
use App\Core\ExceptionHandler;
use App\Core\Http\JsonResponse;
use App\Core\Http\Request;
use App\Core\Http\Router;
use App\Core\Middleware\CorsMiddleware;
use App\Core\Middleware\AuthMiddleware;
use App\Core\Middleware\RoleMiddleware;
use App\Core\Security\TokenService;
use App\Modules\Auth\Controller\AuthController;
use App\Modules\Auth\Repository\AuthRepository;
use App\Modules\Auth\Service\AuthService;
use App\Modules\Customer\Controller\AddressController;
use App\Modules\Customer\Repository\AddressRepository;
use App\Modules\Customer\Service\AddressService;
use App\Modules\Catalog\Controller\CatalogController;
use App\Modules\Catalog\Repository\CatalogRepository;
use App\Modules\Catalog\Service\CatalogService;
use App\Modules\Checkout\Controller\CartController;
use App\Modules\Checkout\Controller\CheckoutController;
use App\Modules\Checkout\Repository\CheckoutRepository;
use App\Modules\Checkout\Service\CartService;
use App\Modules\Checkout\Service\CheckoutService;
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
$authRepository = new AuthRepository($database->connection());
$tokenService = new TokenService();
$authController = new AuthController(new AuthService($authRepository, $tokenService));
$addressController = new AddressController(new AddressService(new AddressRepository($database->connection())));
$authMiddleware = new AuthMiddleware($tokenService, $authRepository, new RoleMiddleware());
$checkoutRepository = new CheckoutRepository($database->connection());
$cartController = new CartController(new CartService($checkoutRepository));
$checkoutSecret = getenv('JWT_SECRET') ?: ($_ENV['JWT_SECRET'] ?? $_SERVER['JWT_SECRET'] ?? '');
$checkoutService = new CheckoutService($checkoutRepository, $checkoutSecret);
$checkoutController = new CheckoutController($checkoutService);

$router->post('/api/v1/auth/register', static fn (Request $request): JsonResponse => $authController->register($request));
$router->post('/api/v1/auth/login', static fn (Request $request): JsonResponse => $authController->login($request));
$router->post('/api/v1/auth/logout', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer', 'staff', 'admin'],
    static fn (): JsonResponse => $authController->logout(),
));
$router->get('/api/v1/me', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer', 'staff', 'admin'],
    static fn (array $user): JsonResponse => $authController->profile($user),
));
$router->patch('/api/v1/me', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer', 'staff', 'admin'],
    static fn (array $user): JsonResponse => $authController->updateProfile($user, $request),
));
$router->get('/api/v1/me/addresses', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $addressController->list($user, $request),
));
$router->post('/api/v1/me/addresses', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $addressController->create($user, $request),
));
$router->get('/api/v1/me/addresses/{address_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $addressController->get($user, $params),
));
$router->patch('/api/v1/me/addresses/{address_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $addressController->update($user, $request, $params),
));
$router->put('/api/v1/me/addresses/{address_id}/default', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $addressController->setDefault($user, $params),
));
$router->delete('/api/v1/me/addresses/{address_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $addressController->delete($user, $params),
));
$router->get('/api/v1/categories', static fn (Request $request): JsonResponse => $catalogController->categories($request));
$router->get('/api/v1/colors', static fn (): JsonResponse => $catalogController->colors());
$router->get('/api/v1/sizes', static fn (Request $request): JsonResponse => $catalogController->sizes($request));
$router->get('/api/v1/products', static fn (Request $request): JsonResponse => $catalogController->products($request));
$router->get('/api/v1/products/{product_id}', static fn (Request $request, array $params): JsonResponse => $catalogController->productById($request, $params));
$router->get('/api/v1/products/slug/{slug}', static fn (Request $request, array $params): JsonResponse => $catalogController->productBySlug($request, $params));
$router->get('/api/v1/storefront/settings', static fn (): JsonResponse => $catalogController->storefrontSettings());
$router->get('/api/v1/me/cart', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $cartController->get($user),
));
$router->post('/api/v1/me/cart/items', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $cartController->add($user, $request),
));
$router->patch('/api/v1/me/cart/items/{item_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $cartController->update($user, $request, $params),
));
$router->delete('/api/v1/me/cart/items/{item_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $cartController->delete($user, $params),
));
$router->put('/api/v1/me/cart/sync', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $cartController->sync($user, $request),
));
$router->post('/api/v1/checkout/preview', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $checkoutController->preview($user, $request),
));
$router->post('/api/v1/orders', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $checkoutController->createOrder($user, $request),
));
$router->get('/api/v1/me/orders', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $checkoutController->listOrders($user, $request),
));
$router->get('/api/v1/me/orders/{order_id}/status-history', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $checkoutController->statusHistory($user, $params),
));
$router->post('/api/v1/me/orders/{order_id}/cancellation', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $checkoutController->requestCancellation($user, $request, $params),
));
$router->get('/api/v1/me/orders/{order_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request,
    ['customer'],
    static fn (array $user): JsonResponse => $checkoutController->getOrder($user, $params),
));

$request = Request::fromGlobals();
(new CorsMiddleware($app['cors_allowed_origins']))->handle($request, $router)->send();
