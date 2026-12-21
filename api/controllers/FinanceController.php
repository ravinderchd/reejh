<?php
declare(strict_types=1);

/**
 * Payments & Finance (owner only by default).
 * - Payments on an order: advance (from the lead form), part and final payments, cash or online.
 * - Closing a lead after the final payment.
 * - Earnings summary for a period (grouped by day / month / year on the page).
 */
final class FinanceController
{
    public const METHODS = ['cash' => 'Cash', 'online' => 'Online', 'upi' => 'UPI', 'card' => 'Card', 'bank' => 'Bank transfer', 'other' => 'Other'];
    public const KINDS = ['advance' => 'Advance', 'part' => 'Part payment', 'final' => 'Final payment'];

    // =====================================================================
    // Used by LeadController::get
    // =====================================================================

    /** Adds payments, advance, paid and balance to a lead row (caller checks leads.view_amount). */
    public static function attach(array $l): array
    {
        $pays = Db::all('SELECT p.id, p.amount, p.kind, p.paid_on, p.method, p.reference, p.note, p.created_at, u.name AS user_name
                           FROM lead_payments p LEFT JOIN users u ON u.id = p.user_id
                          WHERE p.lead_id = ? ORDER BY p.paid_on, p.id', [(int) $l['id']]);
        $paid = 0.0; $advance = 0.0;
        foreach ($pays as $p) { $paid += (float) $p['amount']; if ($p['kind'] === 'advance') $advance += (float) $p['amount']; }
        $l['payments'] = $pays;
        $l['paid'] = round($paid, 2);
        $l['advance'] = round($advance, 2);
        $l['advance_method'] = ($a = array_values(array_filter($pays, static fn($p) => $p['kind'] === 'advance'))) ? self::simple($a[0]['method']) : null;
        $l['balance'] = $l['total_amount'] === null ? null : round((float) $l['total_amount'] - $paid, 2);
        $l['closed_by_name'] = $l['closed_by'] ? Db::val('SELECT name FROM users WHERE id = ?', [(int) $l['closed_by']]) : null;
        return $l;
    }

    /**
     * Payment check before shipping / delivery: stops while money is still due.
     * The Owner (sees amounts) may go ahead on purpose with allow_due; others are told to ask the Owner.
     */
    public static function guardDue(int $leadId, array $b, string $what): ?string
    {
        $total = Db::val('SELECT total_amount FROM leads WHERE id = ?', [$leadId]);
        if ($total === null) return null;
        $due = round((float) $total - (float) Db::val('SELECT COALESCE(SUM(amount),0) FROM lead_payments WHERE lead_id = ?', [$leadId]), 2);
        if ($due <= 0) return null;
        $owner = Auth::can('leads.view_amount');
        if ($owner && !empty($b['allow_due'])) return " · ₹" . number_format($due, 2) . " still due";
        if ($owner) Http::fail(409, "Payment is not clear: ₹" . number_format($due, 2) . " is still due. Collect it before you $what.",
            ['code' => 'PAYMENT_DUE', 'due' => $due]);
        Http::fail(409, "Payment for this order is not clear yet. Ask the Owner to record the payment before you $what.", ['code' => 'PAYMENT_DUE']);
    }

    /** Advance typed on the lead form: one "advance" payment row, kept in step with the form. */
    public static function syncAdvance(int $leadId, array $b): ?string
    {
        if (!Auth::can('leads.view_amount') || !array_key_exists('advance', $b)) return null;
        $amount = ($b['advance'] === '' || $b['advance'] === null) ? 0.0 : round((float) $b['advance'], 2);
        if ($amount < 0) Http::fail(422, 'Advance cannot be negative', ['fields' => ['advance']]);
        $method = self::method($b['advance_method'] ?? 'cash');
        $lead = Db::one('SELECT total_amount, order_date, closed_at FROM leads WHERE id = ?', [$leadId]);
        $row = Db::one("SELECT * FROM lead_payments WHERE lead_id = ? AND kind = 'advance' ORDER BY id LIMIT 1", [$leadId]);
        $other = (float) Db::val("SELECT COALESCE(SUM(amount),0) FROM lead_payments WHERE lead_id = ? AND id <> ?", [$leadId, (int) ($row['id'] ?? 0)]);
        if ($lead['total_amount'] !== null && $amount + $other > (float) $lead['total_amount'] + 0.001) {
            Http::fail(422, 'Advance is more than the order amount', ['fields' => ['advance']]);
        }
        if ($row && (float) $row['amount'] === $amount && $row['method'] === $method) return null;
        if ($lead['closed_at'] && ($row || $amount > 0)) Http::fail(409, 'Payments are closed for this lead. Reopen them first.', ['fields' => ['advance']]);

        if (!$row && $amount > 0) {
            Db::insert('lead_payments', ['lead_id' => $leadId, 'amount' => $amount, 'kind' => 'advance', 'method' => $method,
                'paid_on' => $lead['order_date'] ?: date('Y-m-d'), 'user_id' => Auth::id()]);
            return 'advance ' . self::money($amount) . ' (' . strtolower(self::METHODS[$method]) . ')';
        }
        if ($row && $amount <= 0) {
            Db::q('DELETE FROM lead_payments WHERE id = ?', [(int) $row['id']]);
            return 'advance removed';
        }
        if ($row) {
            Db::update('lead_payments', ['amount' => $amount, 'method' => $method], 'id = ?', [(int) $row['id']]);
            return 'advance ' . self::money($amount) . ' (' . strtolower(self::METHODS[$method]) . ')';
        }
        return null;
    }

    // =====================================================================
    // Payments on a lead
    // =====================================================================

    public static function addPayment(int $leadId): array
    {
        Auth::need('leads.view_amount');
        $b = Http::clean(Http::body());
        $amount = round((float) ($b['amount'] ?? 0), 2);
        if ($amount <= 0) Http::fail(422, 'Please enter the amount received', ['fields' => ['amount']]);
        $method = self::method($b['method'] ?? 'cash');
        $kind = (string) ($b['kind'] ?? 'part');
        if (!isset(self::KINDS[$kind])) Http::fail(422, 'Unknown payment type', ['fields' => ['kind']]);
        $on = Http::date($b['paid_on'] ?? null, 'paid_on') ?? date('Y-m-d');
        if ($on > date('Y-m-d')) Http::fail(422, 'Payment date cannot be in the future', ['fields' => ['paid_on']]);

        Db::tx(static function () use ($leadId, $b, $amount, $method, $kind, $on) {
            $l = self::lock($leadId);
            if ($l['closed_at']) Http::fail(409, 'Payments are closed for this lead. Reopen them first.');
            Db::insert('lead_payments', ['lead_id' => $leadId, 'amount' => $amount, 'kind' => $kind, 'method' => $method, 'paid_on' => $on,
                'reference' => isset($b['reference']) ? mb_substr((string) $b['reference'], 0, 100) : null,
                'note' => isset($b['note']) ? mb_substr((string) $b['note'], 0, 255) : null, 'user_id' => Auth::id()]);
            Audit::log('lead', $leadId, 'update', self::KINDS[$kind] . ' ' . self::money($amount) . ' received · ' . strtolower(self::METHODS[$method]) . ($on !== date('Y-m-d') ? ' · ' . $on : ''));
            if (!empty($b['close'])) self::doClose($l);
        });
        return LeadController::get($leadId);
    }

    public static function deletePayment(int $id): array
    {
        Auth::need('leads.view_amount');
        $p = Db::one('SELECT * FROM lead_payments WHERE id = ?', [$id]) ?? Http::fail(404, 'Payment not found');
        Db::tx(static function () use ($p) {
            $l = self::lock((int) $p['lead_id']);
            if ($l['closed_at']) Http::fail(409, 'Payments are closed for this lead. Reopen them first.');
            Db::q('DELETE FROM lead_payments WHERE id = ?', [(int) $p['id']]);
            Audit::log('lead', (int) $p['lead_id'], 'update', 'Payment removed: ' . (self::KINDS[$p['kind']] ?? 'payment') . ' ' . self::money((float) $p['amount']) . ' of ' . $p['paid_on'], $p, null);
        });
        return LeadController::get((int) $p['lead_id']);
    }

    /** Close the lead after the final payment (also marks it delivered), or reopen its payments. */
    public static function close(int $leadId): array
    {
        Auth::need('leads.view_amount');
        $closed = !empty(Http::body()['closed']);
        Db::tx(static function () use ($leadId, $closed) {
            $l = self::lock($leadId);
            if ($closed) {
                if ($l['closed_at']) Http::fail(409, 'This lead is already closed');
                self::doClose($l);
            } else {
                if (!$l['closed_at']) Http::fail(409, 'This lead is not closed');
                Db::update('leads', ['closed_at' => null, 'closed_by' => null], 'id = ?', [$leadId]);
                Audit::log('lead', $leadId, 'update', 'Payments reopened');
            }
        });
        return LeadController::get($leadId);
    }

    private static function doClose(array $l): void
    {
        if ($l['status'] === 'cancelled') Http::fail(409, 'This order is cancelled');
        $paid = (float) Db::val('SELECT COALESCE(SUM(amount),0) FROM lead_payments WHERE lead_id = ?', [(int) $l['id']]);
        $bal = $l['total_amount'] === null ? 0.0 : round((float) $l['total_amount'] - $paid, 2);
        $row = ['closed_at' => date('Y-m-d H:i:s'), 'closed_by' => Auth::id()];
        if ($l['status'] !== 'delivered') $row['status'] = 'delivered';
        Db::update('leads', $row, 'id = ?', [(int) $l['id']]);
        Audit::log('lead', (int) $l['id'], 'update', 'Lead closed · received ' . self::money($paid) . ($bal > 0 ? ' · ' . self::money($bal) . ' left unpaid' : ' · fully paid')
            . ($l['status'] !== 'delivered' ? ' · marked delivered' : ''));
    }

    // =====================================================================
    // Summary page
    // =====================================================================

    public static function summary(): array
    {
        Auth::need('finance.view');
        $from = Http::date(Http::query('from'), 'from') ?? date('Y-m-01');
        $to = Http::date(Http::query('to'), 'to') ?? date('Y-m-d');
        if ($to < $from) Http::fail(422, '"To" date is before "from" date');

        $payments = Db::all("SELECT p.id, p.lead_id, l.lead_no, c.name AS customer_name, p.amount, p.kind, p.paid_on, p.method, p.reference, p.note
                               FROM lead_payments p JOIN leads l ON l.id = p.lead_id JOIN customers c ON c.id = l.customer_id
                              WHERE l.deleted_at IS NULL AND p.paid_on BETWEEN ? AND ?
                              ORDER BY p.paid_on, p.id", [$from, $to]);
        foreach ($payments as &$p) $p['mode'] = self::simple($p['method']);
        unset($p);

        $booked = Db::one("SELECT COUNT(*) AS n, COALESCE(SUM(total_amount),0) AS total FROM leads
                            WHERE deleted_at IS NULL AND status <> 'cancelled' AND order_date BETWEEN ? AND ?", [$from, $to]);
        $bookedRows = Db::all("SELECT order_date, total_amount FROM leads
                                WHERE deleted_at IS NULL AND status <> 'cancelled' AND order_date BETWEEN ? AND ? AND total_amount IS NOT NULL", [$from, $to]);

        // all orders with money still to come (any date)
        $dues = Db::all("SELECT l.id, l.lead_no, l.status, l.order_date, l.delivery_date, c.name AS customer_name, l.total_amount,
                                COALESCE(pp.paid,0) AS paid
                           FROM leads l JOIN customers c ON c.id = l.customer_id
                      LEFT JOIN (SELECT lead_id, SUM(amount) AS paid FROM lead_payments GROUP BY lead_id) pp ON pp.lead_id = l.id
                          WHERE l.deleted_at IS NULL AND l.closed_at IS NULL AND l.status <> 'cancelled'
                            AND l.total_amount IS NOT NULL AND l.total_amount > COALESCE(pp.paid,0)
                          ORDER BY l.delivery_date IS NULL, l.delivery_date, l.id");
        foreach ($dues as &$d) $d['balance'] = round((float) $d['total_amount'] - (float) $d['paid'], 2);
        unset($d);

        $first = Db::val('SELECT MIN(paid_on) FROM lead_payments');
        return ['from' => $from, 'to' => $to, 'payments' => $payments, 'booked' => $booked, 'booked_rows' => $bookedRows,
                'dues' => $dues, 'first_date' => $first, 'business' => Db::setting('business_name', 'Reejh Closet')];
    }

    // =====================================================================
    // helpers
    // =====================================================================

    private static function lock(int $id): array
    {
        return Db::one('SELECT * FROM leads WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [$id]) ?? Http::fail(404, 'Lead not found');
    }

    private static function method(mixed $m): string
    {
        $m = strtolower((string) $m);
        if (!isset(self::METHODS[$m])) Http::fail(422, 'Choose cash or online', ['fields' => ['method', 'advance_method']]);
        return $m;
    }

    /** cash or online (UPI, card, bank count as online) */
    public static function simple(string $m): string { return $m === 'cash' ? 'cash' : 'online'; }

    private static function money(float $n): string { return '₹' . number_format($n, $n == floor($n) ? 0 : 2); }
}
