<?php
declare(strict_types=1);

/** Thin PDO wrapper. Column names passed to insert/update must come from code, never from user input. */
final class Db
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (!self::$pdo) {
            $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
                Env::get('DB_HOST', '127.0.0.1'), Env::get('DB_PORT', '3306'), Env::get('DB_NAME', 'reejhcloset'));
            self::$pdo = new PDO($dsn, Env::get('DB_USER', 'root'), Env::get('DB_PASS', ''), [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_STRINGIFY_FETCHES  => false,
                PDO::ATTR_TIMEOUT            => 8,
            ]);
            self::$pdo->exec("SET time_zone = '+05:30'");
        }
        return self::$pdo;
    }

    public static function q(string $sql, array $params = []): PDOStatement
    {
        $st = self::pdo()->prepare($sql);
        $st->execute($params);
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

    public static function insert(string $table, array $row): int
    {
        $cols = array_keys($row);
        $sql = "INSERT INTO `$table` (`" . implode('`,`', $cols) . "`) VALUES (" . implode(',', array_fill(0, count($cols), '?')) . ")";
        self::q($sql, array_values($row));
        return (int) self::pdo()->lastInsertId();
    }

    public static function update(string $table, array $row, string $where, array $whereParams = []): int
    {
        if (!$row) return 0;
        $set = implode(',', array_map(static fn($c) => "`$c` = ?", array_keys($row)));
        return self::q("UPDATE `$table` SET $set WHERE $where", [...array_values($row), ...$whereParams])->rowCount();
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
