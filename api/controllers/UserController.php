<?php
declare(strict_types=1);

final class UserController
{
    public static function list(): array
    {
        Auth::need('users.manage');
        return Db::all('SELECT u.id, u.name, u.username, u.phone, u.email, u.role_id, r.name AS role_name, r.code AS role,
                               u.is_active, u.must_change_password, u.last_login_at, u.created_at
                          FROM users u JOIN roles r ON r.id = u.role_id WHERE u.deleted_at IS NULL ORDER BY r.id, u.name');
    }

    public static function create(): array
    {
        Auth::need('users.manage');
        $b = Http::clean(Http::pick(Http::body(), ['name', 'username', 'phone', 'email', 'role_id', 'password']));
        Http::required($b, ['name', 'username', 'role_id', 'password']);
        $b['username'] = mb_strtolower($b['username']);
        if (!preg_match('/^[a-z0-9._-]{3,50}$/', $b['username'])) Http::fail(422, 'Username: 3–50 letters, numbers, dot, dash or underscore', ['fields' => ['username']]);
        if (mb_strlen($b['password']) < 8) Http::fail(422, 'Password must be at least 8 characters', ['fields' => ['password']]);
        if (!Db::val('SELECT id FROM roles WHERE id = ?', [(int) $b['role_id']])) Http::fail(422, 'Unknown role');
        if (Db::val('SELECT id FROM users WHERE username = ?', [$b['username']])) Http::fail(409, 'This username is taken', ['fields' => ['username']]);
        $id = Db::insert('users', [
            'name' => $b['name'], 'username' => $b['username'], 'phone' => $b['phone'] ?? null, 'email' => $b['email'] ?? null,
            'role_id' => (int) $b['role_id'], 'password_hash' => password_hash($b['password'], PASSWORD_DEFAULT),
            'must_change_password' => 1, 'created_by' => Auth::id(),
        ]);
        Audit::log('user', $id, 'create', "Added user {$b['username']}");
        return Db::one('SELECT id, name, username, role_id, is_active FROM users WHERE id = ?', [$id]);
    }

    public static function update(int $id): array
    {
        Auth::need('users.manage');
        $b = Http::clean(Http::pick(Http::body(), ['name', 'phone', 'email', 'role_id', 'is_active']));
        if ($id === Auth::id() && ((isset($b['role_id']) && (int) $b['role_id'] !== (int) Auth::$user['role_id']) || (array_key_exists('is_active', $b) && !$b['is_active']))) {
            Http::fail(409, 'You cannot change your own role or disable your own account');
        }
        if (isset($b['role_id'])) $b['role_id'] = (int) $b['role_id'];
        if (array_key_exists('is_active', $b)) $b['is_active'] = $b['is_active'] ? 1 : 0;
        // Keep at least one active Owner
        $ownerRole = (int) Db::val("SELECT id FROM roles WHERE code = 'owner'");
        $target = Db::one('SELECT role_id, is_active FROM users WHERE id = ? AND deleted_at IS NULL', [$id]) ?? Http::fail(404, 'User not found');
        if ((int) $target['role_id'] === $ownerRole && ((isset($b['role_id']) && $b['role_id'] !== $ownerRole) || (isset($b['is_active']) && !$b['is_active']))) {
            if ((int) Db::val('SELECT COUNT(*) FROM users WHERE role_id = ? AND is_active = 1 AND deleted_at IS NULL', [$ownerRole]) <= 1) {
                Http::fail(409, 'There must always be at least one active Owner');
            }
        }
        Db::update('users', $b, 'id = ?', [$id]);
        if (isset($b['is_active']) && !$b['is_active']) Db::update('refresh_tokens', ['revoked_at' => date('Y-m-d H:i:s')], 'user_id = ? AND revoked_at IS NULL', [$id]);
        Audit::log('user', $id, 'update', 'Updated user', null, $b);
        return Db::one('SELECT id, name, username, role_id, is_active FROM users WHERE id = ?', [$id]);
    }

    public static function resetPassword(int $id): array
    {
        Auth::need('users.manage');
        $pw = (string) (Http::body()['password'] ?? '');
        if (mb_strlen($pw) < 8) Http::fail(422, 'Password must be at least 8 characters', ['fields' => ['password']]);
        Db::update('users', ['password_hash' => password_hash($pw, PASSWORD_DEFAULT), 'must_change_password' => 1], 'id = ? AND deleted_at IS NULL', [$id]);
        Db::update('refresh_tokens', ['revoked_at' => date('Y-m-d H:i:s')], 'user_id = ? AND revoked_at IS NULL', [$id]);
        Audit::log('user', $id, 'update', 'Password reset by ' . Auth::$user['name']);
        return ['reset' => true];
    }

    public static function roles(): array
    {
        Auth::need('users.manage');
        $roles = Db::all('SELECT id, code, name, description FROM roles ORDER BY id');
        foreach ($roles as &$r) $r['permissions'] = Db::col('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?', [$r['id']]);
        unset($r);
        return ['roles' => $roles, 'permissions' => Db::all('SELECT code, module, name FROM permissions ORDER BY sort')];
    }

    public static function setRolePermissions(int $roleId): array
    {
        Auth::need('users.manage');
        $role = Db::one('SELECT code, name FROM roles WHERE id = ?', [$roleId]) ?? Http::fail(404, 'Role not found');
        if ($role['code'] === 'owner') Http::fail(409, 'The Owner always has full access');
        $codes = array_values(array_filter((array) (Http::body()['permissions'] ?? []), 'is_string'));
        Db::tx(static function () use ($roleId, $codes, $role) {
            $before = Db::col('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?', [$roleId]);
            Db::q('DELETE FROM role_permissions WHERE role_id = ?', [$roleId]);
            if ($codes) {
                Db::q('INSERT INTO role_permissions (role_id, permission_id) SELECT ?, id FROM permissions WHERE code IN (' . implode(',', array_fill(0, count($codes), '?')) . ')', [$roleId, ...$codes]);
            }
            Audit::log('role', $roleId, 'update', "Changed {$role['name']} permissions", ['permissions' => $before], ['permissions' => $codes]);
        });
        return self::roles();
    }
}
