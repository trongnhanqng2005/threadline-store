[CmdletBinding()]
param(
    [switch] $ResetDb
)

$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendRoot = Join-Path $projectRoot 'backend'
$artifacts = Join-Path $projectRoot '.artifacts/verify'
$expectedHost = '127.0.0.1'
$expectedPort = '3306'
$expectedDatabase = 'threadline_store_test'
$primaryUrl = 'http://127.0.0.1:18082'
$secondaryUrl = 'http://127.0.0.1:18083'
$expectedReadiness = '{"status":"ready","database":"threadline_store_test"}'
$startedServers = [System.Collections.Generic.List[System.Diagnostics.Process]]::new()
$locationPushed = $false
$mutex = [System.Threading.Mutex]::new($false, 'Global\ThreadlineStoreVerifyTestDatabase')
$mutexOwned = $false
$environmentKeys = @('DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD', 'APP_ENV', 'PAYOS_DRIVER', 'PAYOS_CHECKSUM_KEY', 'HEALTH_TEST_BASE_URL', 'BACKEND_PROXY_TARGET', 'COMPOSER_HOME', 'COMPOSER_CACHE_DIR', 'npm_config_cache', 'PLAYWRIGHT_BROWSERS_PATH', 'TEMP', 'TMP', 'MYSQL_PWD')
$savedEnvironment = @{}

foreach ($key in $environmentKeys) {
    $savedEnvironment[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
}

function Assert-ExactEnvironment {
    foreach ($item in @(
        @{ Name = 'DB_HOST'; Value = $expectedHost },
        @{ Name = 'DB_PORT'; Value = $expectedPort },
        @{ Name = 'DB_DATABASE'; Value = $expectedDatabase },
        @{ Name = 'HEALTH_TEST_BASE_URL'; Value = $primaryUrl },
        @{ Name = 'BACKEND_PROXY_TARGET'; Value = $primaryUrl }
    )) {
        $current = [Environment]::GetEnvironmentVariable($item.Name, 'Process')
        if ($null -ne $current -and $current -cne $item.Value) {
            throw "Guard rejected conflicting $($item.Name) in the current process."
        }
    }
}

function Restore-ProcessEnvironment([string] $Name, [AllowNull()][string] $Value) {
    if ([string]::IsNullOrEmpty($Value)) {
        Remove-Item "Env:$Name" -ErrorAction SilentlyContinue
    } else {
        [Environment]::SetEnvironmentVariable($Name, $Value, 'Process')
    }
}

function Test-Readiness([string] $Url) {
    try {
        $response = Invoke-WebRequest -Uri "$Url/__test/ready" -UseBasicParsing -TimeoutSec 3
        return $response.StatusCode -eq 200 -and $response.Content -ceq $expectedReadiness
    } catch {
        return $false
    }
}

function Invoke-Checked([string] $File, [string[]] $Arguments, [string] $Label) {
    Write-Host "==> $Label"
    & $File @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit code $LASTEXITCODE." }
}

function Get-GuardedDatabaseName {
    $code = @'
require 'backend/vendor/autoload.php';
require 'backend/tests/support/TestDatabaseGuard.php';
Tests\Support\TestDatabaseGuard::loadLocalTestEnvironment();
$pdo = Tests\Support\TestDatabaseGuard::connect();
echo $pdo->query('SELECT DATABASE()')->fetchColumn();
'@
    $output = & php -r $code 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'TestDatabaseGuard could not verify the effective test connection.' }
    return ($output -join "`n")
}

function Assert-TestSchema {
    $code = @'
require 'backend/vendor/autoload.php';
require 'backend/tests/support/TestDatabaseGuard.php';
Tests\Support\TestDatabaseGuard::loadLocalTestEnvironment();
$pdo = Tests\Support\TestDatabaseGuard::connect();
$tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
$products = (int) $pdo->query('SELECT COUNT(*) FROM products WHERE slug = \'ao-thun-relax\'')->fetchColumn();
$productCount = (int) $pdo->query('SELECT COUNT(*) FROM products')->fetchColumn();
$seedVariant = (int) $pdo->query('SELECT COUNT(*) FROM product_variants WHERE sku = \'TEE-INK-S\'')->fetchColumn();
$images = (int) $pdo->query('SELECT COUNT(*) FROM product_images')->fetchColumn();
$demoUsers = (int) $pdo->query('SELECT COUNT(*) FROM users WHERE email IN (\'admin@threadline.local\', \'customer@threadline.local\')')->fetchColumn();
echo json_encode(['database' => $pdo->query('SELECT DATABASE()')->fetchColumn(), 'tables' => $tables, 'products' => $productCount, 'demo_product' => $products, 'seed_variant' => $seedVariant, 'images' => $images, 'demo_users' => $demoUsers]);
'@
    $output = & php -r $code 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Could not inspect schema and demo fixtures through the guarded PDO connection.' }
    try { $schema = (($output -join "`n") | ConvertFrom-Json) } catch { throw 'TestDatabaseGuard returned invalid schema inspection data.' }
    if ($schema.database -cne $expectedDatabase) { throw 'Schema preflight connected to an unexpected database.' }
    $requiredTables = @('roles', 'users', 'password_resets', 'user_addresses', 'categories', 'products', 'colors', 'sizes', 'product_variants', 'product_images', 'carts', 'cart_items', 'coupons', 'orders', 'order_items', 'order_status_histories', 'return_requests', 'return_request_items', 'return_request_images', 'reviews', 'store_settings', 'cart_sync_receipts', 'payments', 'payment_webhook_events', 'payment_reconciliation_queue')
    $missing = @($requiredTables | Where-Object { $_ -notin $schema.tables })
    if ($missing.Count -gt 0) { throw "Test schema is incomplete (missing: $($missing -join ', '))." }
    if ($schema.demo_product -lt 1 -or $schema.products -lt 10 -or $schema.seed_variant -lt 1 -or $schema.images -lt 1 -or $schema.demo_users -lt 2) {
        throw 'Test schema exists, but required catalog/account demo fixtures are missing; use -ResetDb after confirming the test target.'
    }
}

try {
    if (-not $mutex.WaitOne(0)) { throw 'Another verify.ps1 run owns the test database lock.' }
    $mutexOwned = $true
    Push-Location $projectRoot
    $locationPushed = $true
    Assert-ExactEnvironment

    $env:COMPOSER_HOME = Join-Path $artifacts 'composer-home'
    $env:COMPOSER_CACHE_DIR = Join-Path $artifacts 'composer-cache'
    $env:npm_config_cache = Join-Path $artifacts 'npm-cache'
    $env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Split-Path $artifacts -Parent) 'playwright-browsers'
    $env:TEMP = $artifacts
    $env:TMP = $artifacts

    # Refuse to overlap an independently started test runner or API server.
    $otherTestProcesses = Get-CimInstance Win32_Process | Where-Object {
        $_.ProcessId -ne $PID -and $_.CommandLine -match '(phpunit|tests[/\\]run-tests\.php|playwright test|test-router\.php|php -S 127\.0\.0\.1:1808[23])'
    }
    if ($otherTestProcesses) { throw 'A PHPUnit, Playwright, or guarded API process is already running; stop it before verification.' }

    foreach ($url in @($primaryUrl, $secondaryUrl)) {
        $port = ([uri]$url).Port
        $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
        if ($listener) { throw "Port $port is already occupied; stop that process before verification." }
    }

    $env:DB_HOST = $expectedHost
    $env:DB_PORT = $expectedPort
    $env:DB_DATABASE = $expectedDatabase
    $env:APP_ENV = 'test'
    $env:PAYOS_DRIVER = 'mock'
    $env:PAYOS_CHECKSUM_KEY = 'threadline-test-payos-checksum'
    $env:HEALTH_TEST_BASE_URL = $primaryUrl
    $env:BACKEND_PROXY_TARGET = $primaryUrl

    Write-Host '==> Verify effective TestDatabaseGuard PDO target'
    $databaseName = Get-GuardedDatabaseName
    if ($databaseName -cne $expectedDatabase) { throw 'TestDatabaseGuard connected to an unexpected database.' }

    New-Item -ItemType Directory -Path $artifacts -Force | Out-Null
    $phpFiles = Get-ChildItem $backendRoot -Recurse -File -Filter '*.php' | Where-Object {
        $_.FullName -notmatch '[\\/]vendor[\\/]'
    }
    foreach ($file in $phpFiles) { Invoke-Checked 'php' @('-l', $file.FullName) "PHP lint $($file.FullName.Substring($projectRoot.Length + 1))" }

    if ($ResetDb) {
        $mysql = Get-Command mysql.exe -ErrorAction SilentlyContinue
        if (-not $mysql) { $mysql = Get-Command mysql -ErrorAction SilentlyContinue }
        if (-not $mysql) { throw 'MySQL client (mysql.exe) is required for -ResetDb.' }
        $resetUsername = [Environment]::GetEnvironmentVariable('THREADLINE_RESET_DB_USERNAME', 'Process')
        $resetPassword = [Environment]::GetEnvironmentVariable('THREADLINE_RESET_DB_PASSWORD', 'Process')
        if ([string]::IsNullOrWhiteSpace($resetUsername)) {
            throw 'For -ResetDb, set THREADLINE_RESET_DB_USERNAME for a test-database DDL account.'
        }
        foreach ($migration in @('001_init_schema.sql', '002_seed_demo_data.sql', '003_cart_sync_receipts.sql', '004_payos_payments.sql')) {
            if (-not (Test-Path (Join-Path $projectRoot "database/migrations/$migration") -PathType Leaf)) {
                throw "Required migration file is missing: $migration."
            }
        }

        $mysqlArgs = @('--no-defaults', '--no-login-paths', '--default-character-set=utf8mb4', '--protocol=TCP', "--host=$expectedHost", "--port=$expectedPort", "--user=$resetUsername", "--database=$expectedDatabase", '--batch', '--skip-column-names')
        $previousMysqlPassword = [Environment]::GetEnvironmentVariable('MYSQL_PWD', 'Process')
        try {
            if ([string]::IsNullOrEmpty($resetPassword)) {
                Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
            } else {
                [Environment]::SetEnvironmentVariable('MYSQL_PWD', $resetPassword, 'Process')
            }
            $connectedDatabase = & $mysql.Source @mysqlArgs '-e' 'SELECT DATABASE()'
            if ($LASTEXITCODE -ne 0 -or ($connectedDatabase -join "`n") -cne $expectedDatabase) {
                throw 'Reset account did not verify the exact test database; no reset SQL was run.'
            }

            Write-Host '==> Reset test database schema and fixtures'
            & $mysql.Source @mysqlArgs '-e' 'SET FOREIGN_KEY_CHECKS=0; DROP TABLE IF EXISTS payment_reconciliation_queue, payment_webhook_events, payments, return_request_images, return_request_items, return_requests, reviews, order_status_histories, order_items, orders, cart_sync_receipts, cart_items, carts, product_images, product_variants, sizes, colors, products, categories, coupons, store_settings, user_addresses, password_resets, users, roles; SET FOREIGN_KEY_CHECKS=1;'
            if ($LASTEXITCODE -ne 0) { throw 'Could not reset tables in the verified test database.' }
            foreach ($migration in @('001_init_schema.sql', '002_seed_demo_data.sql', '003_cart_sync_receipts.sql', '004_payos_payments.sql')) {
                Write-Host "==> Apply $migration"
                & $mysql.Source @mysqlArgs '-e' "source database/migrations/$migration"
                if ($LASTEXITCODE -ne 0) { throw "Migration $migration failed." }
            }
        } finally {
            Restore-ProcessEnvironment 'MYSQL_PWD' $previousMysqlPassword
        }
    }

    Write-Host '==> Verify test schema and demo fixtures'
    Assert-TestSchema

    foreach ($url in @($primaryUrl, $secondaryUrl)) {
        $port = ([uri]$url).Port
        $listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
        if ($listener) { throw "Port $port became occupied during setup; refusing to use an unowned API process." }
        $log = Join-Path $artifacts "api-$port.log"
        $public = 'backend/public'
        $router = 'backend/tests/support/test-router.php'
        $errorLog = Join-Path $artifacts "api-$port-error.log"
        $process = Start-Process -FilePath 'php' -ArgumentList @('-S', "127.0.0.1:$port", '-t', $public, $router) -WorkingDirectory $projectRoot -PassThru -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $errorLog
        $startedServers.Add($process)
    }

    foreach ($url in @($primaryUrl, $secondaryUrl)) {
        $ready = $false
        for ($attempt = 0; $attempt -lt 30; $attempt++) {
            if (Test-Readiness $url) { $ready = $true; break }
            Start-Sleep -Seconds 1
        }
        if (-not $ready) { throw "Guarded API readiness did not return the exact test database proof at $url." }
    }

    Invoke-Checked 'composer' @('--working-dir=backend', 'test:unit') 'PHPUnit Unit'
    Invoke-Checked 'composer' @('--working-dir=backend', 'test:integration') 'PHPUnit Integration'
    Invoke-Checked 'npm' @('--prefix', 'frontend', 'run', 'build') 'Frontend build'
    Invoke-Checked 'npm' @('--prefix', 'frontend', 'run', 'test:e2e', '--', '--workers=2') 'Playwright Chromium E2E'
    Write-Host 'Local verification passed.'
    exit 0
} catch {
    [Console]::Error.WriteLine("Verification stopped: $($_.Exception.Message)")
    exit 1
} finally {
    foreach ($process in $startedServers) {
        try { if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue } } catch {}
    }
    foreach ($key in $environmentKeys) {
        Restore-ProcessEnvironment $key $savedEnvironment[$key]
    }
    if ($mutexOwned) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
    if ($locationPushed) { Pop-Location }
}
