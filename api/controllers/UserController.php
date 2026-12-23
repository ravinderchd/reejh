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
        $roleCode = Db::val('SELECT code FROM roles WHERE id = ?', [(int) $b['role_id']]) ?: Http::fail(422, 'Unknown role');
        if ($roleCode === 'owner' && !Auth::isOwner()) Http::fail(403, 'Only an Owner can add another Owner');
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
        if (isset($b['role_id']) && !Db::val('SELECT id FROM roles WHERE id = ?', [$b['role_id']])) Http::fail(422, 'Unknown role');
        if (!Auth::isOwner() && ((int) $target['role_id'] === $ownerRole || (isset($b['role_id']) && $b['role_id'] === $ownerRole))) {
            Http::fail(403, 'Only an Owner can change an Owner or make someone an Owner');
        }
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
        $roles = Db::all('SELECT r.id, r.code, r.name, r.description, r.is_system,
                                 (SELECT COUNT(*) FROM users u WHERE u.role_id = r.id AND u.deleted_at IS NULL) AS users
                            FROM roles r ORDER BY r.id');
        foreach ($roles as &$r) $r['permissions'] = Db::col('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?', [$r['id']]);
        unset($r);
        return ['roles' => $roles, 'permissions' => Db::all('SELECT code, module, name FROM permissions ORDER BY sort')];
    }

    public static function setRolePermissions(int $roleId): array
    {
        Auth::need('users.manage');
        $role = Db::one('SELECT code, name FROM roles WHERE id = ?', [$roleId]) ?? Http::fail(404, 'Role not found');
        if ($role['code'] === 'owner') Http::fail(409, 'The Owner always has full access');
        $codes = self::allowedCodes(array_values(array_filter((array) (Http::body()['permissions'] ?? []), 'is_string')));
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

    // =====================================================================
    // Delete a user, custom roles
    // =====================================================================

    /** DELETE /users/{id} — removes the sign-in; history keeps the name. Open orders become unassigned. */
    public static function delete(int $id): array
    {
        Auth::need('users.manage');
        if ($id === Auth::id()) Http::fail(409, 'You cannot delete your own account');
        $u = Db::one('SELECT u.id, u.name, u.username, u.role_id, u.is_active, r.code AS role FROM users u JOIN roles r ON r.id = u.role_id
                       WHERE u.id = ? AND u.deleted_at IS NULL', [$id]) ?? Http::fail(404, 'User not found');
        if ($u['role'] === 'owner') {
            if (!Auth::isOwner()) Http::fail(403, 'Only an Owner can delete an Owner');
            if ((int) Db::val("SELECT COUNT(*) FROM users WHERE role_id = ? AND is_active = 1 AND deleted_at IS NULL AND id <> ?", [(int) $u['role_id'], $id]) < 1) {
                Http::fail(409, 'There must always be at least one active Owner');
            }
        }
        $freed = 0;
        Db::tx(static function () use ($id, $u, &$freed) {
            // keep the username free for someone new; the old record keeps its name for the history
            $gone = mb_substr('del' . $id . '.' . $u['username'], 0, 50);
            Db::update('users', ['deleted_at' => date('Y-m-d H:i:s'), 'is_active' => 0, 'username' => $gone], 'id = ?', [$id]);
            Db::update('refresh_tokens', ['revoked_at' => date('Y-m-d H:i:s')], 'user_id = ? AND revoked_at IS NULL', [$id]);
            $freed = Db::update('leads', ['assigned_to' => null], "assigned_to = ? AND deleted_at IS NULL AND status IN ('enquiry','confirmed','in_production','ready')", [$id]);
            Audit::log('user', $id, 'delete', "Deleted user {$u['name']} ({$u['username']})" . ($freed ? " · $freed open order(s) unassigned" : ''));
        });
        return ['deleted' => true, 'unassigned' => $freed];
    }

    /** Permissions a role may be given by the person editing it (no one hands out more than they have). */
    private static function allowedCodes(array $codes): array
    {
        $all = Db::col('SELECT code FROM permissions');
        $codes = array_values(array_intersect(array_unique($codes), $all));
        if (Auth::isOwner()) return $codes;
        $mine = Auth::perms();
        $extra = array_diff($codes, $mine);
        if ($extra) Http::fail(403, 'You can only give permissions you have yourself', ['permissions' => array_values($extra)]);
        return $codes;
    }

    private static function roleName(array $b, ?int $except = null): string
    {
        $name = trim((string) ($b['name'] ?? ''));
        if (mb_strlen($name) < 2 || mb_strlen($name) > 50) Http::fail(422, 'Role name: 2–50 characters', ['fields' => ['name']]);
        $dup = Db::val('SELECT id FROM roles WHERE LOWER(name) = LOWER(?)' . ($except ? ' AND id <> ' . (int) $except : ''), [$name]);
        if ($dup) Http::fail(409, 'A role with this name already exists', ['fields' => ['name']]);
        return $name;
    }

    /** POST /roles {name, description, copy_from} */
    public static function createRole(): array
    {
        Auth::need('users.manage');
        $b = Http::clean(Http::body());
        $name = self::roleName($b);
        $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', mb_strtolower($name)), '-') ?: 'role';
        $code = mb_substr('r-' . $slug, 0, 16);
        for ($i = 2; Db::val('SELECT id FROM roles WHERE code = ?', [$code]); $i++) $code = mb_substr('r-' . $slug, 0, 13) . '-' . $i;
        $codes = [];
        if (!empty($b['copy_from'])) {
            $src = Db::one('SELECT id, code FROM roles WHERE id = ?', [(int) $b['copy_from']]) ?? Http::fail(422, 'Unknown role to copy from');
            $codes = $src['code'] === 'owner' ? Db::col('SELECT code FROM permissions')
                : Db::col('SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = ?', [(int) $src['id']]);
            if (!Auth::isOwner()) $codes = array_values(array_intersect($codes, Auth::perms()));   // copy only what the editor has
        }
        $codes = self::allowedCodes($codes);
        $id = Db::tx(static function () use ($code, $name, $b, $codes) {
            $id = Db::insert('roles', ['code' => $code, 'name' => $name, 'description' => mb_substr((string) ($b['description'] ?? ''), 0, 255) ?: null, 'is_system' => 0]);
            if ($codes) Db::q('INSERT INTO role_permissions (role_id, permission_id) SELECT ?, id FROM permissions WHERE code IN (' . implode(',', array_fill(0, count($codes), '?')) . ')', [$id, ...$codes]);
            Audit::log('role', $id, 'create', "Added role $name" . ($codes ? ' (' . count($codes) . ' permissions)' : ''));
            return $id;
        });
        return self::roles() + ['created_id' => $id];
    }

    /** PUT /roles/{id} {name, description} */
    public static function updateRole(int $id): array
    {
        Auth::need('users.manage');
        $role = Db::one('SELECT * FROM roles WHERE id = ?', [$id]) ?? Http::fail(404, 'Role not found');
        if ($role['code'] === 'owner' && !Auth::isOwner()) Http::fail(403, 'Only an Owner can change the Owner role');
        $b = Http::clean(Http::body());
        $name = self::roleName($b, $id);
        Db::update('roles', ['name' => $name, 'description' => mb_substr((string) ($b['description'] ?? ''), 0, 255) ?: null], 'id = ?', [$id]);
        Audit::log('role', $id, 'update', "Role {$role['name']} renamed to $name");
        return self::roles();
    }

    /** DELETE /roles/{id} — only roles added here, and only when nobody has them. */
    public static function deleteRole(int $id): array
    {
        Auth::need('users.manage');
        $role = Db::one('SELECT * FROM roles WHERE id = ?', [$id]) ?? Http::fail(404, 'Role not found');
        if ((int) $role['is_system']) Http::fail(409, "{$role['name']} is a built-in role and cannot be deleted");
        $n = (int) Db::val('SELECT COUNT(*) FROM users WHERE role_id = ? AND deleted_at IS NULL', [$id]);
        if ($n) Http::fail(409, "Move the $n user(s) with this role to another role first");
        Db::tx(static function () use ($id, $role) {
            // deleted users keep a role row to point at: move them to Staff
            $staff = (int) Db::val("SELECT id FROM roles WHERE code = 'staff'");
            if ($staff) Db::q('UPDATE users SET role_id = ? WHERE role_id = ?', [$staff, $id]);
            Db::q('DELETE FROM role_permissions WHERE role_id = ?', [$id]);
            Db::q('DELETE FROM roles WHERE id = ?', [$id]);
            Audit::log('role', $id, 'delete', "Deleted role {$role['name']}");
        });
        return self::roles();
    }
}
