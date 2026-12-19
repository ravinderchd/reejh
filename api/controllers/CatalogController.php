<?php
declare(strict_types=1);

/** Owner-editable product categories and measurement fields. */
final class CatalogController
{
    public static function createCategory(): array
    {
        Auth::need('catalog.manage');
        $b = Http::clean(Http::pick(Http::body(), ['collection_id', 'name', 'has_custom_type', 'sort']));
        Http::required($b, ['collection_id', 'name']);
        $b['collection_id'] = (int) $b['collection_id'];
        $b['has_custom_type'] = !empty($b['has_custom_type']) ? 1 : 0;
        $b['sort'] = (int) ($b['sort'] ?? (Db::val('SELECT COALESCE(MAX(sort),0)+1 FROM product_categories WHERE collection_id = ?', [$b['collection_id']])));
        $id = Db::insert('product_categories', $b + ['created_by' => Auth::id()]);
        Audit::log('category', $id, 'create', "Added category {$b['name']}");
        return Db::one('SELECT * FROM product_categories WHERE id = ?', [$id]);
    }

    public static function updateCategory(int $id): array
    {
        Auth::need('catalog.manage');
        $b = Http::clean(Http::pick(Http::body(), ['name', 'has_custom_type', 'sort', 'is_active']));
        foreach (['has_custom_type', 'is_active'] as $k) if (array_key_exists($k, $b)) $b[$k] = $b[$k] ? 1 : 0;
        if (array_key_exists('name', $b) && !$b['name']) Http::fail(422, 'Name is required');
        Db::update('product_categories', $b, 'id = ? AND deleted_at IS NULL', [$id]);
        Audit::log('category', $id, 'update', 'Updated category', null, $b);
        return Db::one('SELECT * FROM product_categories WHERE id = ?', [$id]) ?? Http::fail(404, 'Category not found');
    }

    public static function createField(): array
    {
        Auth::need('catalog.manage');
        $b = self::fieldRow(Http::body());
        Http::required($b, ['section', 'label']);
        $b['input_type'] ??= 'number';
        $b['code'] = substr(trim((string) preg_replace('/[^a-z0-9]+/', '_', strtolower($b['label'])), '_'), 0, 30) . '_' . bin2hex(random_bytes(2));
        $b['sort'] ??= (int) Db::val('SELECT COALESCE(MAX(sort),0)+1 FROM measurement_fields WHERE section = ?', [$b['section']]);
        if ($b['input_type'] === 'number' && !isset($b['unit'])) $b['unit'] = 'in';
        $id = Db::insert('measurement_fields', $b + ['created_by' => Auth::id()]);
        Audit::log('measurement_field', $id, 'create', "Added measurement field {$b['label']}");
        return self::field($id);
    }

    public static function updateField(int $id): array
    {
        Auth::need('catalog.manage');
        $old = Db::one('SELECT * FROM measurement_fields WHERE id = ?', [$id]) ?? Http::fail(404, 'Field not found');
        $b = self::fieldRow(Http::body());
        if ($old['is_system']) unset($b['input_type'], $b['section']);   // seeded fields: can rename/hide, not change type
        Db::update('measurement_fields', $b, 'id = ?', [$id]);
        Audit::log('measurement_field', $id, 'update', "Updated measurement field {$old['label']}", null, $b);
        return self::field($id);
    }

    private static function fieldRow(array $in): array
    {
        $b = Http::clean(Http::pick($in, ['section', 'label', 'input_type', 'options', 'unit', 'collection_id', 'sort', 'is_active']));
        if (isset($b['section']) && !in_array($b['section'], ['shirt', 'bottom', 'dupatta', 'other'], true)) Http::fail(422, 'Unknown section');
        if (isset($b['input_type']) && !in_array($b['input_type'], ['number', 'yesno', 'text', 'select', 'longtext'], true)) Http::fail(422, 'Unknown field type');
        if (array_key_exists('options', $b)) {
            $opts = is_array($in['options'] ?? null) ? $in['options'] : array_map('trim', explode(',', (string) ($in['options'] ?? '')));
            $opts = array_values(array_filter(array_map('strval', $opts), static fn($o) => $o !== ''));
            $b['options'] = $opts ? json_encode($opts, JSON_UNESCAPED_UNICODE) : null;
        }
        if (($b['input_type'] ?? null) === 'select' && empty($b['options'])) Http::fail(422, 'A dropdown needs at least one option');
        if (array_key_exists('is_active', $b)) $b['is_active'] = $b['is_active'] ? 1 : 0;
        if (array_key_exists('collection_id', $b)) $b['collection_id'] = $b['collection_id'] ? (int) $b['collection_id'] : null;
        if (array_key_exists('sort', $b)) $b['sort'] = (int) $b['sort'];
        return $b;
    }

    private static function field(int $id): array
    {
        $f = Db::one('SELECT * FROM measurement_fields WHERE id = ?', [$id]);
        $f['options'] = $f['options'] ? json_decode($f['options'], true) : null;
        return $f;
    }
}
