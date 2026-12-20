<?php
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');

if ($origin = Env::get('CORS_ORIGIN')) {
    header("Access-Control-Allow-Origin: $origin");
    header('Access-Control-Allow-Headers: Authorization, Content-Type');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Vary: Origin');
}
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }

$path   = (string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$path   = '/' . trim((string) preg_replace('#^.*?/api(?=/|$)#', '', $path, 1), '/');
// On Vercel every /api/* request is rewritten to /api/index.php?__path=...
if (isset($_GET['__path']) && ($path === '/index.php' || $path === '/')) $path = '/' . trim((string) $_GET['__path'], '/');
unset($_GET['__path']);
$method = $_SERVER['REQUEST_METHOD'];
$routes = require __DIR__ . '/routes.php';

// Routes still reachable while a password change is pending
$allowedPendingPassword = ['/me', '/auth/change-password', '/auth/logout', '/meta'];

try {
    $matchedPath = false;
    foreach ($routes as $r) {
        [$m, $pattern, $handler] = $r;
        $public = $r[3] ?? false;
        $regex = '#^' . preg_replace(['#\{id\}|\{sid\}|\{mid\}#', '#\{action\}#'], ['(\d+)', '([a-z_]+)'], $pattern) . '$#';
        if (!preg_match($regex, $path, $args)) continue;
        $matchedPath = true;
        if ($m !== $method) continue;

        array_shift($args);
        $args = array_map(static fn($a) => ctype_digit($a) ? (int) $a : $a, $args);

        if (!$public) {
            $user = Auth::require();
            if ($user['must_change_password'] && !in_array($pattern, $allowedPendingPassword, true)) {
                Http::fail(403, 'Please change your password first', ['code' => 'PASSWORD_CHANGE_REQUIRED']);
            }
        }
        $result = call_user_func_array($handler, $args);
        Http::json(['ok' => true, 'data' => $result]);
    }
    Http::fail($matchedPath ? 405 : 404, $matchedPath ? 'Method not allowed' : 'Not found');
} catch (HttpError $e) {
    Http::json(['ok' => false, 'error' => $e->getMessage()] + $e->extra, $e->status);
} catch (PDOException $e) {
    $dup = $e->getCode() === '23000' && str_contains($e->getMessage(), 'Duplicate');
    if ($dup) Http::json(['ok' => false, 'error' => 'This record already exists', 'code' => 'DUPLICATE'], 409);
    if ($e->getCode() === '45000') Http::json(['ok' => false, 'error' => $e->errorInfo[2] ?? 'Not allowed'], 409);
    if ($e->getCode() === '23000') Http::json(['ok' => false, 'error' => 'This record is linked to other records and cannot be changed this way', 'code' => 'CONSTRAINT'], 409);
    logError($e);
    Http::json(['ok' => false, 'error' => Env::debug() ? $e->getMessage() : 'Database error'], 500);
} catch (Throwable $e) {
    logError($e);
    Http::json(['ok' => false, 'error' => Env::debug() ? $e->getMessage() : 'Something went wrong'], 500);
}

function logError(Throwable $e): void
{
    $line = sprintf("[%s] %s %s: %s in %s:%d\n", date('c'), $_SERVER['REQUEST_METHOD'] ?? '', $_SERVER['REQUEST_URI'] ?? '',
        $e->getMessage(), $e->getFile(), $e->getLine());
    // Read-only hosts (Vercel) can't write the log file: send it to the platform log instead
    if (!@file_put_contents(APP_ROOT . '/storage/logs/api.log', $line, FILE_APPEND)) error_log(trim($line));
}
