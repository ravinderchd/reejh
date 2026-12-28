<?php
// Development server router:  php -S localhost:8080 -t app router.php
// /api/* goes to the API; everything else is served from app/ (the PWA).
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/api(/|$)#', $path)) {
    require __DIR__ . '/api/index.php';
    return true;
}
// the public website: /website or /site/ (and its assets)
if (preg_match('#^/(website|site)/?$#', $path)) { require __DIR__ . '/site/index.php'; return true; }
if (preg_match('#^/site/assets/(img/((works|shop)/)?)?[\w.-]+$#', $path)) {
    $f = __DIR__ . $path;
    if (!is_file($f)) { http_response_code(404); return true; }
    header('Content-Type: ' . (str_ends_with($f, '.css') ? 'text/css' : (str_ends_with($f, '.jpg') ? 'image/jpeg' : 'text/javascript')));
    readfile($f);
    return true;
}
$file = __DIR__ . '/app' . $path;
if ($path !== '/' && is_file($file)) return false;   // static file
readfile(__DIR__ . '/app/index.html');                // SPA fallback
return true;
