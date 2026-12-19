<?php
declare(strict_types=1);

final class AuthController
{
    public static function login(): array
    {
        $b = Http::body();
        Http::required($b, ['username', 'password']);
        $username = mb_strtolower(trim((string) $b['username']));

        // Simple brute-force guard: 10 failures per username or IP in 15 minutes
        $fails = (int) Db::val(
            "SELECT COUNT(*) FROM audit_log WHERE entity = 'auth' AND action = 'login' AND summary LIKE 'Failed%'
               AND created_at > NOW() - INTERVAL 15 MINUTE AND (ip = ? OR JSON_UNQUOTE(JSON_EXTRACT(new_values, '$.username')) = ?)",
            [Http::ip(), $username]);
        if ($fails >= 10) Http::fail(429, 'Too many attempts. Please wait 15 minutes and try again.');

        $u = Db::one('SELECT id, password_hash, is_active FROM users WHERE username = ? AND deleted_at IS NULL', [$username]);
        if (!$u || !password_verify((string) $b['password'], $u['password_hash']) || !$u['is_active']) {
            Audit::log('auth', $u['id'] ?? null, 'login', 'Failed sign-in', null, ['username' => $username]);
            Http::fail(401, 'Wrong username or password');
        }
        if (password_needs_rehash($u['password_hash'], PASSWORD_DEFAULT)) {
            Db::update('users', ['password_hash' => password_hash((string) $b['password'], PASSWORD_DEFAULT)], 'id = ?', [$u['id']]);
        }
        Db::update('users', ['last_login_at' => date('Y-m-d H:i:s')], 'id = ?', [$u['id']]);
        return self::issue((int) $u['id'], 'Signed in');
    }

    public static function refresh(): array
    {
        $token = (string) (Http::body()['refresh'] ?? '');
        if ($token === '') Http::fail(401, 'Please sign in again', ['code' => 'AUTH_REQUIRED']);
        $row = Db::one(
            'SELECT rt.id, rt.user_id FROM refresh_tokens rt JOIN users u ON u.id = rt.user_id
              WHERE rt.token_hash = ? AND rt.revoked_at IS NULL AND rt.expires_at > NOW() AND u.is_active = 1 AND u.deleted_at IS NULL',
            [hash('sha256', $token)]);
        if (!$row) Http::fail(401, 'Please sign in again', ['code' => 'AUTH_REQUIRED']);
        Db::update('refresh_tokens', ['revoked_at' => date('Y-m-d H:i:s')], 'id = ?', [$row['id']]);
        return self::issue((int) $row['user_id'], null);
    }

    public static function logout(): array
    {
        $token = (string) (Http::body()['refresh'] ?? '');
        if ($token !== '') Db::update('refresh_tokens', ['revoked_at' => date('Y-m-d H:i:s')], 'token_hash = ? AND revoked_at IS NULL', [hash('sha256', $token)]);
        return ['signed_out' => true];
    }

    public static function me(): array
    {
        return self::profile();
    }

    public static function changePassword(): array
    {
        $b = Http::body();
        Http::required($b, ['current', 'new']);
        $new = (string) $b['new'];
        if (mb_strlen($new) < 8) Http::fail(422, 'New password must be at least 8 characters', ['fields' => ['new']]);
        $hash = (string) Db::val('SELECT password_hash FROM users WHERE id = ?', [Auth::id()]);
        if (!password_verify((string) $b['current'], $hash)) Http::fail(422, 'Current password is not correct', ['fields' => ['current']]);
        if (password_verify($new, $hash)) Http::fail(422, 'Choose a password different from the current one', ['fields' => ['new']]);

        Db::update('users', ['password_hash' => password_hash($new, PASSWORD_DEFAULT), 'must_change_password' => 0], 'id = ?', [Auth::id()]);
        Audit::log('user', Auth::id(), 'update', 'Changed own password');
        Auth::$user['must_change_password'] = 0;
        return self::profile();
    }

    // ---------------------------------------------------------------------

    private static function issue(int $userId, ?string $auditSummary): array
    {
        $ttl = (int) Env::get('ACCESS_TTL', '28800');
        $access = Jwt::encode(['sub' => $userId, 'iat' => time(), 'exp' => time() + $ttl]);
        $refresh = bin2hex(random_bytes(32));
        Db::insert('refresh_tokens', [
            'user_id'    => $userId,
            'token_hash' => hash('sha256', $refresh),
            'user_agent' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
            'ip'         => Http::ip(),
            'expires_at' => date('Y-m-d H:i:s', time() + 86400 * (int) Env::get('REFRESH_TTL_DAYS', '30')),
        ]);
        $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $access;
        Auth::require();
        if ($auditSummary) Audit::log('auth', $userId, 'login', $auditSummary);
        return ['token' => $access, 'refresh' => $refresh, 'expires_in' => $ttl, 'user' => self::profile()];
    }

    private static function profile(): array
    {
        $u = Auth::$user;
        return [
            'id' => (int) $u['id'], 'name' => $u['name'], 'username' => $u['username'],
            'role' => $u['role'], 'role_name' => $u['role_name'],
            'must_change_password' => (bool) $u['must_change_password'],
            'permissions' => Auth::perms(),
        ];
    }
}
