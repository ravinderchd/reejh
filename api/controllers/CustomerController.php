<?php
declare(strict_types=1);

final class CustomerController
{
    private const FIELDS = ['name', 'phone', 'alt_phone', 'email', 'city', 'address', 'notes'];

    public static function normalizePhone(?string $p): ?string
    {
        if ($p === null) return null;
        $d = preg_replace('/\D+/', '', $p);
        if (strlen($d) === 12 && str_starts_with($d, '91')) $d = substr($d, 2);
        if (strlen($d) === 11 && $d[0] === '0') $d = substr($d, 1);
        return $d === '' ? null : $d;
    }

    public static function list(): array
    {
        Auth::need('customers.view');
        [$page, $per, $offset] = Http::page();
        $q = Http::query('q', '');
        $where = 'c.deleted_at IS NULL AND ' . LeadAccess::customerSql('c.id'); $p = [];
        if ($q !== '') {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $q) . '%';
            $where .= ' AND (c.name LIKE ? OR c.phone LIKE ? OR c.city LIKE ?)';
            $digits = preg_replace('/\D+/', '', $q);
            array_push($p, $like, $digits !== '' ? "%$digits%" : $like, $like);
        }
        $total = (int) Db::val("SELECT COUNT(*) FROM customers c WHERE $where", $p);
        $rows = Db::all("SELECT c.id, c.name, c.phone, c.city, c.created_at,
                                COUNT(l.id) AS orders, MAX(l.created_at) AS last_order,
                                SUM(CASE WHEN l.status NOT IN ('shipped','delivered','cancelled') THEN 1 ELSE 0 END) AS open_orders
                           FROM customers c
                      LEFT JOIN leads l ON l.customer_id = c.id AND l.deleted_at IS NULL AND " . LeadAccess::sql('l.assigned_to') . "
                          WHERE $where GROUP BY c.id ORDER BY COALESCE(MAX(l.created_at), c.created_at) DESC
                          LIMIT $per OFFSET $offset", $p);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per' => $per];
    }

    public static function get(int $id): array
    {
        Auth::need('customers.view');
        $c = Db::one('SELECT * FROM customers WHERE id = ?', [$id]) ?? Http::fail(404, 'Customer not found');
        if ($c['deleted_at'] && !Auth::can('records.restore')) Http::fail(404, 'Customer not found');
        LeadAccess::guardCustomer($id);
        $c['leads'] = Db::all('SELECT l.id, l.lead_no, l.status, l.order_date, l.delivery_date, l.created_at, l.custom_type,
                                      pc.name AS category, co.code AS collection, s.name AS stage_name
                                 FROM leads l
                                 JOIN product_categories pc ON pc.id = l.category_id
                                 JOIN collections co ON co.id = l.collection_id
                            LEFT JOIN stages s ON s.id = l.current_stage_id
                                WHERE l.customer_id = ? AND l.deleted_at IS NULL AND ' . LeadAccess::sql('l.assigned_to') . ' ORDER BY l.id DESC', [$id]);
        return $c;
    }

    public static function create(): array
    {
        Auth::need('customers.create');
        $id = Db::tx(static fn() => self::insert(Http::body()));
        return self::get($id);
    }

    /** Shared with LeadController (create customer while creating a lead). */
    public static function insert(array $b): int
    {
        $row = Http::clean(Http::pick($b, self::FIELDS));
        Http::required($row, ['name', 'phone']);
        $row['phone'] = self::normalizePhone($row['phone']);
        if (!$row['phone'] || strlen($row['phone']) < 7) Http::fail(422, 'Please enter a valid phone number', ['fields' => ['phone']]);
        if (isset($row['alt_phone'])) $row['alt_phone'] = self::normalizePhone($row['alt_phone']);

        $existing = Db::one('SELECT id, name, deleted_at FROM customers WHERE phone = ?', [$row['phone']]);
        if ($existing) Http::fail(409, "A customer with this phone already exists ({$existing['name']})",
            ['code' => 'DUPLICATE_CUSTOMER', 'customer_id' => (int) $existing['id']]);

        $row['created_by'] = Auth::id();
        $id = Db::insert('customers', $row);
        Audit::log('customer', $id, 'create', "Added customer {$row['name']}", null, $row);
        return $id;
    }

    public static function update(int $id): array
    {
        Auth::need('customers.update');
        LeadAccess::guardCustomer($id);
        Db::tx(static function () use ($id) {
            $old = Db::one('SELECT * FROM customers WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [$id]) ?? Http::fail(404, 'Customer not found');
            $row = Http::clean(Http::pick(Http::body(), self::FIELDS));
            if (array_key_exists('name', $row) && !$row['name']) Http::fail(422, 'Name is required', ['fields' => ['name']]);
            if (array_key_exists('phone', $row)) {
                $row['phone'] = self::normalizePhone($row['phone']);
                if (!$row['phone']) Http::fail(422, 'Phone is required', ['fields' => ['phone']]);
                $dup = Db::val('SELECT id FROM customers WHERE phone = ? AND id <> ?', [$row['phone'], $id]);
                if ($dup) Http::fail(409, 'Another customer already has this phone', ['code' => 'DUPLICATE_CUSTOMER', 'customer_id' => (int) $dup]);
            }
            if (array_key_exists('alt_phone', $row)) $row['alt_phone'] = self::normalizePhone($row['alt_phone']);
            $row['updated_by'] = Auth::id();
            Db::update('customers', $row, 'id = ?', [$id]);
            [$o, $n] = Audit::diff($old, $row);
            unset($o['updated_by'], $n['updated_by']);
            if ($n) Audit::log('customer', $id, 'update', 'Updated ' . implode(', ', array_keys($n)), $o, $n);
        });
        return self::get($id);
    }

    public static function delete(int $id): array
    {
        Auth::need('customers.delete');
        LeadAccess::guardCustomer($id);
        Db::tx(static function () use ($id) {
            $c = Db::one('SELECT name FROM customers WHERE id = ? AND deleted_at IS NULL', [$id]) ?? Http::fail(404, 'Customer not found');
            $open = (int) Db::val("SELECT COUNT(*) FROM leads WHERE customer_id = ? AND deleted_at IS NULL AND status NOT IN ('shipped','delivered','cancelled')", [$id]);
            if ($open) Http::fail(409, "This customer has $open open order(s). Close or delete them first.");
            Db::update('customers', ['deleted_at' => date('Y-m-d H:i:s'), 'updated_by' => Auth::id()], 'id = ?', [$id]);
            Audit::log('customer', $id, 'delete', "Deleted customer {$c['name']}");
        });
        return ['deleted' => true];
    }

    public static function restore(int $id): array
    {
        Auth::need('records.restore');
        Db::update('customers', ['deleted_at' => null], 'id = ?', [$id]);
        Audit::log('customer', $id, 'restore', 'Restored customer');
        return self::get($id);
    }
}
