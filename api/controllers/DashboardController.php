<?php
declare(strict_types=1);

final class DashboardController
{
    public static function index(): array
    {
        Auth::need('leads.view');
        $days = max(1, (int) Db::setting('delivery_alert_days', '3'));
        $mine = LeadAccess::sql('l.assigned_to');
        $open = "l.deleted_at IS NULL AND l.status NOT IN ('shipped','delivered','cancelled') AND $mine";

        $n = static fn(string $cond) => "COALESCE(SUM(CASE WHEN $cond THEN 1 ELSE 0 END),0)";
        $counts = Db::one("SELECT
                {$n('l.delivery_date = CURDATE()')} AS due_today,
                {$n('l.delivery_date BETWEEN CURDATE() AND ' . Db::addDays('CURDATE()', '6'))} AS due_week,
                {$n('l.delivery_date < CURDATE()')} AS overdue,
                {$n('l.delivery_date BETWEEN CURDATE() AND ' . Db::addDays('CURDATE()', '?'))} AS due_soon,
                {$n("l.status = 'enquiry'")} AS enquiries,
                COUNT(*) AS open_leads
              FROM leads l WHERE $open", [$days]);
        $counts = array_map('intval', $counts);

        $pipeline = Db::all("SELECT s.id, s.name, s.color, s.sort, COUNT(l.id) AS n
                               FROM stages s
                          LEFT JOIN leads l ON l.current_stage_id = s.id AND $open AND l.status <> 'enquiry'
                              WHERE s.is_active = 1 GROUP BY s.id ORDER BY s.sort");

        $upcoming = Db::all("SELECT id, lead_no, customer_name, category, collection, delivery_date, stage_name, status,
                                    " . Db::daysBetween('delivery_date', 'CURDATE()') . " AS days_to_delivery
                               FROM v_leads
                              WHERE status NOT IN ('shipped','delivered','cancelled') AND delivery_date IS NOT NULL AND " . LeadAccess::sql('assigned_to') . "
                              ORDER BY delivery_date, id LIMIT 8");

        $recent = Db::all("SELECT id, lead_no, customer_name, category, status, stage_name, created_at
                             FROM v_leads WHERE " . LeadAccess::sql('assigned_to') . " ORDER BY id DESC LIMIT 6");

        $stuck = AlertController::stuck(30, LeadAccess::onlyMine());
        $counts['stuck'] = count($stuck);
        $out = ['counts' => $counts, 'pipeline' => $pipeline, 'upcoming' => $upcoming, 'recent' => $recent, 'alert_days' => $days,
                'stuck' => array_map(static fn($r) => array_diff_key($r, ['alert_sent_at' => 1]), $stuck), 'stuck_hours' => AlertController::hours()];

        // orders completed (shipped / delivered): counts for everyone, money for the Owner
        $done = ['week' => 0, 'month' => 0, 'year' => 0];
        $starts = ['week' => FinanceController::periodStart('week', date('Y-m-d')), 'month' => date('Y-m-01'), 'year' => date('Y-01-01')];
        foreach (FinanceController::doneOrders(LeadAccess::onlyMine()) as $o) {
            foreach ($starts as $k => $from) if (substr((string) $o['done_at'], 0, 10) >= $from) $done[$k]++;
        }
        $out['done'] = $done;
        if (Auth::can('finance.view')) {
            $m = FinanceController::build('month', 6);
            $fy = FinanceController::build('fy', 1)['periods'][0];
            $cur = end($m['periods']);
            $out['finance'] = [
                'month' => $cur, 'fy' => ['label' => $fy['label'], 'received' => $fy['received'], 'done_n' => $fy['done_n'], 'done_value' => $fy['done_value']],
                'totals' => $m['totals'], 'months' => $m['periods'],
            ];
        }

        if (Auth::can('stock.view')) {
            $out['low_stock'] = Db::all('SELECT id, kind, name, color, unit, available_stock, free_stock, min_qty
                                           FROM v_low_stock ORDER BY (available_stock / NULLIF(min_qty,0)), name LIMIT 8');
            $out['low_stock_count'] = (int) Db::val('SELECT COUNT(*) FROM v_low_stock');
            $out['stock_totals'] = Db::all('SELECT * FROM v_stock_totals');
            $out['stock_today'] = Db::one("SELECT
                    COALESCE(SUM(CASE WHEN txn_type IN ('OPENING','PURCHASE','RETURN','ADJUST_IN') THEN qty END),0) AS qty_in,
                    COALESCE(SUM(CASE WHEN txn_type IN ('USE','REMOVE','ADJUST_OUT') THEN qty END),0) AS qty_out
                  FROM stock_transactions WHERE txn_date = CURDATE() AND voided_at IS NULL");
        }
        if (Auth::can('website.manage')) {
            // website enquiries not looked at yet (0 until the website tables exist)
            try { $out['new_enquiries'] = (int) Db::val("SELECT COUNT(*) FROM site_enquiries WHERE status = 'new'"); } catch (PDOException) { $out['new_enquiries'] = 0; }
        }
        return $out;
    }
}
