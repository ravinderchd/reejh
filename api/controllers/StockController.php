<?php
declare(strict_types=1);

final class StockController
{
    /** Manual stock entry: purchase, return, use, remove, adjust, opening. */
    public static function post(): array
    {
        $b = Http::clean(Http::body());
        Http::required($b, ['material_id', 'txn_type', 'qty']);
        $type = strtoupper((string) $b['txn_type']);
        $perm = match ($type) {
            'PURCHASE', 'RETURN' => 'stock.add',
            'USE'                => 'stock.use',
            'REMOVE', 'ADJUST_IN', 'ADJUST_OUT', 'OPENING' => 'stock.adjust',
            default => Http::fail(422, 'Choose purchase, use, return, remove or adjust'),
        };
        Auth::need($perm);
        if (in_array($type, ['ADJUST_IN', 'ADJUST_OUT', 'REMOVE'], true) && empty($b['note'])) {
            Http::fail(422, 'Please add a note explaining this adjustment', ['fields' => ['note']]);
        }
        $leadId = null;
        if (!empty($b['lead_no']) || !empty($b['lead_id'])) {
            $leadId = !empty($b['lead_id']) ? (int) $b['lead_id']
                : (int) (Db::val('SELECT id FROM leads WHERE lead_no = ? AND deleted_at IS NULL', [strtoupper((string) $b['lead_no'])]) ?: 0);
            if (!$leadId) Http::fail(422, 'Lead number not found', ['fields' => ['lead_no']]);
        }
        $mid = (int) $b['material_id'];
        $txnId = Db::tx(static function () use ($mid, $type, $b, $leadId) {
            $id = Stock::post($mid, $type, (float) $b['qty'], [
                'txn_date' => $b['txn_date'] ?? null, 'note' => $b['note'] ?? null, 'supplier' => $b['supplier'] ?? null, 'lead_id' => $leadId,
            ]);
            $m = Db::one('SELECT name, unit FROM materials WHERE id = ?', [$mid]);
            Audit::log('material', $mid, 'update', ucfirst(strtolower(str_replace('_', ' ', $type))) . " {$b['qty']} " . ($m['unit'] === 'metre' ? 'm' : 'pcs') . " · {$m['name']}");
            return $id;
        });
        return ['id' => $txnId, 'material' => MaterialController::get($mid)];
    }

    /** Owner correction: void a ledger row (it stays visible, struck through). */
    public static function void(int $id): array
    {
        Auth::need('stock.adjust');
        $reason = trim((string) (Http::body()['reason'] ?? ''));
        if ($reason === '') Http::fail(422, 'Please give a reason', ['fields' => ['reason']]);
        $mid = Db::tx(static function () use ($id, $reason) {
            $t = Db::one('SELECT * FROM stock_transactions WHERE id = ?', [$id]) ?? Http::fail(404, 'Entry not found');
            if ($t['voided_at']) Http::fail(409, 'This entry is already void');
            if (in_array($t['txn_type'], ['RESERVE', 'UNRESERVE'], true)) Http::fail(409, 'Reservations are managed from the order');
            Stock::lock((int) $t['material_id']);
            // Voiding an inflow must not leave reserved stock uncovered
            if (in_array($t['txn_type'], Stock::IN, true)) {
                $free = (float) Stock::levels((int) $t['material_id'])['free_stock'];
                if ($free - (float) $t['qty'] < -0.0001 && Db::setting('allow_negative_stock') !== '1') {
                    Http::fail(409, 'Voiding this entry would leave negative stock or less than is reserved for orders');
                }
            }
            Db::update('stock_transactions', ['voided_at' => date('Y-m-d H:i:s'), 'voided_by' => Auth::id(), 'void_reason' => mb_substr($reason, 0, 255)], 'id = ?', [$id]);
            Audit::log('material', (int) $t['material_id'], 'void', "Voided {$t['txn_type']} {$t['qty']} ({$t['txn_date']}): $reason");
            return (int) $t['material_id'];
        });
        return MaterialController::get($mid);
    }

    /** Daily stock report: opening, in, out, closing per item for one date. */
    public static function daily(): array
    {
        Auth::need('reports.stock');
        $date = Http::date(Http::query('date'), 'date') ?? date('Y-m-d');
        $kind = Http::query('kind', '');
        $in = "'OPENING','PURCHASE','RETURN','ADJUST_IN'"; $out = "'USE','REMOVE','ADJUST_OUT'";
        $p = [$date, $date, $date, $date];
        $kindSql = '';
        if (in_array($kind, ['fabric', 'lace'], true)) { $kindSql = ' AND m.kind = ?'; $p[] = $kind; }
        $rows = Db::all("SELECT m.id, m.kind, m.name, m.color, m.unit, c.name AS category,
                    COALESCE(SUM(CASE WHEN t.txn_date < ? THEN CASE WHEN t.txn_type IN ($in) THEN t.qty WHEN t.txn_type IN ($out) THEN -t.qty ELSE 0 END END),0) AS opening,
                    COALESCE(SUM(CASE WHEN t.txn_date = ? AND t.txn_type IN ($in) THEN t.qty END),0) AS qty_in,
                    COALESCE(SUM(CASE WHEN t.txn_date = ? AND t.txn_type IN ($out) THEN t.qty END),0) AS qty_out
                  FROM materials m
             LEFT JOIN material_categories c ON c.id = m.category_id
             LEFT JOIN stock_transactions t ON t.material_id = m.id AND t.voided_at IS NULL AND t.txn_date <= ?
                 WHERE m.deleted_at IS NULL $kindSql
              GROUP BY m.id, c.id ORDER BY m.kind, c.name, m.name", $p);
        foreach ($rows as &$r) $r['closing'] = round((float) $r['opening'] + (float) $r['qty_in'] - (float) $r['qty_out'], 2);
        unset($r);
        $entries = Db::all("SELECT t.id, t.txn_type, t.qty, t.note, t.created_at, t.voided_at, t.lead_id, m.name, m.color, m.unit, m.kind, u.name AS user_name, l.lead_no
                              FROM stock_transactions t JOIN materials m ON m.id = t.material_id
                         LEFT JOIN users u ON u.id = t.user_id LEFT JOIN leads l ON l.id = t.lead_id
                             WHERE t.txn_date = ? AND t.txn_type NOT IN ('RESERVE','UNRESERVE')" . ($kindSql ? ' AND m.kind = ?' : '') . "
                          ORDER BY t.id", $kindSql ? [$date, $kind] : [$date]);
        return ['date' => $date, 'rows' => $rows, 'entries' => $entries];
    }

    public static function totals(): array
    {
        Auth::need('stock.view');
        return Db::all('SELECT * FROM v_stock_totals');
    }
}
