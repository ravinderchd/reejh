<?php
declare(strict_types=1);

/** Public status check: says what is wrong with the database connection without revealing any secret. */
final class HealthController
{
    public static function check(): array
    {
        $host = (string) Env::get('DB_HOST', '');
        $out = [
            'php' => PHP_VERSION,
            'settings' => [
                'DB_HOST' => $host !== '' && $host !== '127.0.0.1',
                'DB_NAME' => (string) Env::get('DB_NAME', '') !== '',
                'DB_USER' => (string) Env::get('DB_USER', '') !== '',
                'DB_PASS' => (string) Env::get('DB_PASS', '') !== '',
                'JWT_SECRET' => strlen((string) Env::get('JWT_SECRET', '')) >= 32,
            ],
            'pdo_mysql' => extension_loaded('pdo_mysql'),
        ];
        try {
            $tables = (int) Db::val('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()');
            $out['db'] = 'connected';
            $out['tables'] = $tables;
            $out['users'] = $tables ? (int) Db::val('SELECT COUNT(*) FROM users') : 0;
            if (!$tables) $out['problem'] = 'Connected, but the database is empty: import database/schema.sql then database/seed.sql';
        } catch (Throwable $e) {
            $code = (string) ($e instanceof PDOException ? ($e->errorInfo[1] ?? $e->getCode()) : $e->getCode());
            $out['db'] = 'error';
            $out['error_code'] = $code;
            $out['problem'] = match (true) {
                in_array($code, ['2002', '2003', '2006'], true) => 'Cannot reach the database server: allow remote MySQL connections from any host (%) and open the port',
                $code === '1045' => 'Database server reached, but the username or password (DB_USER / DB_PASS) is wrong, or this user may not connect from outside',
                $code === '1044' || $code === '1049' => 'Database server reached, but DB_NAME is wrong or this user has no access to it',
                $code === '1146' => 'Connected, but tables are missing: import database/schema.sql then database/seed.sql',
                default => 'Database error ' . $code,
            };
        }
        return $out;
    }
}
