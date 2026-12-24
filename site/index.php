<?php
declare(strict_types=1);

/**
 * The public website. Served at /crm/site/ and, through a one-line public_html/website/index.php
 * (see README), at reejhcloset.com/website. All content comes from the CRM: Website menu.
 */
require __DIR__ . '/../api/bootstrap.php';
require __DIR__ . '/view.php';

header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

try {
    $api = WebsiteController::apiBase();                      // e.g. /crm/api
    $data = Site::publicData($api);
} catch (Throwable $e) {
    error_log('website: ' . $e->getMessage());
    http_response_code(503);
    header('Retry-After: 120');
    echo '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reejh Closet</title>'
       . '<body style="font-family:Georgia,serif;background:#fbf5f1;color:#7a1532;display:grid;place-items:center;min-height:90vh;text-align:center">'
       . '<div><h1 style="font-weight:500">Reejh Closet</h1><p>Our website is being updated. Please check back in a few minutes.</p></div></body></html>';
    exit;
}
$crm = substr($api, 0, -strlen('/api')) . '/';               // e.g. /crm/
$v = static fn(string $f) => $crm . 'site/assets/' . $f . '?v=' . substr(md5((string) @filemtime(__DIR__ . "/assets/$f")), 0, 8);

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: public, max-age=120');
echo site_render($data, ['css' => $v('site.css'), 'js' => $v('site.js'), 'api' => $api, 'crm' => $crm]);
