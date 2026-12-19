<?php
declare(strict_types=1);

define('API_ROOT', __DIR__);
define('APP_ROOT', dirname(__DIR__));

require __DIR__ . '/lib/Env.php';
Env::load(APP_ROOT . '/.env');

date_default_timezone_set(Env::get('APP_TZ', 'Asia/Kolkata'));
mb_internal_encoding('UTF-8');

spl_autoload_register(static function (string $class): void {
    foreach (['lib', 'controllers'] as $dir) {
        $file = __DIR__ . "/$dir/$class.php";
        if (is_file($file)) { require $file; return; }
    }
});
