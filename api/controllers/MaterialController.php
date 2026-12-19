<?php
declare(strict_types=1);

/** Fabric & lace items (one engine for both, filtered by kind). */
final class MaterialController
{
    private const FIELDS = ['kind', 'category_id', 'name', 'sub_type', 'color', 'unit', 'min_qty', 'rate', 'notes', 'is_active'];

    public static function list(): array
    {
        Auth::need('stock.view');
        $w = ['1=1']; $p = [];
        $kind = Http::query('kind', '');
        if (in_array($kind, ['fabric', 'lace'], true)) { $w[] = 'kind = ?'; $p[] = $kind; }
        if (ctype_digit((string) Http::query('category', ''))) { $w[] = 'category_id = ?'; $p[] = (int) Http::query('category'); }
        if (Http::query('low') === '1') $w[] = 'min_qty > 0 AND available_stock <= min_qty';
        if (Http::query('active', '1') === '1') $w[] = 'is_active = 1';
        if (($q = Http::query('q', '')) !== '') {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $q) . '%';
            $w[] = '(name LIKE ? OR color LIKE ? OR sub_type LIKE ? OR category LIKE ?)';
            array_push($p, $like, $like, $like, $like);
        }
        $rows = Db::all('SELECT * FROM v_material_stock WHERE ' . implode(' AND ', $w) . ' ORDER BY kind, category, name, color', $p);
        $totals = Db::all('SELECT * FROM v_stock_totals' . ($kind ? ' WHERE kind = ?' : ''), $kind ? [$kind] : []);
        $today = Db::one("SELECT
                COALESCE(SUM(CASE WHEN t.txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN t.qty END),0) AS qty_in,
                COALESCE(SUM(CASE WHEN t.txn_type IN ('USE','REMOVE','ADJUST_OUT') THEN t.qty END),0) AS qty_out
              FROM stock_transactions t JOIN materials m ON m.id = t.material_id
             WHERE t.txn_date = CURDATE() AND t.voided_at IS NULL" . ($kind ? ' AND m.kind = ?' : ''), $kind ? [$kind] : []);
        return ['rows' => $rows, 'totals' => $totals[0] ?? null, 'today' => $today];
    }

    public static function get(int $id): array
    {
        Auth::need('stock.view');
        $m = Db::one('SELECT * FROM v_material_stock WHERE id = ?', [$id]) ?? Http::fail(404, 'Item not found');
        $m['notes'] = Db::val('SELECT notes FROM materials WHERE id = ?', [$id]);
        $m['rate'] = Db::val('SELECT rate FROM materials WHERE id = ?', [$id]);
        $m['ledger'] = Db::all('SELECT t.id, t.txn_type, t.qty, t.txn_date, t.note, t.supplier, t.created_at, t.voided_at, t.void_reason,
                                       u.name AS user_name, l.lead_no, t.lead_id
                                  FROM stock_transactions t
                             LEFT JOIN users u ON u.id = t.user_id
                             LEFT JOIN leads l ON l.id = t.lead_id
                                 WHERE t.material_id = ? ORDER BY t.id DESC LIMIT 300', [$id]);
        $m['orders'] = Db::all("SELECT lm.id, lm.qty, lm.status, lm.piece, l.id AS lead_id, l.lead_no, c.name AS customer_name
                                  FROM lead_materials lm JOIN leads l ON l.id = lm.lead_id JOIN customers c ON c.id = l.customer_id
                                 WHERE lm.material_id = ? AND lm.status = 'reserved' AND l.deleted_at IS NULL", [$id]);
        return $m;
    }

    public static function create(): array
    {
        Auth::need('materials.manage');
        $b = Http::body();
        $id = Db::tx(static function () use ($b) {
            $row = self::row($b);
            Http::required($row, ['kind', 'name']);
            $row['created_by'] = $row['updated_by'] = Auth::id();
            $id = Db::insert('materials', $row);
            $opening = round((float) ($b['opening_qty'] ?? 0), 2);
            if ($opening > 0) Stock::post($id, 'OPENING', $opening, ['note' => 'Opening stock', 'txn_date' => $b['txn_date'] ?? null]);
            Audit::log('material', $id, 'create', "Added {$row['kind']} {$row['name']}" . ($opening > 0 ? " with $opening opening" : ''), null, $row);
            return $id;
        });
        return self::get($id);
    }

    public static function update(int $id): array
    {
        Auth::need('materials.manage');
        Db::tx(static function () use ($id) {
            $old = Db::one('SELECT * FROM materials WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [$id]) ?? Http::fail(404, 'Item not found');
            $row = self::row(Http::body(), $old['kind']);
            unset($row['kind']);
            if (array_key_exists('name', $row) && !$row['name']) Http::fail(422, 'Name is required', ['fields' => ['name']]);
            if (isset($row['unit']) && $row['unit'] !== $old['unit'] && Db::val('SELECT COUNT(*) FROM stock_transactions WHERE material_id = ?', [$id])) {
                Http::fail(409, 'The unit cannot change once stock has been entered');
            }
            $row['updated_by'] = Auth::id();
            Db::update('materials', $row, 'id = ?', [$id]);
            [$o, $n] = Audit::diff($old, $row);
            unset($o['updated_by'], $n['updated_by']);
            if ($n) Audit::log('material', $id, 'update', "Updated {$old['name']}: " . implode(', ', array_keys($n)), $o, $n);
        });
        return self::get($id);
    }

    public static function delete(int $id): array
    {
        Auth::need('materials.manage');
        Db::tx(static function () use ($id) {
            $m = Db::one('SELECT name FROM materials WHERE id = ? AND deleted_at IS NULL', [$id]) ?? Http::fail(404, 'Item not found');
            if ((float) Stock::levels($id)['reserved_stock'] > 0) Http::fail(409, 'This item is reserved for orders. Release those first.');
            Db::update('materials', ['deleted_at' => date('Y-m-d H:i:s'), 'is_active' => 0, 'updated_by' => Auth::id()], 'id = ?', [$id]);
            Audit::log('material', $id, 'delete', "Deleted {$m['name']}");
        });
        return ['deleted' => true];
    }

    public static function restore(int $id): array
    {
        Auth::need('records.restore');
        Db::update('materials', ['deleted_at' => null, 'is_active' => 1], 'id = ?', [$id]);
        Audit::log('material', $id, 'restore', 'Restored item');
        return self::get($id);
    }

    public static function createCategory(): array
    {
        Auth::need('materials.manage');
        $b = Http::clean(Http::pick(Http::body(), ['kind', 'name', 'sort']));
        Http::required($b, ['kind', 'name']);
        if (!in_array($b['kind'], ['fabric', 'lace'], true)) Http::fail(422, 'Kind must be fabric or lace');
        $id = Db::insert('material_categories', $b + ['created_by' => Auth::id()]);
        Audit::log('material_category', $id, 'create', "Added {$b['kind']} category {$b['name']}");
        return Db::one('SELECT * FROM material_categories WHERE id = ?', [$id]);
    }

    public static function updateCategory(int $id): array
    {
        Auth::need('materials.manage');
        $b = Http::clean(Http::pick(Http::body(), ['name', 'sort', 'is_active']));
        if (array_key_exists('is_active', $b) && !$b['is_active'] && Db::val('SELECT COUNT(*) FROM materials WHERE category_id = ? AND deleted_at IS NULL AND is_active = 1', [$id])) {
            Http::fail(409, 'Move or deactivate the items in this category first');
        }
        Db::update('material_categories', $b, 'id = ?', [$id]);
        Audit::log('material_category', $id, 'update', 'Updated category', null, $b);
        return Db::one('SELECT * FROM material_categories WHERE id = ?', [$id]) ?? Http::fail(404, 'Category not found');
    }

    private static function row(array $b, ?string $kind = null): array
    {
        $row = Http::clean(Http::pick($b, self::FIELDS));
        if (isset($row['kind']) && !in_array($row['kind'], ['fabric', 'lace'], true)) Http::fail(422, 'Kind must be fabric or lace');
        if (isset($row['unit']) && !in_array($row['unit'], ['metre', 'piece'], true)) Http::fail(422, 'Unit must be metre or piece');
        $kind = $row['kind'] ?? $kind;
        if (!empty($row['category_id'])) {
            $catKind = Db::val('SELECT kind FROM material_categories WHERE id = ? AND deleted_at IS NULL', [(int) $row['category_id']]);
            if ($catKind !== $kind) Http::fail(422, 'Category does not match the item type', ['fields' => ['category_id']]);
            $row['category_id'] = (int) $row['category_id'];
        }
        foreach (['min_qty', 'rate'] as $k) if (array_key_exists($k, $row)) $row[$k] = $row[$k] === null ? ($k === 'min_qty' ? 0 : null) : max(0, round((float) $row[$k], 2));
        if (array_key_exists('is_active', $row)) $row['is_active'] = $row['is_active'] ? 1 : 0;
        return $row;
    }
}
