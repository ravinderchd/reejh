<?php
declare(strict_types=1);

/**
 * Stock ledger operations. Every call must run inside Db::tx(); the material row is locked
 * (SELECT ... FOR UPDATE) so two people cannot use the same metres at the same time.
 */
final class Stock
{
    public const IN  = ['OPENING', 'PURCHASE', 'RETURN', 'ADJUST_IN'];
    public const OUT = ['USE', 'REMOVE', 'ADJUST_OUT'];
    public const ALL = ['OPENING', 'PURCHASE', 'RETURN', 'ADJUST_IN', 'USE', 'REMOVE', 'ADJUST_OUT', 'RESERVE', 'UNRESERVE'];

    public static function lock(int $materialId): array
    {
        $m = Db::one('SELECT id, kind, name, unit, deleted_at FROM materials WHERE id = ? FOR UPDATE', [$materialId]);
        if (!$m || $m['deleted_at']) Http::fail(404, 'Fabric / lace item not found');
        return $m;
    }

    public static function levels(int $materialId): array
    {
        return Db::one('SELECT available_stock, reserved_stock, free_stock FROM v_material_stock WHERE id = ?', [$materialId])
            ?? ['available_stock' => 0, 'reserved_stock' => 0, 'free_stock' => 0];
    }

    /** Post one ledger entry. Returns the transaction id. */
    public static function post(int $materialId, string $type, float $qty, array $opt = []): int
    {
        if (!in_array($type, self::ALL, true)) Http::fail(422, 'Unknown stock entry type');
        $qty = round($qty, 2);
        if ($qty <= 0) Http::fail(422, 'Quantity must be more than 0', ['fields' => ['qty']]);

        $m = self::lock($materialId);

        if ($type === 'RESERVE' || in_array($type, self::OUT, true)) {
            $lv    = self::levels($materialId);
            // Reservations and usage must not eat into stock already reserved for other orders.
            $basis = in_array($type, ['RESERVE', 'USE'], true) ? (float) $lv['free_stock'] : (float) $lv['available_stock'];
            $allowNegative = Db::setting('allow_negative_stock') === '1' && Auth::can('stock.adjust');
            if ($qty > $basis + 0.0001 && !$allowNegative) {
                $u = $m['unit'] === 'metre' ? 'm' : 'pcs';
                Http::fail(409, sprintf('Only %s %s of %s is free', rtrim(rtrim(number_format($basis, 2, '.', ''), '0'), '.'), $u, $m['name']),
                    ['code' => 'INSUFFICIENT_STOCK', 'free' => $basis]);
            }
        }
        if ($type === 'UNRESERVE') {
            $reserved = (float) self::levels($materialId)['reserved_stock'];
            $qty = min($qty, max(0, $reserved));
            if ($qty <= 0) return 0;
        }

        return Db::insert('stock_transactions', [
            'material_id'      => $materialId,
            'txn_type'         => $type,
            'qty'              => $qty,
            'txn_date'         => Http::date($opt['txn_date'] ?? null, 'txn_date') ?? date('Y-m-d'),
            'lead_id'          => $opt['lead_id'] ?? null,
            'lead_material_id' => $opt['lead_material_id'] ?? null,
            'supplier'         => $opt['supplier'] ?? null,
            'note'             => isset($opt['note']) ? mb_substr((string) $opt['note'], 0, 500) : null,
            'user_id'          => Auth::id(),
        ]);
    }

    // ---------- order ↔ stock helpers (lead_materials rows) ----------

    public static function useLeadMaterial(array $lm): void
    {
        if (!$lm['material_id'] || !in_array($lm['status'], ['reserved', 'planned'], true)) return;
        $o = ['lead_id' => $lm['lead_id'], 'lead_material_id' => $lm['id'], 'note' => 'Used for order'];
        if ($lm['status'] === 'reserved') self::post((int) $lm['material_id'], 'UNRESERVE', (float) $lm['qty'], $o);
        self::post((int) $lm['material_id'], 'USE', (float) $lm['qty'], $o);
        Db::update('lead_materials', ['status' => 'used'], 'id = ?', [$lm['id']]);
    }

    public static function releaseLeadMaterial(array $lm, string $why = 'Reservation released'): void
    {
        if ($lm['status'] !== 'reserved' || !$lm['material_id']) return;
        self::post((int) $lm['material_id'], 'UNRESERVE', (float) $lm['qty'],
            ['lead_id' => $lm['lead_id'], 'lead_material_id' => $lm['id'], 'note' => $why]);
        Db::update('lead_materials', ['status' => 'cancelled'], 'id = ?', [$lm['id']]);
    }

    public static function releaseAllForLead(int $leadId, string $why): void
    {
        foreach (Db::all("SELECT * FROM lead_materials WHERE lead_id = ? AND status = 'reserved'", [$leadId]) as $lm) {
            self::releaseLeadMaterial($lm, $why);
        }
    }
}
