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
use App\Modules\Admin\Controller\AdminOrderController;
use App\Modules\Admin\Controller\AdminCatalogController;
use App\Modules\Admin\Repository\AdminCatalogRepository;
use App\Modules\Admin\Repository\AdminOrderRepository;
use App\Modules\Admin\Service\AdminCatalogService;
use App\Modules\Admin\Service\AdminOrderService;
use App\Modules\Payment\Controller\PaymentController;
use App\Modules\Payment\Repository\PaymentRepository;
use App\Modules\Payment\Service\PaymentService;
use App\Payment\Gateway\MockPaymentGateway;
use App\Payment\Gateway\PayosClient;
use App\Payment\Gateway\PayosWebhookVerifier;
use Dotenv\Dotenv;

$root = dirname(__DIR__);
ini_set('display_errors', '0');
require $root . '/vendor/autoload.php';
set_exception_handler([ExceptionHandler::class, 'respond']);

Dotenv::createImmutable($root)->safeLoad();

if (str_starts_with(explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0], '/uploads/')) {
    $relative = substr(explode('?', $_SERVER['REQUEST_URI'] ?? '/', 2)[0], strlen('/uploads/'));
    if (preg_match('/^[a-f0-9-]{36}\.(?:jpg|png|webp)$/', $relative) !== 1
        || !in_array(strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'), ['GET', 'HEAD'], true)) {
        http_response_code(preg_match('/^[a-f0-9-]{36}\.(?:jpg|png|webp)$/', $relative) === 1 ? 405 : 404);
        exit;
    }
    $configuredUploads = getenv('UPLOAD_STORAGE_PATH') ?: ($_ENV['UPLOAD_STORAGE_PATH'] ?? $_SERVER['UPLOAD_STORAGE_PATH'] ?? $root . '/storage/uploads');
    $uploadsRoot = realpath($configuredUploads);
    $publicRoot = realpath(__DIR__);
    $uploadPath = $uploadsRoot === false ? false : realpath($uploadsRoot . DIRECTORY_SEPARATOR . $relative);
    if ($uploadsRoot === false || $uploadPath === false
        || $publicRoot === false
        || str_starts_with(strtolower($uploadsRoot . DIRECTORY_SEPARATOR), strtolower($publicRoot . DIRECTORY_SEPARATOR))
        || !str_starts_with($uploadPath, $uploadsRoot . DIRECTORY_SEPARATOR)
        || !is_file($uploadPath)) {
        http_response_code(404);
        exit;
    }
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($uploadPath);
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        http_response_code(404);
        exit;
    }
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . filesize($uploadPath));
    header('X-Content-Type-Options: nosniff');
    if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
        readfile($uploadPath);
    }
    exit;
}

$app = require $root . '/config/app.php';
$databaseConfig = require $root . '/config/database.php';
$database = new Database($databaseConfig);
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
$paymentDriver = getenv('PAYOS_DRIVER') ?: ($_ENV['PAYOS_DRIVER'] ?? $_SERVER['PAYOS_DRIVER'] ?? '');
$paymentService = null;
if ($paymentDriver === 'payos') {
    $clientId = getenv('PAYOS_CLIENT_ID') ?: ($_ENV['PAYOS_CLIENT_ID'] ?? $_SERVER['PAYOS_CLIENT_ID'] ?? '');
    $apiKey = getenv('PAYOS_API_KEY') ?: ($_ENV['PAYOS_API_KEY'] ?? $_SERVER['PAYOS_API_KEY'] ?? '');
    $checksumKey = getenv('PAYOS_CHECKSUM_KEY') ?: ($_ENV['PAYOS_CHECKSUM_KEY'] ?? $_SERVER['PAYOS_CHECKSUM_KEY'] ?? '');
    $gateway = new PayosClient($clientId, $apiKey, $checksumKey);
    $verifier = new PayosWebhookVerifier($checksumKey);
} elseif ($paymentDriver === 'mock') {
    $isTestRuntime = (getenv('APP_ENV') ?: ($_ENV['APP_ENV'] ?? $_SERVER['APP_ENV'] ?? '')) === 'test'
        && $databaseConfig['host'] === '127.0.0.1'
        && (string) $databaseConfig['port'] === '3306'
        && $databaseConfig['name'] === 'threadline_store_test';
    if (!$isTestRuntime) {
        throw new RuntimeException('Mock payment gateway is only available in the guarded test runtime.');
    }
    $checksumKey = getenv('PAYOS_CHECKSUM_KEY') ?: ($_ENV['PAYOS_CHECKSUM_KEY'] ?? $_SERVER['PAYOS_CHECKSUM_KEY'] ?? '');
    $gateway = new MockPaymentGateway();
    $verifier = new PayosWebhookVerifier($checksumKey);
} elseif ($paymentDriver !== '') {
    throw new RuntimeException('Unsupported payment gateway driver.');
}
if ($paymentDriver !== '') {
    $returnUrl = getenv('PAYOS_RETURN_URL') ?: ($_ENV['PAYOS_RETURN_URL'] ?? $_SERVER['PAYOS_RETURN_URL'] ?? '');
    $cancelUrl = getenv('PAYOS_CANCEL_URL') ?: ($_ENV['PAYOS_CANCEL_URL'] ?? $_SERVER['PAYOS_CANCEL_URL'] ?? '');
    $expiryMinutes = (int) (getenv('PAYOS_EXPIRE_MINUTES') ?: ($_ENV['PAYOS_EXPIRE_MINUTES'] ?? $_SERVER['PAYOS_EXPIRE_MINUTES'] ?? '15'));
    $paymentService = new PaymentService(new PaymentRepository($database->connection()), $gateway, $verifier, $returnUrl, $cancelUrl, $expiryMinutes);
}
$checkoutService = new CheckoutService($checkoutRepository, $checkoutSecret, $paymentService);
$checkoutController = new CheckoutController($checkoutService);
$paymentController = $paymentService === null ? null : new PaymentController($paymentService);
$adminOrderController = new AdminOrderController(new AdminOrderService(new AdminOrderRepository($database->connection())));
$adminCatalogController = new AdminCatalogController(new AdminCatalogService(new AdminCatalogRepository($database->connection())));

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
$router->post('/api/v1/payments/payos/webhook', static function (Request $request) use ($paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $paymentController->webhook($request);
});
$router->get('/api/v1/me/orders/{order_id}/payment', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['customer'], static fn (array $user): JsonResponse => $paymentController->get($user, $params));
});
$router->post('/api/v1/me/orders/{order_id}/payment/check', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['customer'], static fn (array $user): JsonResponse => $paymentController->check($user, $params));
});
$router->post('/api/v1/me/orders/{order_id}/payment/retry', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['customer'], static fn (array $user): JsonResponse => $paymentController->retry($user, $params));
});
$router->post('/api/v1/me/orders/{order_id}/payment/cancel', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['customer'], static fn (array $user): JsonResponse => $paymentController->cancel($user, $params));
});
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
$router->get('/api/v1/admin/orders', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminOrderController->list($request),
));
$router->get('/api/v1/admin/orders/{order_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (array $user): JsonResponse => $adminOrderController->detail($user, $params),
));
$router->get('/api/v1/admin/orders/{order_id}/payments', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['staff', 'admin'], static fn (): JsonResponse => $paymentController->staffHistory($params));
});
$router->get('/api/v1/admin/payments/reconciliation', static function (Request $request) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['staff', 'admin'], static fn (): JsonResponse => $paymentController->reconciliationQueue($request));
});
$router->post('/api/v1/admin/orders/{order_id}/payments/reconciliation/resolve', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['staff', 'admin'], static fn (array $user): JsonResponse => $paymentController->resolveReconciliation($user, $request, $params));
});
$router->post('/api/v1/admin/orders/{order_id}/payments/reconciliation/check', static function (Request $request, array $params) use ($authMiddleware, $paymentController): JsonResponse {
    if ($paymentController === null) throw new \App\Core\Exception\ApiException(503, 'PAYMENT_UNAVAILABLE', 'Thanh toán PayOS hiện chưa khả dụng.');
    return $authMiddleware->handle($request, ['staff', 'admin'], static fn (): JsonResponse => $paymentController->checkReconciliation($params));
});
$router->patch('/api/v1/admin/orders/{order_id}/status', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (array $user): JsonResponse => $adminOrderController->status($user, $request, $params),
));
$router->patch('/api/v1/admin/orders/{order_id}/payment-status', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminOrderController->payment($request, $params),
));
$router->get('/api/v1/admin/categories', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->categories($request),
));
$router->get('/api/v1/admin/categories/{category_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->category($params),
));
$router->post('/api/v1/admin/categories', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->createCategory($request),
));
$router->patch('/api/v1/admin/categories/{category_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->updateCategory($request, $params),
));
$router->delete('/api/v1/admin/categories/{category_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->deactivateCategory($params),
));
$router->get('/api/v1/admin/products', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->products($request),
));
$router->post('/api/v1/admin/products', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->createProduct($request),
));
$router->get('/api/v1/admin/products/{product_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->product($params),
));
$router->patch('/api/v1/admin/products/{product_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->updateProduct($request, $params),
));
$router->delete('/api/v1/admin/products/{product_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->deactivateProduct($params),
));
$router->get('/api/v1/admin/products/{product_id}/variants', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->variants($request, $params),
));
$router->post('/api/v1/admin/products/{product_id}/variants', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->createVariant($request, $params),
));
$router->patch('/api/v1/admin/variants/{variant_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->updateVariant($request, $params),
));
$router->delete('/api/v1/admin/variants/{variant_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->deactivateVariant($params),
));
$router->get('/api/v1/admin/colors', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->colors($request),
));
$router->get('/api/v1/admin/sizes', static fn (Request $request): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->sizes($request),
));
$router->post('/api/v1/admin/products/{product_id}/images', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->uploadImage($request, $params),
));
$router->patch('/api/v1/admin/products/{product_id}/images/{image_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->updateImage($request, $params),
));
$router->delete('/api/v1/admin/products/{product_id}/images/{image_id}', static fn (Request $request, array $params): JsonResponse => $authMiddleware->handle(
    $request, ['staff', 'admin'], static fn (): JsonResponse => $adminCatalogController->deleteImage($params),
));

$request = Request::fromGlobals();
(new CorsMiddleware($app['cors_allowed_origins']))->handle($request, $router)->send();
