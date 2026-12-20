<?php
declare(strict_types=1);

/** Minimal .env reader: KEY=value lines, # comments, optional quotes. */
final class Env
{
    private static array $vars = [];

    public static function load(string $file): void
    {
        if (!is_file($file)) return;
        foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) continue;
            [$k, $v] = explode('=', $line, 2);
            $v = trim($v);
            if (strlen($v) > 1 && ($v[0] === '"' || $v[0] === "'") && $v[-1] === $v[0]) $v = substr($v, 1, -1);
            self::$vars[trim($k)] = $v;
        }
    }

    public static function get(string $key, ?string $default = null): ?string
    {
        // real environment variables (hosting panel) win over the .env file
        $env = getenv($key);
        if ($env !== false) return $env;
        return self::$vars[$key] ?? $default;
    }

    public static function debug(): bool { return self::get('APP_DEBUG') === '1'; }
}
