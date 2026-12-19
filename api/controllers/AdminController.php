<?php
declare(strict_types=1);

final class AdminController
{
    public static function settings(): array
    {
        Auth::need('settings.manage');
        return Db::all('SELECT `key`, `value`, description, updated_at FROM settings ORDER BY `key`');
    }

    public static function saveSettings(): array
    {
        Auth::need('settings.manage');
        $b = Http::body();
        $keys = Db::col('SELECT `key` FROM settings');
        Db::tx(static function () use ($b, $keys) {
            foreach ($b as $k => $v) {
                if (!in_array($k, $keys, true) || is_array($v)) continue;
                Db::update('settings', ['value' => mb_substr(trim((string) $v), 0, 2000), 'updated_by' => Auth::id()], '`key` = ?', [$k]);
            }
            Audit::log('settings', null, 'update', 'Updated settings: ' . implode(', ', array_intersect(array_keys($b), $keys)));
        });
        return self::settings();
    }

    public static function audit(): array
    {
        Auth::need('audit.view');
        [$page, $per, $offset] = Http::page(50);
        $w = ['1=1']; $p = [];
        if (($e = Http::query('entity', '')) !== '') { $w[] = 'a.entity = ?'; $p[] = $e; }
        if (ctype_digit((string) Http::query('entity_id', ''))) { $w[] = 'a.entity_id = ?'; $p[] = (int) Http::query('entity_id'); }
        if (ctype_digit((string) Http::query('user', ''))) { $w[] = 'a.user_id = ?'; $p[] = (int) Http::query('user'); }
        if (($q = Http::query('q', '')) !== '') { $w[] = 'a.summary LIKE ?'; $p[] = '%' . $q . '%'; }
        $where = implode(' AND ', $w);
        $total = (int) Db::val("SELECT COUNT(*) FROM audit_log a WHERE $where", $p);
        $rows = Db::all("SELECT a.id, a.entity, a.entity_id, a.action, a.summary, a.ip, a.created_at, u.name AS user_name,
                                CASE WHEN a.entity = 'lead' THEN (SELECT lead_no FROM leads WHERE id = a.entity_id) END AS lead_no
                           FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
                          WHERE $where ORDER BY a.id DESC LIMIT $per OFFSET $offset", $p);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per' => $per];
    }

    public static function trash(): array
    {
        Auth::need('records.restore');
        return [
            'leads' => Db::all('SELECT l.id, l.lead_no, c.name AS customer_name, l.deleted_at FROM leads l JOIN customers c ON c.id = l.customer_id
                                 WHERE l.deleted_at IS NOT NULL ORDER BY l.deleted_at DESC LIMIT 200'),
            'customers' => Db::all('SELECT id, name, phone, deleted_at FROM customers WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 200'),
            'materials' => Db::all('SELECT id, kind, name, color, deleted_at FROM materials WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 200'),
        ];
    }
}
