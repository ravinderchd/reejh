<?php
declare(strict_types=1);

/**
 * Thin PDO wrapper for MySQL (default) or PostgreSQL (DB_DRIVER=pgsql, e.g. Supabase).
 * Queries are written in MySQL style; for PostgreSQL a few safe, mechanical rewrites are applied
 * (backtick quotes, LIKE → ILIKE, CURDATE(), NOW()). Anything else goes through the helpers below.
 * Column names passed to insert/update/upsert must come from code, never from user input.
 */
final class Db
{
    private static ?PDO $pdo = null;
    private static ?bool $pg = null;

    public static function pg(): bool
    {
        return self::$pg ??= strtolower((string) Env::get('DB_DRIVER', 'mysql')) === 'pgsql';
    }

    public static function pdo(): PDO
    {
        if (!self::$pdo) {
            $opts = [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_STRINGIFY_FETCHES  => false,
                PDO::ATTR_TIMEOUT            => 8,
            ];
            if (self::pg()) {
                // Emulated prepares: works through connection poolers (Supabase Supavisor / PgBouncer)
                $opts[PDO::ATTR_EMULATE_PREPARES] = true;
                $opts[PDO::ATTR_TIMEOUT] = 5;
                $host = (string) Env::get('DB_HOST', '127.0.0.1');
                // Serverless hosts (Vercel) have no IPv6 route: connect to the IPv4 address, keep the name for TLS
                $ip = filter_var($host, FILTER_VALIDATE_IP) ? '' : gethostbyname($host);
                $dsn = sprintf('pgsql:host=%s;%sport=%s;dbname=%s;sslmode=%s;connect_timeout=5',
                    $host, $ip && $ip !== $host ? "hostaddr=$ip;" : '', Env::get('DB_PORT', '5432'), Env::get('DB_NAME', 'postgres'), Env::get('DB_SSLMODE', 'require'));
                self::$pdo = new PDO($dsn, Env::get('DB_USER', 'postgres'), Env::get('DB_PASS', ''), $opts);
                self::$pdo->exec("SET TIME ZONE 'Asia/Kolkata'; SET statement_timeout = 10000");
            } else {
                $opts[PDO::ATTR_EMULATE_PREPARES] = false;
                $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                    Env::get('DB_HOST', '127.0.0.1'), Env::get('DB_PORT', '3306'), Env::get('DB_NAME', 'reejhcloset'));
                self::$pdo = new PDO($dsn, Env::get('DB_USER', 'root'), Env::get('DB_PASS', ''), $opts);
                self::$pdo->exec("SET time_zone = '+05:30'");
            }
        }
        return self::$pdo;
    }

    /** MySQL-style SQL → PostgreSQL. Only rewrites that are always safe in this codebase. */
    private static function sql(string $sql): string
    {
        if (!self::pg()) return $sql;
        static $cache = [];
        return $cache[$sql] ??= preg_replace(
            ['/`/', '/\bLIKE\b/', '/\bCURDATE\(\)/', '/\bNOW\(\)/'],
            ['"', 'ILIKE', 'CURRENT_DATE', 'LOCALTIMESTAMP(0)'],
            $sql);
    }

    public static function q(string $sql, array $params = []): PDOStatement
    {
        $st = self::pdo()->prepare(self::sql($sql));
        $i = 0;
        foreach ($params as $v) {
            $i++;
            if (is_bool($v)) $v = (int) $v;
            $st->bindValue($i, $v, match (true) { $v === null => PDO::PARAM_NULL, is_int($v) => PDO::PARAM_INT, default => PDO::PARAM_STR });
        }
        $st->execute();
        return $st;
    }

    public static function all(string $sql, array $params = []): array { return self::q($sql, $params)->fetchAll(); }

    public static function one(string $sql, array $params = []): ?array
    {
        $row = self::q($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    public static function val(string $sql, array $params = []): mixed
    {
        $v = self::q($sql, $params)->fetchColumn();
        return $v === false ? null : $v;
    }

    public static function col(string $sql, array $params = []): array { return self::q($sql, $params)->fetchAll(PDO::FETCH_COLUMN); }

    /** Insert a row; returns its id (0 for tables without an id column). */
    public static function insert(string $table, array $row): int
    {
        $cols = array_keys($row);
        $sql = "INSERT INTO `$table` (`" . implode('`,`', $cols) . "`) VALUES (" . implode(',', array_fill(0, count($cols), '?')) . ")";
        if (self::pg()) {
            $ret = self::q($sql . ' RETURNING *', array_values($row))->fetch();
            return (int) ($ret['id'] ?? 0);
        }
        self::q($sql, array_values($row));
        return (int) self::pdo()->lastInsertId();
    }

    public static function update(string $table, array $row, string $where, array $whereParams = []): int
    {
        if (!$row) return 0;
        $set = implode(',', array_map(static fn($c) => "`$c` = ?", array_keys($row)));
        return self::q("UPDATE `$table` SET $set WHERE $where", [...array_values($row), ...$whereParams])->rowCount();
    }

    /** Insert, or update $updateCols when a row with the same $keyCols already exists. */
    public static function upsert(string $table, array $row, array $keyCols, array $updateCols): void
    {
        $cols = array_keys($row);
        $sql = "INSERT INTO `$table` (`" . implode('`,`', $cols) . "`) VALUES (" . implode(',', array_fill(0, count($cols), '?')) . ") ";
        $sql .= self::pg()
            ? 'ON CONFLICT (`' . implode('`,`', $keyCols) . '`) DO UPDATE SET ' . implode(',', array_map(static fn($c) => "`$c` = EXCLUDED.`$c`", $updateCols))
            : 'ON DUPLICATE KEY UPDATE ' . implode(',', array_map(static fn($c) => "`$c` = VALUES(`$c`)", $updateCols));
        self::q($sql, array_values($row));
    }

    // ---- portable SQL fragments ----
    /** $date + $days (an SQL expression or '?'), as a DATE */
    public static function addDays(string $date, string $days): string
    {
        return self::pg() ? "($date + CAST($days AS INTEGER))" : "($date + INTERVAL $days DAY)";
    }

    /** whole days from $from to $to (both DATE expressions) */
    public static function daysBetween(string $to, string $from): string
    {
        return self::pg() ? "($to - $from)" : "DATEDIFF($to, $from)";
    }

    /** a timestamp $minutes ago */
    public static function minutesAgo(int $minutes): string
    {
        return self::pg() ? "(LOCALTIMESTAMP(0) - INTERVAL '$minutes minutes')" : "(NOW() - INTERVAL $minutes MINUTE)";
    }

    /** text value of a top-level key in a JSON column */
    public static function jsonText(string $col, string $key): string
    {
        return self::pg() ? "($col ->> '$key')" : "JSON_UNQUOTE(JSON_EXTRACT($col, '\$.$key'))";
    }

    /** Run $fn inside a transaction (nested calls join the outer one). */
    public static function tx(callable $fn): mixed
    {
        $pdo = self::pdo();
        if ($pdo->inTransaction()) return $fn();
        $pdo->beginTransaction();
        try {
            $result = $fn();
            $pdo->commit();
            return $result;
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    public static function setting(string $key, ?string $default = null): ?string
    {
        static $cache = null;
        if ($cache === null) $cache = array_column(self::all('SELECT `key`, `value` FROM settings'), 'value', 'key');
        return $cache[$key] ?? $default;
    }
}
