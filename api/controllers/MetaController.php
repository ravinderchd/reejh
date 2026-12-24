<?php
declare(strict_types=1);

/** Everything the app needs to draw forms and menus, in one call. */
final class MetaController
{
    public static function all(): array
    {
        $fields = Db::all("SELECT id, section, code, label, input_type, options, unit, collection_id, sort, is_system, is_active
                             FROM measurement_fields ORDER BY CASE section WHEN 'shirt' THEN 1 WHEN 'bottom' THEN 2 WHEN 'dupatta' THEN 3 ELSE 4 END, sort, id");
        foreach ($fields as &$f) $f['options'] = $f['options'] ? json_decode($f['options'], true) : null;
        unset($f);

        $settings = array_column(Db::all('SELECT `key`, `value` FROM settings'), 'value', 'key');
        $public = Http::pick($settings, ['business_name', 'business_phone', 'business_address', 'delivery_alert_days',
            'measurement_unit', 'print_hide_phone', 'reserve_converts_at', 'default_min_qty_metre', 'default_min_qty_piece', 'stage_alert_hours']);

        return [
            'collections' => Db::all('SELECT id, code, name FROM collections ORDER BY sort'),
            'categories'  => Db::all('SELECT id, collection_id, name, has_custom_type, sort, is_active FROM product_categories
                                       WHERE deleted_at IS NULL ORDER BY collection_id, sort, name'),
            'stages'      => Db::all('SELECT id, code, name, sort, has_tracking, color FROM stages WHERE is_active = 1 ORDER BY sort'),
            'fields'      => $fields,
            'material_categories' => Db::all('SELECT id, kind, name, sort, is_active FROM material_categories WHERE deleted_at IS NULL ORDER BY kind, sort, name'),
            'assignees'   => Db::all("SELECT u.id, u.name, r.code AS role, r.name AS role_name FROM users u JOIN roles r ON r.id = u.role_id
                                       WHERE u.is_active = 1 AND u.deleted_at IS NULL ORDER BY CASE r.code WHEN 'manager' THEN 1 WHEN 'owner' THEN 2 ELSE 3 END, u.name"),
            'settings'    => $public,
            'upload_max_mb' => (int) Env::get('UPLOAD_MAX_MB', '8'),
            'today'       => date('Y-m-d'),
        ];
    }
}
