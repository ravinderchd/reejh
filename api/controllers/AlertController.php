<?php
declare(strict_types=1);

/**
 * "Stuck" leads: an order that has not moved to the next production step for N hours
 * (setting stage_alert_hours, default 24). Shown in the app bell and emailed to the Owner(s),
 * the extra addresses in Settings and the staff member the lead is assigned to.
 */
final class AlertController
{
    public static function hours(): int { return max(1, (int) Db::setting('stage_alert_hours', '24')); }

    /** Open orders whose last step movement is older than the alert window, oldest first. */
    public static function stuck(int $limit = 200, ?int $assignedTo = null): array
    {
        $cutoff = date('Y-m-d H:i:s', time() - self::hours() * 3600);
        $rows = Db::all("SELECT * FROM (
                SELECT v.id, v.lead_no, v.customer_name, v.category, v.stage_id, v.stage_name, v.status, v.assigned_to, v.assigned_name,
                       v.delivery_date, v.days_to_delivery, ls.alert_sent_at,
                       COALESCE(mv.last_move, GREATEST(v.created_at, COALESCE(v.order_date, v.created_at))) AS since
                  FROM v_leads v
                  JOIN lead_stages ls ON ls.lead_id = v.id AND ls.stage_id = v.stage_id
             LEFT JOIN (SELECT lead_id, MAX(COALESCE(completed_at, started_at, updated_at)) AS last_move
                          FROM lead_stages WHERE status <> 'pending' GROUP BY lead_id) mv ON mv.lead_id = v.id
                 WHERE v.status IN ('confirmed', 'in_production', 'ready')" . ($assignedTo !== null ? ' AND v.assigned_to = ' . $assignedTo : '') . "
            ) x WHERE x.since < ? ORDER BY x.since, x.id LIMIT " . max(1, $limit), [$cutoff]);
        $now = time();
        foreach ($rows as &$r) $r['hours'] = (int) floor(($now - strtotime((string) $r['since'])) / 3600);
        return $rows;
    }

    public static function waited(int $hours): string
    {
        if ($hours < 48) return "$hours hours";
        $d = intdiv($hours, 24);
        return "$d days";
    }

    // ------------------------------------------------------------------ scheduled email
    /**
     * GET /cron/alerts — called by Vercel Cron once a day (digest=1) or by any outside timer.
     * Without digest it only emails leads that became stuck since the last email, so calling it often never repeats.
     * Protected by CRON_SECRET (header "Authorization: Bearer …" as Vercel Cron sends it, or ?key=…).
     */
    public static function cron(): array
    {
        $secret = (string) Env::get('CRON_SECRET', '');
        if ($secret === '') Http::fail(503, 'Alerts are not set up: add CRON_SECRET in the environment');
        $given = Auth::bearer() ?? (string) ($_GET['key'] ?? '');
        if (!hash_equals($secret, $given)) Http::fail(401, 'Wrong or missing key');

        $digest = !empty($_GET['digest']);
        $stuck = self::stuck();
        $fresh = array_values(array_filter($stuck, static fn($r) => $r['alert_sent_at'] === null));
        $out = ['hours' => self::hours(), 'stuck' => count($stuck), 'new' => count($fresh), 'digest' => $digest, 'emails' => 0, 'errors' => []];
        if (!$stuck || (!$digest && !$fresh)) return $out + ['note' => 'Nothing to send'];
        if (!Mailer::ready()) return $out + ['note' => 'Email is not set up (RESEND_API_KEY missing)'];

        // who gets what: owners + extra addresses see every lead; staff see the leads assigned to them
        $all = array_merge(
            Db::col("SELECT u.email FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'owner' AND u.is_active = 1 AND u.email IS NOT NULL AND u.email <> ''"),
            preg_split('/[\s,;]+/', (string) Db::setting('alert_emails', ''), -1, PREG_SPLIT_NO_EMPTY)
        );
        $all = array_values(array_unique(array_map('strtolower', array_map('trim', $all))));
        $staff = [];
        foreach ($stuck as $r) if ($r['assigned_to']) $staff[(int) $r['assigned_to']][] = $r;
        $emails = $staff ? Db::all('SELECT id, LOWER(email) AS email FROM users WHERE is_active = 1 AND email IS NOT NULL AND email <> \'\' AND id IN (' . implode(',', array_map('intval', array_keys($staff))) . ')') : [];

        $sends = [];
        if ($all) $sends[] = [$all, $stuck];
        foreach ($emails as $e) if (!in_array($e['email'], $all, true)) $sends[] = [[$e['email']], $staff[(int) $e['id']]];
        if (!$sends) return $out + ['note' => 'No one to email: add an email to the Owner user or in Settings → Business & rules'];

        $sentLeads = [];
        foreach ($sends as [$to, $rows]) {
            $newOnes = array_filter($rows, static fn($r) => $r['alert_sent_at'] === null);
            if (!$digest && !$newOnes) continue;
            [$subject, $html, $text] = self::mail($rows, $digest);
            $res = Mailer::send($to, $subject, $html, $text);
            if ($res['ok']) { $out['emails']++; foreach ($rows as $r) $sentLeads[(int) $r['id']] = (int) $r['stage_id']; }
            else $out['errors'][] = $res['error'];
        }
        foreach ($sentLeads as $leadId => $stageId) {
            Db::q('UPDATE lead_stages SET alert_sent_at = ?, updated_at = updated_at WHERE lead_id = ? AND stage_id = ? AND alert_sent_at IS NULL', [date('Y-m-d H:i:s'), $leadId, $stageId]);
        }
        return $out;
    }

    /** POST /alerts/test — Owner checks the email setup from Settings. */
    public static function test(): array
    {
        Auth::need('settings.manage');
        $to = trim((string) (Http::body()['to'] ?? '')) ?: (string) (Auth::$user['email'] ?? '');
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) Http::fail(422, 'Enter an email address to send the test to', ['fields' => ['to']]);
        $stuck = self::stuck(20);
        [$subject, $html, $text] = self::mail($stuck, true, true);
        $res = Mailer::send([$to], $subject, $html, $text);
        if (!$res['ok']) Http::fail(502, 'Email not sent: ' . $res['error']);
        return ['sent_to' => $to, 'stuck' => count($stuck)];
    }

    // ------------------------------------------------------------------ email body
    private static function mail(array $rows, bool $digest, bool $test = false): array
    {
        $biz = (string) Db::setting('business_name', 'Reejh Closet');
        $base = 'https://' . ($_SERVER['HTTP_HOST'] ?? 'reejh.vercel.app');
        $h = self::hours();
        $n = count($rows);
        $subject = ($test ? '[Test] ' : '') . ($n
            ? "$n order" . ($n > 1 ? 's' : '') . " stuck for {$h}h+ — $biz"
            : "No stuck orders — $biz");
        $e = static fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
        $trs = ''; $text = '';
        foreach ($rows as $r) {
            $due = $r['delivery_date'] === null ? '—' : ((int) $r['days_to_delivery'] < 0 ? (-(int) $r['days_to_delivery']) . ' day(s) overdue'
                : ((int) $r['days_to_delivery'] === 0 ? 'today' : date('d M', strtotime((string) $r['delivery_date']))));
            $isNew = $r['alert_sent_at'] === null;
            $trs .= '<tr>'
                . '<td style="padding:8px 10px;border-bottom:1px solid #f0e4e7"><a href="' . $e("$base/#/leads/{$r['id']}") . '" style="color:#8E1838;font-weight:600;text-decoration:none">' . $e($r['lead_no']) . '</a>'
                . ($isNew && $digest ? ' <span style="background:#fdf1f1;color:#b3261e;font-size:11px;padding:1px 6px;border-radius:8px">new</span>' : '') . '</td>'
                . '<td style="padding:8px 10px;border-bottom:1px solid #f0e4e7">' . $e($r['customer_name']) . '<br><span style="color:#8a7a80;font-size:12px">' . $e($r['category']) . '</span></td>'
                . '<td style="padding:8px 10px;border-bottom:1px solid #f0e4e7">' . $e($r['stage_name']) . '</td>'
                . '<td style="padding:8px 10px;border-bottom:1px solid #f0e4e7;color:#b3261e;font-weight:600">' . $e(self::waited((int) $r['hours'])) . '</td>'
                . '<td style="padding:8px 10px;border-bottom:1px solid #f0e4e7">' . $e($r['assigned_name'] ?: '—') . '</td>'
                . '<td style="padding:8px 10px;border-bottom:1px solid #f0e4e7">' . $e($due) . '</td></tr>';
            $text .= "{$r['lead_no']} · {$r['customer_name']} · {$r['stage_name']} · waiting " . self::waited((int) $r['hours']) . " · delivery $due\n";
        }
        $intro = $n ? "These orders have not moved to the next step for more than <b>$h hours</b>:" : "Every open order has moved within the last $h hours.";
        $html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#3a2a30;max-width:720px">'
            . '<h2 style="font-family:Georgia,serif;color:#8E1838;font-weight:normal;margin:0 0 6px">' . $e($biz) . ' · step alerts</h2>'
            . ($test ? '<p style="background:#fff7e8;padding:8px 12px;border-radius:8px">This is a test email — the email setup works.</p>' : '')
            . "<p>$intro</p>"
            . ($n ? '<table style="border-collapse:collapse;width:100%;font-size:14px"><tr style="background:#f8eef1;text-align:left">'
                . '<th style="padding:8px 10px">Order</th><th style="padding:8px 10px">Customer</th><th style="padding:8px 10px">Step</th><th style="padding:8px 10px">Waiting</th><th style="padding:8px 10px">Assigned</th><th style="padding:8px 10px">Delivery</th></tr>'
                . $trs . '</table>' : '')
            . '<p style="margin-top:18px"><a href="' . $e("$base/#/leads") . '" style="background:#8E1838;color:#fff;padding:10px 18px;border-radius:20px;text-decoration:none">Open ' . $e($biz) . '</a></p>'
            . '<p style="color:#8a7a80;font-size:12px">You get this because you are the Owner, are listed in Settings → Business &amp; rules, or the order is assigned to you. Change the hours there.</p></div>';
        return [$subject, $html, strip_tags(str_replace('<br>', ' ', $intro)) . "\n\n" . $text . "\n$base/#/leads"];
    }
}
