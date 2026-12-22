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
            'email_alerts' => ['RESEND_API_KEY' => Mailer::ready(), 'CRON_SECRET' => (string) Env::get('CRON_SECRET', '') !== ''],
            'driver' => Db::pg() ? 'pgsql' : 'mysql',
            'pdo_driver_loaded' => extension_loaded(Db::pg() ? 'pdo_pgsql' : 'pdo_mysql'),
        ];
        // non-secret shape of the connection settings, to spot typos
        $out['connection'] = [
            'port' => (string) Env::get('DB_PORT', ''),
            'host_kind' => match (true) {
                str_starts_with($host, 'postgres') => 'WRONG: DB_HOST holds a whole connection string; use only the host name',
                str_ends_with($host, '.pooler.supabase.com') => 'supabase pooler',
                str_ends_with($host, '.supabase.co') => 'WRONG: supabase direct host (IPv6 only); use the Session pooler host',
                default => 'other',
            },
            'host_ipv4' => $host !== '' && !filter_var($host, FILTER_VALIDATE_IP) ? gethostbyname($host) !== $host : null,
            'user_has_project_ref' => str_contains((string) Env::get('DB_USER', ''), '.'),
            'db_name_is_postgres' => Env::get('DB_NAME', '') === 'postgres',
        ];
        $t0 = microtime(true);
        try {
            Db::pdo();
            $out['ms_connect'] = (int) round((microtime(true) - $t0) * 1000);
            $tables = (int) Db::val('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = ' . (Db::pg() ? 'current_schema()' : 'DATABASE()'));
            $out['ms_query'] = (int) round((microtime(true) - $t0) * 1000) - $out['ms_connect'];
            $out['db'] = 'connected';
            $out['tables'] = $tables;
            $out['users'] = $tables ? (int) Db::val('SELECT COUNT(*) FROM users') : 0;
            if (!$tables) $out['problem'] = 'Connected, but the database is empty: import the schema then the seed (schema.pg.sql / seed.pg.sql for PostgreSQL)';
        } catch (Throwable $e) {
            $code = (string) ($e instanceof PDOException ? ($e->errorInfo[1] ?? $e->getCode()) : $e->getCode());
            if (Db::pg()) {   // map PostgreSQL SQLSTATEs / libpq messages onto the same hints
                $m = $e->getMessage();
                $code = match (true) {
                    str_contains($m, 'password authentication failed') || $e->getCode() === '28P01' => '1045',
                    str_contains($m, 'does not exist') && str_contains($m, 'database') => '1049',
                    $e->getCode() === '42P01' => '1146',
                    $e->getCode() === '08006' || str_contains($m, 'could not translate host') || str_contains($m, 'timeout') || str_contains($m, 'Connection refused') => '2002',
                    default => (string) $e->getCode(),
                };
            }
            $out['db'] = 'error';
            $out['ms_until_error'] = (int) round((microtime(true) - $t0) * 1000);
            $out['error_code'] = $code;
            // the driver message without any secret, e.g. "FATAL: Tenant or user not found"
            $secrets = array_filter([(string) Env::get('DB_PASS', ''), (string) Env::get('DB_USER', ''), $host]);
            $out['error_text'] = mb_substr(str_replace($secrets, '<hidden>', preg_replace('/^SQLSTATE\[[^\]]*\]\s*(\[\d+\])?\s*/', '', $e->getMessage())), 0, 200);
            $out['problem'] = match (true) {
                in_array($code, ['2002', '2003', '2006'], true) => 'Cannot reach the database server: allow remote MySQL connections from any host (%) and open the port',
                $code === '1045' => 'Database server reached, but the username or password (DB_USER / DB_PASS) is wrong, or this user may not connect from outside',
                $code === '1044' || $code === '1049' => 'Database server reached, but DB_NAME is wrong or this user has no access to it',
                $code === '1146' => 'Connected, but tables are missing: import the schema then the seed (schema.pg.sql / seed.pg.sql for PostgreSQL)',
                default => 'Database error ' . $code,
            };
        }
        try { $out['storage'] = FileStore::status(); } catch (Throwable $e) { $out['storage'] = ['error' => 'storage check failed']; }
        return $out;
    }
}
