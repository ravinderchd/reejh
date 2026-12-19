<?php
declare(strict_types=1);

final class DashboardController
{
    public static function index(): array
    {
        Auth::need('leads.view');
        $days = max(1, (int) Db::setting('delivery_alert_days', '3'));
        $open = "l.deleted_at IS NULL AND l.status NOT IN ('shipped','delivered','cancelled')";

        $counts = Db::one("SELECT
                COALESCE(SUM(l.delivery_date = CURDATE()),0) AS due_today,
                COALESCE(SUM(l.delivery_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 6 DAY),0) AS due_week,
                COALESCE(SUM(l.delivery_date < CURDATE()),0) AS overdue,
                COALESCE(SUM(l.delivery_date BETWEEN CURDATE() AND CURDATE() + INTERVAL ? DAY),0) AS due_soon,
                COALESCE(SUM(l.status = 'enquiry'),0) AS enquiries,
                COUNT(*) AS open_leads
              FROM leads l WHERE $open", [$days]);
        $counts = array_map('intval', $counts);

        $pipeline = Db::all("SELECT s.id, s.name, s.color, s.sort, COUNT(l.id) AS n
                               FROM stages s
                          LEFT JOIN leads l ON l.current_stage_id = s.id AND $open AND l.status <> 'enquiry'
                              WHERE s.is_active = 1 GROUP BY s.id ORDER BY s.sort");

        $upcoming = Db::all("SELECT id, lead_no, customer_name, category, collection, delivery_date, stage_name, status,
                                    DATEDIFF(delivery_date, CURDATE()) AS days_to_delivery
                               FROM v_leads
                              WHERE status NOT IN ('shipped','delivered','cancelled') AND delivery_date IS NOT NULL
                              ORDER BY delivery_date, id LIMIT 8");

        $recent = Db::all("SELECT id, lead_no, customer_name, category, status, stage_name, created_at
                             FROM v_leads ORDER BY id DESC LIMIT 6");

        $out = ['counts' => $counts, 'pipeline' => $pipeline, 'upcoming' => $upcoming, 'recent' => $recent, 'alert_days' => $days];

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
        return $out;
    }
}
