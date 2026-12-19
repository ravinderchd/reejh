<?php
// Development server router:  php -S localhost:8080 -t app router.php
// /api/* goes to the API; everything else is served from app/ (the PWA).
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/api(/|$)#', $path)) {
    require __DIR__ . '/api/index.php';
    return true;
}
$file = __DIR__ . '/app' . $path;
if ($path !== '/' && is_file($file)) return false;   // static file
readfile(__DIR__ . '/app/index.html');                // SPA fallback
return true;
