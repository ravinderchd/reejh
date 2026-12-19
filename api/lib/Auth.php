<?php
declare(strict_types=1);

/** Current user + permission checks (role permissions, then per-user overrides). */
final class Auth
{
    public static ?array $user = null;
    private static array $perms = [];

    public static function bearer(): ?string
    {
        $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
        if (!$h && function_exists('getallheaders')) {
            foreach (getallheaders() as $k => $v) if (strtolower($k) === 'authorization') $h = $v;
        }
        return preg_match('/Bearer\s+(\S+)/', $h, $m) ? $m[1] : null;
    }

    public static function require(): array
    {
        $token = self::bearer();
        $data  = $token ? Jwt::decode($token) : null;
        if (!$data) Http::fail(401, 'Please sign in again', ['code' => 'AUTH_REQUIRED']);

        $u = Db::one(
            'SELECT u.id, u.name, u.username, u.phone, u.email, u.role_id, r.code AS role, r.name AS role_name,
                    u.is_active, u.must_change_password
               FROM users u JOIN roles r ON r.id = u.role_id
              WHERE u.id = ? AND u.deleted_at IS NULL', [(int) $data['sub']]);
        if (!$u || !$u['is_active']) Http::fail(401, 'This account is disabled', ['code' => 'AUTH_REQUIRED']);

        self::$user  = $u;
        self::$perms = self::loadPerms((int) $u['id'], (int) $u['role_id']);
        return $u;
    }

    public static function loadPerms(int $userId, int $roleId): array
    {
        $p = array_fill_keys(Db::col(
            'SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?', [$roleId]), true);
        foreach (Db::all('SELECT p.code, up.allow FROM user_permissions up JOIN permissions p ON p.id = up.permission_id WHERE up.user_id = ?', [$userId]) as $o) {
            if ($o['allow']) $p[$o['code']] = true; else unset($p[$o['code']]);
        }
        return array_keys($p);
    }

    public static function can(string $perm): bool { return in_array($perm, self::$perms, true); }

    public static function need(string ...$perms): void
    {
        foreach ($perms as $p) {
            if (!self::can($p)) Http::fail(403, 'You do not have permission for this action', ['permission' => $p]);
        }
    }

    public static function perms(): array { return self::$perms; }
    public static function id(): ?int { return self::$user ? (int) self::$user['id'] : null; }
    public static function isOwner(): bool { return (self::$user['role'] ?? '') === 'owner'; }
}
