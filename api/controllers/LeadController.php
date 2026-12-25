<?php
declare(strict_types=1);

final class LeadController
{
    private const FIELDS = ['customer_id', 'collection_id', 'category_id', 'custom_type', 'package_items', 'description',
        'enquiry_date', 'order_date', 'delivery_date', 'shipping_city', 'assigned_to', 'notes'];
    private const DATES = ['enquiry_date', 'order_date', 'delivery_date'];
    private const DESIGN = ['outfit_description', 'neck_design', 'sleeve_design', 'bottom_style', 'dupatta_details',
        'embroidery_details', 'lace_details', 'fabric_specs', 'stitching_instructions', 'additional_customization'];
    private const PIECES = ['shirt', 'bottom', 'dupatta', 'contrast', 'other'];
    private const OPEN = "('enquiry','confirmed','in_production','ready')";

    // =====================================================================
    // List / read
    // =====================================================================

    public static function list(): array
    {
        Auth::need('leads.view');
        [$page, $per, $offset] = Http::page(25);
        $days = max(1, (int) Db::setting('delivery_alert_days', '3'));
        $w = [LeadAccess::sql('v.assigned_to')]; $p = [];

        foreach (['stage' => 'v.stage_id', 'category' => 'v_cat_id', 'assigned' => 'v.assigned_to', 'customer' => 'v.customer_id'] as $q => $col) {
            $val = Http::query($q, '');
            if ($val !== '' && ctype_digit($val)) {
                if ($col === 'v_cat_id') { $w[] = 'l.category_id = ?'; } else { $w[] = "$col = ?"; }
                $p[] = (int) $val;
            } elseif ($q === 'assigned' && $val === 'none') {
                $w[] = 'v.assigned_to IS NULL';
            }
        }
        if (($c = Http::query('collection', '')) !== '') { $w[] = 'v.collection = ?'; $p[] = $c; }

        switch (Http::query('delivery', '')) {
            case 'today':   $w[] = 'v.delivery_date = CURDATE()'; break;
            case 'week':    $w[] = 'v.delivery_date BETWEEN CURDATE() AND ' . Db::addDays('CURDATE()', '6'); break;
            case 'overdue': $w[] = "v.delivery_date < CURDATE() AND v.status IN " . self::OPEN; break;
            case 'soon':    $w[] = 'v.delivery_date BETWEEN CURDATE() AND ' . Db::addDays('CURDATE()', '?'); $p[] = $days; break;
        }
        if ($from = Http::date(Http::query('from'), 'from')) { $w[] = 'v.delivery_date >= ?'; $p[] = $from; }
        if ($to = Http::date(Http::query('to'), 'to'))       { $w[] = 'v.delivery_date <= ?'; $p[] = $to; }

        if (($q = Http::query('q', '')) !== '') {
            $like = '%' . str_replace(['%', '_'], ['\%', '\_'], $q) . '%';
            $digits = preg_replace('/\D+/', '', $q);
            $w[] = '(v.lead_no LIKE ? OR v.customer_name LIKE ? OR v.customer_phone LIKE ? OR v.category LIKE ? OR v.custom_type LIKE ?)';
            array_push($p, $like, $like, $digits !== '' ? "%$digits%" : $like, $like, $like);
        }

        // money left on an order (Owner filters "Payment due" / "Closed")
        $money = Auth::can('leads.view_amount');
        $paidJoin = 'LEFT JOIN (SELECT lead_id, SUM(amount) AS paid FROM lead_payments GROUP BY lead_id) pp ON pp.lead_id = v.id';
        $dueCond = "l.closed_at IS NULL AND v.status <> 'cancelled' AND l.total_amount IS NOT NULL AND l.total_amount > COALESCE(pp.paid,0)";

        // chip counts: same filters, any status
        $base = "FROM v_leads v JOIN leads l ON l.id = v.id $paidJoin WHERE " . implode(' AND ', $w);
        $counts = array_column(Db::all("SELECT v.status, COUNT(*) AS n $base GROUP BY v.status", $p), 'n', 'status');
        $counts = array_map('intval', $counts);
        $counts['open'] = array_sum(array_intersect_key($counts, array_flip(['enquiry', 'confirmed', 'in_production', 'ready'])));
        $counts['all'] = array_sum(array_intersect_key($counts, array_flip(['enquiry', 'confirmed', 'in_production', 'ready', 'shipped', 'delivered', 'cancelled'])));
        if ($money) {
            $counts['closed'] = (int) Db::val("SELECT COUNT(*) $base AND l.closed_at IS NOT NULL", $p);
            $counts['due'] = (int) Db::val("SELECT COUNT(*) $base AND $dueCond", $p);
        }

        $status = Http::query('status', 'open');
        if (in_array($status, ['closed', 'due'], true) && !$money) Http::fail(403, 'Only the Owner can see payment filters');
        if ($status === 'open') $w[] = 'v.status IN ' . self::OPEN;
        elseif ($status === 'closed') $w[] = 'l.closed_at IS NOT NULL';
        elseif ($status === 'due') $w[] = $dueCond;
        elseif ($status !== 'all' && $status !== '') { $w[] = 'v.status = ?'; $p[] = $status; }

        $where = implode(' AND ', $w);
        $from = "FROM v_leads v JOIN leads l ON l.id = v.id $paidJoin WHERE $where";
        $total = (int) Db::val("SELECT COUNT(*) $from", $p);

        $sort = match (Http::query('sort', 'delivery')) {
            'newest' => 'v.id DESC',
            'lead'   => 'v.lead_no DESC',
            default  => 'v.delivery_date IS NULL, v.delivery_date, v.id DESC',
        };
        $extra = $money ? "l.total_amount, COALESCE(pp.paid,0) AS paid, l.closed_at," : '';
        $rows = Db::all("SELECT v.*, $extra CASE
                    WHEN v.status IN ('delivered','shipped','cancelled') OR v.delivery_date IS NULL THEN 'none'
                    WHEN v.delivery_date < CURDATE() THEN 'overdue'
                    WHEN v.delivery_date <= " . Db::addDays('CURDATE()', (string) $days) . " THEN 'due_soon'
                    ELSE 'ok' END AS delivery_flag
                $from ORDER BY $sort LIMIT $per OFFSET $offset", $p);

        if ($money) foreach ($rows as &$r) $r['balance'] = $r['total_amount'] === null ? null : round((float) $r['total_amount'] - (float) $r['paid'], 2);
        unset($r);
        return ['rows' => $rows, 'total' => $total, 'page' => $page, 'per' => $per, 'counts' => $counts];
    }

    public static function get(int $id): array
    {
        Auth::need('leads.view');
        $l = Db::one('SELECT l.*, c.name AS customer_name, c.phone AS customer_phone, c.alt_phone AS customer_alt_phone,
                             c.city AS customer_city, c.address AS customer_address,
                             co.code AS collection, co.name AS collection_name, pc.name AS category, pc.has_custom_type,
                             s.name AS stage_name, u.name AS assigned_name, cb.name AS created_by_name,
                             src.lead_no AS copied_from_lead_no,
                             ' . Db::daysBetween('l.delivery_date', 'CURDATE()') . ' AS days_to_delivery
                        FROM leads l
                        JOIN customers c ON c.id = l.customer_id
                        JOIN collections co ON co.id = l.collection_id
                        JOIN product_categories pc ON pc.id = l.category_id
                   LEFT JOIN stages s ON s.id = l.current_stage_id
                   LEFT JOIN users u ON u.id = l.assigned_to
                   LEFT JOIN users cb ON cb.id = l.created_by
                   LEFT JOIN leads src ON src.id = l.copied_from_lead_id
                       WHERE l.id = ?', [$id]) ?? Http::fail(404, 'Lead not found');
        if ($l['deleted_at'] && !Auth::can('records.restore')) Http::fail(404, 'Lead not found');
        LeadAccess::guard($l);
        if (Auth::can('leads.view_amount')) $l = FinanceController::attach($l);
        else unset($l['total_amount'], $l['closed_at'], $l['closed_by']);

        $l['stages'] = Db::all('SELECT ls.stage_id, s.code, s.name, s.sort, s.has_tracking, s.color, ls.status,
                                       ls.started_at, ls.completed_at, ls.tracking_no, ls.courier, ls.note, u.name AS updated_by_name, ls.updated_at,
                                       ls.verified_at, vu.name AS verified_by_name
                                  FROM lead_stages ls JOIN stages s ON s.id = ls.stage_id LEFT JOIN users u ON u.id = ls.updated_by
                             LEFT JOIN users vu ON vu.id = ls.verified_by
                                 WHERE ls.lead_id = ? ORDER BY s.sort', [$id]);
        $l['measurements'] = (object) array_column(Db::all('SELECT field_id, value FROM lead_measurements WHERE lead_id = ?', [$id]), 'value', 'field_id');
        $l['colors'] = Db::all('SELECT piece, color_name, color_code, description FROM lead_colors WHERE lead_id = ? ORDER BY sort, id', [$id]);
        $l['design'] = Db::one('SELECT ' . implode(',', self::DESIGN) . ' FROM lead_design WHERE lead_id = ?', [$id]) ?? (object) [];
        $l['materials'] = Db::all('SELECT lm.*, m.name AS material_name, m.color AS material_color, m.kind AS material_kind
                                     FROM lead_materials lm LEFT JOIN materials m ON m.id = lm.material_id
                                    WHERE lm.lead_id = ? ORDER BY lm.id', [$id]);
        $l['attachments'] = Db::all("SELECT id, original_name, mime, size_bytes, caption, kind, created_at FROM lead_attachments WHERE lead_id = ? ORDER BY CASE kind WHEN 'finished' THEN 0 WHEN 'design' THEN 1 WHEN 'fabric' THEN 2 WHEN 'lace' THEN 3 ELSE 4 END, id DESC", [$id]);
        $l['history'] = Db::all('SELECT a.action, a.summary, a.created_at, u.name AS user_name
                                   FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
                                  WHERE a.entity = ? AND a.entity_id = ? ORDER BY a.id DESC LIMIT 60', ['lead', $id]);
        $l['checks'] = Checks::items($id, $l);
        $l['can'] = [
            'update' => Auth::can('leads.update'), 'delete' => Auth::can('leads.delete'), 'reuse' => Auth::can('leads.reuse'),
            'stock'  => Auth::can('stock.use'), 'print' => Auth::can('leads.print'), 'assign' => Auth::can('leads.assign'),
        ];
        return $l;
    }

    // =====================================================================
    // Create / update
    // =====================================================================

    public static function create(): array
    {
        Auth::need('leads.create');
        $b = Http::body();
        $id = Db::tx(static function () use ($b) {
            $row = self::leadRow($b);
            $row['customer_id'] = self::resolveCustomer($b);
            // only Owner / Manager (leads.assign) choose the person; someone who only sees their own leads gets it themselves
            if (!Auth::can('leads.assign')) {
                if (($me = LeadAccess::onlyMine()) !== null) $row['assigned_to'] = $me; else unset($row['assigned_to']);
            }
            Http::required($row, ['collection_id', 'category_id']);
            self::validateRefs($row);
            $row['status'] = !empty($row['order_date']) ? 'confirmed' : 'enquiry';
            $row['enquiry_date'] ??= date('Y-m-d');
            $row['created_by'] = $row['updated_by'] = Auth::id();
            $id = Db::insert('leads', $row);
            self::saveChildren($id, $b);
            $adv = FinanceController::syncAdvance($id, $b);
            $no = Db::val('SELECT lead_no FROM leads WHERE id = ?', [$id]);
            Audit::log('lead', $id, 'create', "Created lead $no" . ($adv ? " · $adv received" : ''));
            return $id;
        });
        return self::get($id);
    }

    public static function update(int $id): array
    {
        Auth::need('leads.update');
        $b = Http::body();
        Db::tx(static function () use ($id, $b) {
            $old = self::lockLead($id);
            $row = self::leadRow($b);
            if (isset($b['customer']) || isset($b['customer_id'])) $row['customer_id'] = self::resolveCustomer($b);
            if (!Auth::can('leads.assign')) unset($row['assigned_to']);
            self::validateRefs($row + $old);
            if (!empty($row['order_date']) && $old['status'] === 'enquiry') $row['status'] = 'confirmed';
            $row['updated_by'] = Auth::id();
            Db::update('leads', $row, 'id = ?', [$id]);
            $changed = self::saveChildren($id, $b);
            if ($adv = FinanceController::syncAdvance($id, $b)) $changed[] = $adv;
            [$o, $n] = Audit::diff($old, $row);
            unset($o['updated_by'], $n['updated_by']);
            $parts = array_merge(array_map(static fn($k) => str_replace('_', ' ', $k), array_keys($n)), $changed);
            if ($parts) Audit::log('lead', $id, 'update', 'Updated ' . implode(', ', $parts), $o ?: null, $n ?: null);
        });
        return self::get($id);
    }

    public static function delete(int $id): array
    {
        Auth::need('leads.delete');
        Db::tx(static function () use ($id) {
            $l = self::lockLead($id);
            Stock::releaseAllForLead($id, "Lead {$l['lead_no']} deleted");
            Db::update('leads', ['deleted_at' => date('Y-m-d H:i:s'), 'updated_by' => Auth::id()], 'id = ?', [$id]);
            Audit::log('lead', $id, 'delete', "Deleted lead {$l['lead_no']}");
        });
        return ['deleted' => true];
    }

    public static function restore(int $id): array
    {
        Auth::need('records.restore');
        Db::tx(static function () use ($id) {
            $l = Db::one('SELECT lead_no FROM leads WHERE id = ? AND deleted_at IS NOT NULL', [$id]) ?? Http::fail(404, 'Deleted lead not found');
            Db::update('leads', ['deleted_at' => null, 'updated_by' => Auth::id()], 'id = ?', [$id]);
            Audit::log('lead', $id, 'restore', "Restored lead {$l['lead_no']}");
        });
        return self::get($id);
    }

    /** Copy an old order (measurements, colours, design) into a new editable lead. */
    public static function reuse(int $id): array
    {
        Auth::need('leads.reuse');
        $newId = Db::tx(static function () use ($id) {
            $src = Db::one('SELECT * FROM leads WHERE id = ? AND deleted_at IS NULL', [$id]) ?? Http::fail(404, 'Lead not found');
            LeadAccess::guard($src);
            $newId = Db::insert('leads', [
                'customer_id' => $src['customer_id'], 'collection_id' => $src['collection_id'], 'category_id' => $src['category_id'],
                'custom_type' => $src['custom_type'], 'package_items' => $src['package_items'], 'description' => $src['description'],
                'shipping_city' => $src['shipping_city'], 'assigned_to' => LeadAccess::onlyMine() ?? $src['assigned_to'],
                'enquiry_date' => date('Y-m-d'), 'status' => 'enquiry', 'copied_from_lead_id' => $id,
                'created_by' => Auth::id(), 'updated_by' => Auth::id(),
            ]);
            Db::q('INSERT INTO lead_measurements (lead_id, field_id, value, updated_by) SELECT ?, field_id, value, ? FROM lead_measurements WHERE lead_id = ?', [$newId, Auth::id(), $id]);
            Db::q('INSERT INTO lead_colors (lead_id, piece, color_name, color_code, description, sort) SELECT ?, piece, color_name, color_code, description, sort FROM lead_colors WHERE lead_id = ?', [$newId, $id]);
            $cols = implode(',', self::DESIGN);
            Db::q("INSERT INTO lead_design (lead_id, $cols, updated_by) SELECT ?, $cols, ? FROM lead_design WHERE lead_id = ?", [$newId, Auth::id(), $id]);
            $no = Db::val('SELECT lead_no FROM leads WHERE id = ?', [$newId]);
            Audit::log('lead', $newId, 'create', "Created lead $no from {$src['lead_no']}");
            return $newId;
        });
        return self::get($newId);
    }

    /** Manual status: confirmed / delivered / cancelled / back to enquiry. */
    public static function status(int $id): array
    {
        Auth::need('leads.update');
        $status = (string) (Http::body()['status'] ?? '');
        if (!in_array($status, ['enquiry', 'confirmed', 'delivered', 'cancelled', 'reopen'], true)) Http::fail(422, 'Unknown status');
        if ($status === 'cancelled') Auth::need('leads.delete');
        LeadAccess::guardId($id);
        // payment check first (read-only, before the lead is locked)
        $dueNote = ($status === 'delivered' && Db::val('SELECT status FROM leads WHERE id = ?', [$id]) !== 'delivered')
            ? (FinanceController::guardDue($id, Http::body(), 'mark it delivered') ?? '') : '';
        Db::tx(static function () use ($id, $status, $dueNote) {
            $l = self::lockLead($id);
            if ($status === 'cancelled') Stock::releaseAllForLead($id, "Lead {$l['lead_no']} cancelled");
            if ($status === 'reopen') {
                Db::update('leads', ['status' => 'confirmed', 'updated_by' => Auth::id()], 'id = ?', [$id]);
                self::recalc($id);
            } else {
                Db::update('leads', ['status' => $status, 'updated_by' => Auth::id()], 'id = ?', [$id]);
            }
            Audit::log('lead', $id, 'update', "Status changed to " . str_replace('_', ' ', $status === 'reopen' ? 'reopened' : $status) . $dueNote,
                ['status' => $l['status']], ['status' => $status]);
        });
        return self::get($id);
    }

    // =====================================================================
    // Production stages
    // =====================================================================

    public static function stage(int $id, int $stageId): array
    {
        Auth::need('leads.update');
        $b = Http::clean(Http::body());
        $status = (string) ($b['status'] ?? 'done');
        if (!in_array($status, ['pending', 'in_progress', 'done', 'skipped', 'undo'], true)) Http::fail(422, 'Unknown stage status');

        Db::tx(static function () use ($id, $stageId, $status, $b) {
            $l = self::lockLead($id);
            if (in_array($l['status'], ['cancelled', 'delivered'], true)) Http::fail(409, 'This order is ' . $l['status'] . '. Reopen it first.');
            $st = Db::one('SELECT ls.*, s.name, s.code, s.has_tracking FROM lead_stages ls JOIN stages s ON s.id = ls.stage_id
                            WHERE ls.lead_id = ? AND ls.stage_id = ?', [$id, $stageId]) ?? Http::fail(404, 'Stage not found');

            // Taking a completed / skipped stage back is an "undo" (owner by default)
            $wasClosed = in_array($st['status'], ['done', 'skipped'], true);
            if ($status === 'undo') {
                if (!$wasClosed) Http::fail(409, "\"{$st['name']}\" is not completed, nothing to undo");
                // marked done in one go → back to pending; worked on before → back to in progress
                $status = (!$st['started_at'] || $st['started_at'] === $st['completed_at']) ? 'pending' : 'in_progress';
            }
            $undo = $wasClosed && in_array($status, ['pending', 'in_progress'], true);
            if ($undo) Auth::need('leads.undo_stage');

            // Moving forward needs the "verified all comments / notes" tick, and every checklist item that this
            // stage (or an earlier one) needs; Final Check needs every item and "carefully checked every detail".
            $verified = null;
            if (in_array($status, ['done', 'skipped'], true) && !$wasClosed) {
                $lead = self::get($id);
                if (!empty($b['checks']) && is_array($b['checks'])) Checks::set($id, $lead['checks'], $b['checks'], true);
                $items = Checks::items($id, $lead);
                $final = $st['code'] === 'final_check';
                $sort = (int) Db::val('SELECT sort FROM stages WHERE id = ?', [$stageId]);
                $pending = $status === 'done' ? Checks::pendingFor($items, $sort, $final) : [];
                $missing = [];
                if (empty($b['verified'])) $missing[] = 'I have verified and checked all the comments / notes';
                if ($final && $status === 'done' && empty($b['final_verified'])) $missing[] = 'I have carefully checked every detail';
                if ($pending || $missing) {
                    $names = array_map(static fn($i) => $i['label'], $pending);
                    Http::fail(409, $pending
                        ? 'Tick these as checked first: ' . implode(', ', array_slice($names, 0, 6)) . (count($names) > 6 ? ' and ' . (count($names) - 6) . ' more' : '')
                        : 'Please tick “' . $missing[0] . '” first',
                        ['code' => 'CHECKS_PENDING', 'pending' => array_column($pending, 'key'), 'missing' => $missing]);
                }
                $verified = date('Y-m-d H:i:s');
            }

            $when = isset($b['date']) ? Http::date($b['date'], 'date') . ' ' . date('H:i:s') : date('Y-m-d H:i:s');
            $row = ['status' => $status, 'note' => $b['note'] ?? $st['note'], 'updated_by' => Auth::id()];
            if ($st['has_tracking']) {
                $row['tracking_no'] = $b['tracking_no'] ?? $st['tracking_no'];
                $row['courier'] = $b['courier'] ?? $st['courier'];
                if ($status === 'done' && !$row['tracking_no']) Http::fail(422, 'Please enter the tracking number', ['fields' => ['tracking_no']]);
            }
            if ($status === 'in_progress' || $status === 'done') $row['started_at'] = $st['started_at'] ?? $when;
            $row['completed_at'] = $status === 'done' ? $when : null;
            if ($status === 'pending') $row['started_at'] = null;
            if ($verified) { $row['verified_by'] = Auth::id(); $row['verified_at'] = $verified; }
            elseif ($undo) { $row['verified_by'] = null; $row['verified_at'] = null; }
            Db::update('lead_stages', $row, 'lead_id = ? AND stage_id = ?', [$id, $stageId]);

            // Reserved fabric/lace becomes "used" when the configured stage is completed
            if ($status === 'done' && $st['code'] === Db::setting('reserve_converts_at', 'fabric_selection')) {
                foreach (Db::all("SELECT * FROM lead_materials WHERE lead_id = ? AND status = 'reserved'", [$id]) as $lm) Stock::useLeadMaterial($lm);
            }
            self::recalc($id);
            $dueNote = '';
            if ($l['status'] !== 'shipped' && Db::val('SELECT status FROM leads WHERE id = ?', [$id]) === 'shipped') {
                $dueNote = FinanceController::guardDue($id, $b, 'ship it') ?? '';
            }
            $label = $undo ? 'undone (back to ' . str_replace('_', ' ', $status) . ')'
                : ['pending' => 'reset', 'in_progress' => 'started', 'done' => 'completed', 'skipped' => 'skipped'][$status];
            if ($verified) $label .= ' · notes verified' . ($st['code'] === 'final_check' && $status === 'done' ? ', every detail checked' : '');
            Audit::log('lead', $id, 'update', "Stage \"{$st['name']}\" $label" . (!empty($row['tracking_no']) && $status === 'done' ? " · tracking {$row['tracking_no']}" : '') . $dueNote);
        });
        return self::get($id);
    }

    /** Owner / Manager: give the lead to a tailor / staff member (or nobody). {assigned_to: id|null} */
    public static function assign(int $id): array
    {
        Auth::need('leads.assign');
        $to = Http::body()['assigned_to'] ?? null;
        $to = ($to === '' || $to === null) ? null : (int) $to;
        Db::tx(static function () use ($id, $to) {
            $l = self::lockLead($id);
            $name = null;
            if ($to !== null) {
                $name = Db::val('SELECT name FROM users WHERE id = ? AND is_active = 1 AND deleted_at IS NULL', [$to]);
                if (!$name) Http::fail(422, 'Person not found', ['fields' => ['assigned_to']]);
            }
            if ((int) ($l['assigned_to'] ?? 0) === (int) ($to ?? 0)) return;
            Db::update('leads', ['assigned_to' => $to, 'updated_by' => Auth::id()], 'id = ?', [$id]);
            Audit::log('lead', $id, 'update', $to ? "Assigned to $name" : 'No longer assigned to anyone', ['assigned_to' => $l['assigned_to']], ['assigned_to' => $to]);
        });
        return self::get($id);
    }

    /** Tick / untick "Checked" on notes, measurements and colours: {keys: [...], checked: true|false} (or {key}). */
    public static function checks(int $id): array
    {
        Auth::need('leads.update');
        $b = Http::body();
        $keys = isset($b['keys']) && is_array($b['keys']) ? $b['keys'] : (isset($b['key']) ? [$b['key']] : []);
        if (!$keys) Http::fail(422, 'Nothing to tick');
        $checked = !array_key_exists('checked', $b) || !empty($b['checked']);
        Db::tx(static function () use ($id, $keys, $checked) {
            $l = self::lockLead($id);
            if (in_array($l['status'], ['cancelled'], true)) Http::fail(409, 'This order is cancelled. Reopen it first.');
            $done = Checks::set($id, Checks::items($id, self::get($id)), $keys, $checked);
            if ($done) Audit::log('lead', $id, 'update', ($checked ? 'Checked: ' : 'Unticked: ') . implode(', ', $done));
        });
        $l = self::get($id);
        return ['checks' => $l['checks']];
    }

    /** Work out current stage + status from the stage rows. */
    private static function recalc(int $id): void
    {
        $l = Db::one('SELECT status FROM leads WHERE id = ?', [$id]);
        $rows = Db::all('SELECT ls.stage_id, ls.status, s.code FROM lead_stages ls JOIN stages s ON s.id = ls.stage_id
                          WHERE ls.lead_id = ? ORDER BY s.sort', [$id]);
        $current = null; $currentCode = null; $done = 0; $last = null;
        foreach ($rows as $r) {
            $last = $r['stage_id'];
            if (in_array($r['status'], ['done', 'skipped'], true)) { $done++; continue; }
            if ($current === null) { $current = $r['stage_id']; $currentCode = $r['code']; }
        }
        $status = $l['status'];
        if (!in_array($status, ['cancelled', 'delivered'], true)) {
            if ($done === 0)            $status = $status === 'enquiry' ? 'enquiry' : 'confirmed';
            elseif ($current === null)  $status = 'shipped';
            elseif ($currentCode === 'shipping') $status = 'ready';
            else                        $status = 'in_production';
        }
        Db::update('leads', ['current_stage_id' => $current ?? $last, 'status' => $status], 'id = ?', [$id]);
    }

    // =====================================================================
    // Fabric / lining / lace on the order
    // =====================================================================

    public static function addMaterial(int $id): array
    {
        $b = Http::clean(Http::body());
        $action = (string) ($b['action'] ?? 'plan');
        if (!in_array($action, ['plan', 'reserve', 'use'], true)) Http::fail(422, 'Unknown action');
        $materialId = isset($b['material_id']) ? (int) $b['material_id'] : null;
        Auth::need($materialId && $action !== 'plan' ? 'stock.use' : 'leads.update');
        if ($materialId) Auth::need('stock.view');

        Db::tx(static function () use ($id, $b, $action, $materialId) {
            $l = self::lockLead($id);
            $purpose = in_array($b['purpose'] ?? '', ['fabric', 'lining', 'lace'], true) ? $b['purpose'] : 'fabric';
            $piece = in_array($b['piece'] ?? '', ['overall', 'shirt', 'bottom', 'dupatta', 'other'], true) ? $b['piece'] : 'shirt';
            $qty = round((float) ($b['qty'] ?? 0), 2);
            $unit = 'metre'; $name = $b['description'] ?? null;
            if ($materialId) {
                $m = Stock::lock($materialId);
                $unit = $m['unit']; $name = $m['name'];
                if ($qty <= 0) Http::fail(422, 'Please enter the quantity', ['fields' => ['qty']]);
            } elseif (!$name) {
                Http::fail(422, 'Choose an item from stock or describe the fabric', ['fields' => ['description']]);
            } else {
                $unit = in_array($b['unit'] ?? '', ['metre', 'piece'], true) ? $b['unit'] : 'metre';
            }
            $lmId = Db::insert('lead_materials', [
                'lead_id' => $id, 'material_id' => $materialId, 'purpose' => $purpose, 'piece' => $piece,
                'description' => $b['description'] ?? null, 'qty' => max(0, $qty), 'unit' => $unit,
                'status' => $materialId ? ($action === 'reserve' ? 'reserved' : ($action === 'use' ? 'used' : 'planned')) : 'planned',
                'created_by' => Auth::id(),
            ]);
            if ($materialId && $action !== 'plan') {
                Stock::post($materialId, $action === 'reserve' ? 'RESERVE' : 'USE', $qty,
                    ['lead_id' => $id, 'lead_material_id' => $lmId, 'note' => "{$l['lead_no']} · $piece $purpose"]);
            }
            $verb = ['plan' => 'Added', 'reserve' => 'Reserved', 'use' => 'Used'][$action];
            Audit::log('lead', $id, 'update', "$verb $purpose: $name" . ($qty > 0 ? " · $qty " . ($unit === 'metre' ? 'm' : 'pcs') : ''));
        });
        return self::get($id);
    }

    public static function materialAction(int $id, int $lmId, string $action): array
    {
        if (!in_array($action, ['reserve', 'use', 'return', 'release', 'remove'], true)) Http::fail(404, 'Unknown action');
        Db::tx(static function () use ($id, $lmId, $action) {
            $l = self::lockLead($id);
            $lm = Db::one('SELECT lm.*, m.name FROM lead_materials lm LEFT JOIN materials m ON m.id = lm.material_id
                            WHERE lm.id = ? AND lm.lead_id = ? FOR UPDATE OF lm', [$lmId, $id]) ?? Http::fail(404, 'Item not found on this order');
            $label = $lm['name'] ?? $lm['description'];
            $note = ['lead_id' => $id, 'lead_material_id' => $lmId, 'note' => $l['lead_no']];

            switch ($action) {
                case 'reserve':
                    Auth::need('stock.use');
                    if ($lm['status'] !== 'planned' || !$lm['material_id']) Http::fail(409, 'Only planned stock items can be reserved');
                    Stock::post((int) $lm['material_id'], 'RESERVE', (float) $lm['qty'], $note);
                    Db::update('lead_materials', ['status' => 'reserved'], 'id = ?', [$lmId]);
                    break;
                case 'use':
                    Auth::need('stock.use');
                    if (!$lm['material_id'] || !in_array($lm['status'], ['planned', 'reserved'], true)) Http::fail(409, 'This item cannot be marked as used');
                    Stock::useLeadMaterial($lm);
                    break;
                case 'return':
                    Auth::need('stock.add');
                    if ($lm['status'] !== 'used' || !$lm['material_id']) Http::fail(409, 'Only used stock can be returned');
                    $qty = (float) (Http::body()['qty'] ?? $lm['qty']);
                    if ($qty <= 0 || $qty > (float) $lm['qty'] + 0.0001) Http::fail(422, 'Return quantity must be between 0 and ' . $lm['qty']);
                    Stock::post((int) $lm['material_id'], 'RETURN', $qty, $note + ['note' => "{$l['lead_no']} · returned"]);
                    if (abs($qty - (float) $lm['qty']) < 0.0001) Db::update('lead_materials', ['status' => 'returned'], 'id = ?', [$lmId]);
                    else Db::update('lead_materials', ['qty' => round((float) $lm['qty'] - $qty, 2)], 'id = ?', [$lmId]);
                    $label .= " · $qty";
                    break;
                case 'release':
                    Auth::need('stock.use');
                    Stock::releaseLeadMaterial($lm, "{$l['lead_no']} · released");
                    break;
                case 'remove':
                    Auth::need('leads.update');
                    if (in_array($lm['status'], ['reserved', 'used'], true)) Http::fail(409, 'Release or return this item before removing it');
                    Db::q('DELETE FROM lead_materials WHERE id = ?', [$lmId]);
                    break;
            }
            $verb = ['reserve' => 'Reserved', 'use' => 'Used', 'return' => 'Returned to stock', 'release' => 'Released reservation', 'remove' => 'Removed'][$action];
            Audit::log('lead', $id, 'update', "$verb: $label");
        });
        return self::get($id);
    }

    // =====================================================================
    // helpers
    // =====================================================================

    private static function lockLead(int $id): array
    {
        $l = Db::one('SELECT * FROM leads WHERE id = ? AND deleted_at IS NULL FOR UPDATE', [$id]) ?? Http::fail(404, 'Lead not found');
        LeadAccess::guard($l);
        return $l;
    }

    private static function leadRow(array $b): array
    {
        $row = Http::clean(Http::pick($b, self::FIELDS));
        unset($row['customer_id']);
        foreach (self::DATES as $d) if (array_key_exists($d, $row)) $row[$d] = Http::date($row[$d], $d);
        foreach (['collection_id', 'category_id', 'assigned_to'] as $k) if (array_key_exists($k, $row) && $row[$k] !== null) $row[$k] = (int) $row[$k];
        if (Auth::can('leads.view_amount') && array_key_exists('total_amount', $b)) {
            $row['total_amount'] = ($b['total_amount'] === '' || $b['total_amount'] === null) ? null : round((float) $b['total_amount'], 2);
        }
        if (!empty($row['delivery_date']) && !empty($row['order_date']) && $row['delivery_date'] < $row['order_date']) {
            Http::fail(422, 'Delivery date cannot be before the order date', ['fields' => ['delivery_date']]);
        }
        return $row;
    }

    private static function validateRefs(array $row): void
    {
        $cat = Db::one('SELECT collection_id, has_custom_type, name FROM product_categories WHERE id = ? AND deleted_at IS NULL', [(int) ($row['category_id'] ?? 0)])
            ?? Http::fail(422, 'Please choose a category', ['fields' => ['category_id']]);
        if ((int) $cat['collection_id'] !== (int) ($row['collection_id'] ?? 0)) Http::fail(422, 'Category does not belong to this collection', ['fields' => ['category_id']]);
        if ($cat['has_custom_type'] && empty($row['custom_type'])) Http::fail(422, "Please enter the type for \"{$cat['name']}\"", ['fields' => ['custom_type']]);
        if (!empty($row['assigned_to']) && !Db::val('SELECT id FROM users WHERE id = ? AND is_active = 1', [$row['assigned_to']])) {
            Http::fail(422, 'Assigned person not found', ['fields' => ['assigned_to']]);
        }
    }

    /** Existing customer id, or create from $b['customer'] (re-using the record if the phone already exists). */
    private static function resolveCustomer(array $b): int
    {
        if (!empty($b['customer_id'])) {
            $id = (int) $b['customer_id'];
            if (!Db::val('SELECT id FROM customers WHERE id = ? AND deleted_at IS NULL', [$id])) Http::fail(422, 'Customer not found', ['fields' => ['customer_id']]);
            return $id;
        }
        $c = is_array($b['customer'] ?? null) ? $b['customer'] : Http::fail(422, 'Please choose or add a customer', ['fields' => ['customer']]);
        $phone = CustomerController::normalizePhone($c['phone'] ?? null);
        if ($phone && ($existing = Db::val('SELECT id FROM customers WHERE phone = ? AND deleted_at IS NULL', [$phone]))) return (int) $existing;
        Auth::need('customers.create');
        return CustomerController::insert($c);
    }

    /** Measurements / colours / design. Returns names of the parts that changed (for the audit summary). */
    private static function saveChildren(int $id, array $b): array
    {
        $changed = [];
        if (isset($b['measurements']) && is_array($b['measurements'])) {
            $valid = array_flip(array_map('intval', Db::col('SELECT id FROM measurement_fields')));
            $before = array_column(Db::all('SELECT field_id, value FROM lead_measurements WHERE lead_id = ?', [$id]), 'value', 'field_id');
            foreach ($b['measurements'] as $fid => $val) {
                $fid = (int) $fid;
                if (!isset($valid[$fid])) continue;
                $val = is_string($val) ? trim($val) : (is_bool($val) ? ($val ? 'yes' : 'no') : (string) ($val ?? ''));
                if ($val === '') {
                    if (isset($before[$fid])) Db::q('DELETE FROM lead_measurements WHERE lead_id = ? AND field_id = ?', [$id, $fid]);
                } elseif (($before[$fid] ?? null) !== $val) {
                    Db::upsert('lead_measurements', ['lead_id' => $id, 'field_id' => $fid, 'value' => mb_substr($val, 0, 5000), 'updated_by' => Auth::id()],
                        ['lead_id', 'field_id'], ['value', 'updated_by']);
                } else continue;
                $changed['measurements'] = 'measurements';
            }
        }
        if (isset($b['colors']) && is_array($b['colors'])) {
            $before = json_encode(Db::all('SELECT piece, color_name, color_code, description FROM lead_colors WHERE lead_id = ? ORDER BY sort, id', [$id]));
            Db::q('DELETE FROM lead_colors WHERE lead_id = ?', [$id]);
            foreach (array_values($b['colors']) as $i => $c) {
                $c = Http::clean(Http::pick((array) $c, ['piece', 'color_name', 'color_code', 'description']));
                if (!in_array($c['piece'] ?? '', self::PIECES, true)) continue;
                if (empty($c['color_name']) && empty($c['color_code']) && empty($c['description'])) continue;
                Db::insert('lead_colors', $c + ['lead_id' => $id, 'sort' => $i]);
            }
            $after = json_encode(Db::all('SELECT piece, color_name, color_code, description FROM lead_colors WHERE lead_id = ? ORDER BY sort, id', [$id]));
            if ($before !== $after) $changed['colors'] = 'colours';
        }
        if (isset($b['design']) && is_array($b['design'])) {
            $d = Http::clean(Http::pick($b['design'], self::DESIGN));
            if ($d) {
                $before = Db::one('SELECT ' . implode(',', self::DESIGN) . ' FROM lead_design WHERE lead_id = ?', [$id]) ?? [];
                Db::upsert('lead_design', ['lead_id' => $id] + $d + ['updated_by' => Auth::id()], ['lead_id'], [...array_keys($d), 'updated_by']);
                [, $n] = Audit::diff(array_fill_keys(self::DESIGN, null) + $before, $d);
                if ($n) $changed['design'] = 'design';
            }
        }
        return array_values($changed);
    }
}
