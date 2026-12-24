<?php
declare(strict_types=1);

final class SearchController
{
    /** Global search: LS number, customer name or phone. */
    public static function search(): array
    {
        Auth::need('leads.view');
        $q = Http::query('q', '');
        if (mb_strlen($q) < 2) return ['leads' => [], 'customers' => []];

        $like   = '%' . str_replace(['%', '_'], ['\%', '\_'], $q) . '%';
        $digits = preg_replace('/\D+/', '', $q);
        $lsNo   = preg_match('/^(?:ls)?[-\s]?0*(\d+)$/i', $q, $m) ? (int) $m[1] : null;

        $leads = Db::all(
            'SELECT id, lead_no, status, delivery_date, delivery_flag, customer_name, customer_phone, category, stage_name
               FROM v_leads
              WHERE ' . LeadAccess::sql('assigned_to') . ' AND (lead_no LIKE ? OR customer_name LIKE ? ' . ($digits !== '' && strlen($digits) >= 3 ? 'OR customer_phone LIKE ? ' : '') .
                   ($lsNo !== null ? 'OR lead_no = ? ' : '') . ')
              ORDER BY (lead_no = ?) DESC, id DESC LIMIT 8',
            array_values(array_filter([
                $like, $like,
                ($digits !== '' && strlen($digits) >= 3) ? "%$digits%" : null,
                $lsNo !== null ? 'LS-' . str_pad((string) $lsNo, 4, '0', STR_PAD_LEFT) : null,
                strtoupper($q),
            ], static fn($v) => $v !== null)));

        $customers = Auth::can('customers.view') ? Db::all(
            'SELECT c.id, c.name, c.phone, c.city, (SELECT COUNT(*) FROM leads l WHERE l.customer_id = c.id AND l.deleted_at IS NULL AND ' . LeadAccess::sql('l.assigned_to') . ') AS orders
               FROM customers c
              WHERE c.deleted_at IS NULL AND ' . LeadAccess::customerSql('c.id') . ' AND (c.name LIKE ? ' . ($digits !== '' && strlen($digits) >= 3 ? 'OR c.phone LIKE ?' : '') . ')
              ORDER BY c.name LIMIT 6',
            ($digits !== '' && strlen($digits) >= 3) ? [$like, "%$digits%"] : [$like]) : [];

        return ['leads' => $leads, 'customers' => $customers];
    }
}
