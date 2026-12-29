<?php

declare(strict_types=1);

require dirname(__DIR__) . '/vendor/autoload.php';
require __DIR__ . '/support/TestDatabaseGuard.php';

$suite = $argv[1] ?? '';
if (!in_array($suite, ['Integration', 'Integration,Unit'], true)) {
    fwrite(STDERR, "Test runner requires Integration or Integration,Unit.\n");
    exit(2);
}

try {
    \Tests\Support\TestDatabaseGuard::loadLocalTestEnvironment();
    \Tests\Support\TestDatabaseGuard::verifyApiServer();
    \Tests\Support\TestDatabaseGuard::connect();
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(2);
}

$command = [
    PHP_BINARY,
    dirname(__DIR__) . '/vendor/bin/phpunit',
    '--configuration',
    dirname(__DIR__) . '/phpunit.xml',
    '--testsuite',
    $suite,
];
$process = proc_open($command, [STDIN, STDOUT, STDERR], $pipes, dirname(__DIR__));
if (!is_resource($process)) {
    fwrite(STDERR, "Test runner could not start PHPUnit.\n");
    exit(2);
}

exit(proc_close($process));
