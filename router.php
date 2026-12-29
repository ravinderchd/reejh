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
if (preg_match('#^/site/assets/(img/((works|shop)/)?|video/)?[\w.-]+$#', $path)) {
    $f = __DIR__ . $path;
    if (!is_file($f)) { http_response_code(404); return true; }
    $ext = pathinfo($f, PATHINFO_EXTENSION);
    header('Content-Type: ' . (['css' => 'text/css', 'jpg' => 'image/jpeg', 'mp4' => 'video/mp4'][$ext] ?? 'text/javascript'));
    $size = filesize($f); $from = 0; $to = $size - 1;
    header('Accept-Ranges: bytes');
    if (preg_match('/^bytes=(\d+)-(\d*)$/', $_SERVER['HTTP_RANGE'] ?? '', $m)) {   // videos ask for parts of the file
        $from = (int) $m[1]; if ($m[2] !== '') $to = min($to, (int) $m[2]);
        http_response_code(206); header("Content-Range: bytes $from-$to/$size");
    }
    header('Content-Length: ' . ($to - $from + 1));
    $h = fopen($f, 'rb'); fseek($h, $from); echo fread($h, $to - $from + 1); fclose($h);
    return true;
}
$file = __DIR__ . '/app' . $path;
if ($path !== '/' && is_file($file)) return false;   // static file
readfile(__DIR__ . '/app/index.html');                // SPA fallback
return true;
