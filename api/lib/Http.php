<?php
declare(strict_types=1);

final class HttpError extends Exception
{
    public function __construct(public int $status, string $message, public array $extra = [])
    {
        parent::__construct($message);
    }
}

final class Http
{
    private static ?array $body = null;

    public static function body(): array
    {
        if (self::$body === null) {
            $raw = file_get_contents('php://input');
            $json = $raw ? json_decode($raw, true) : null;
            self::$body = is_array($json) ? $json : $_POST;
        }
        return self::$body;
    }

    public static function query(string $key, ?string $default = null): ?string
    {
        $v = $_GET[$key] ?? $default;
        return is_string($v) ? trim($v) : $default;
    }

    public static function json(mixed $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
        exit;
    }

    public static function fail(int $status, string $message, array $extra = []): never
    {
        throw new HttpError($status, $message, $extra);
    }

    /** Keep only allowed keys. */
    public static function pick(array $src, array $allowed): array
    {
        return array_intersect_key($src, array_flip($allowed));
    }

    public static function required(array $src, array $keys): void
    {
        $missing = [];
        foreach ($keys as $k) {
            if (!isset($src[$k]) || (is_string($src[$k]) && trim($src[$k]) === '')) $missing[] = $k;
        }
        if ($missing) self::fail(422, 'Please fill in: ' . implode(', ', $missing), ['fields' => $missing]);
    }

    /** Convert '' to null and trim strings. */
    public static function clean(array $row): array
    {
        foreach ($row as $k => $v) {
            if (is_string($v)) { $v = trim($v); $row[$k] = $v === '' ? null : $v; }
        }
        return $row;
    }

    public static function date(?string $v, string $field = 'date'): ?string
    {
        if ($v === null || $v === '') return null;
        $d = DateTime::createFromFormat('Y-m-d', $v);
        if (!$d || $d->format('Y-m-d') !== $v) self::fail(422, "Invalid $field (use YYYY-MM-DD)", ['fields' => [$field]]);
        return $v;
    }

    public static function ip(): string { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45); }

    public static function page(int $defaultPer = 25, int $maxPer = 200): array
    {
        $page = max(1, (int) self::query('page', '1'));
        $per  = min($maxPer, max(1, (int) self::query('per', (string) $defaultPer)));
        return [$page, $per, ($page - 1) * $per];
    }
}
