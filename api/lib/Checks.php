<?php
declare(strict_types=1);

/**
 * The "Checked" ticks on a lead: one per note / spec box, per measurement section and per colour.
 * Each item belongs to the production stage that needs it (Dye → colours, Stitching → measurements…);
 * a stage cannot be completed while an item of that stage or an earlier one is unticked, and Final Check
 * needs every item. The key carries a short hash of the text, so editing the text clears the tick.
 */
final class Checks
{
    public const DESIGN = [
        'outfit_description' => 'Outfit description', 'neck_design' => 'Neck design', 'sleeve_design' => 'Sleeve design',
        'bottom_style' => 'Bottom style', 'dupatta_details' => 'Dupatta details', 'embroidery_details' => 'Embroidery / hand work',
        'lace_details' => 'Lace details', 'fabric_specs' => 'Fabric specifications', 'stitching_instructions' => 'Stitching instructions',
        'additional_customization' => 'Additional customisation',
    ];
    /** which stage (by code) needs each item; anything not listed, or whose stage is missing, goes to Final Check */
    private const STAGE_OF = [
        'order.description' => 'fabric_selection', 'order.notes' => 'fabric_selection',
        'design.outfit_description' => 'fabric_selection', 'design.fabric_specs' => 'fabric_selection',
        'colour' => 'dye',
        'design.embroidery_details' => 'work',
        'design.lace_details' => 'lining_laces',
        'design.neck_design' => 'stitching', 'design.sleeve_design' => 'stitching', 'design.bottom_style' => 'stitching',
        'design.dupatta_details' => 'stitching', 'design.stitching_instructions' => 'stitching',
        'design.additional_customization' => 'stitching', 'meas' => 'stitching', 'mf' => 'stitching',
    ];
    private const SECTIONS = ['shirt' => 'Shirt measurements', 'bottom' => 'Bottom measurements', 'dupatta' => 'Dupatta measurements', 'other' => 'Other measurements'];
    private const PIECES = ['shirt' => 'Shirt', 'bottom' => 'Bottom', 'dupatta' => 'Dupatta', 'contrast' => 'Contrast', 'other' => 'Other'];

    private static function h(string $text): string { return substr(md5($text), 0, 10); }

    /**
     * Every checkable item of a lead (as get() builds it: description, notes, design, measurements, colors, stages).
     * @return list<array{key:string,group:string,label:string,text:string,stage_id:?int,stage:?string,sort:int,checked:bool,by:?string,at:?string}>
     */
    public static function items(int $leadId, array $l): array
    {
        $raw = [];
        foreach (['description' => 'Order description', 'notes' => 'Notes'] as $k => $label) {
            $t = trim((string) ($l[$k] ?? ''));
            if ($t !== '') $raw[] = ["order.$k:" . self::h($t), 'order', $label, $t, "order.$k", "order.$k"];
        }
        $design = (array) ($l['design'] ?? []);
        foreach (self::DESIGN as $k => $label) {
            $t = trim((string) ($design[$k] ?? ''));
            if ($t !== '') $raw[] = ["design.$k:" . self::h($t), 'design', $label, $t, "design.$k", "design.$k"];
        }
        $vals = (array) ($l['measurements'] ?? []);
        if ($vals) {
            $fields = Db::all('SELECT id, section, label, input_type, unit FROM measurement_fields ORDER BY section, sort, id');
            $bySec = [];
            foreach ($fields as $f) {
                $v = $vals[$f['id']] ?? $vals[(string) $f['id']] ?? null;
                if ($v === null || trim((string) $v) === '') continue;
                if ($f['input_type'] === 'longtext') {
                    $t = trim((string) $v);
                    $raw[] = ["mf.{$f['id']}:" . self::h($t), 'meas', $f['label'], $t, 'mf', "mf.{$f['id']}"];
                } else {
                    $bySec[$f['section']][] = $f['label'] . ': ' . trim((string) $v) . ($f['unit'] && $f['input_type'] === 'number' ? ' ' . $f['unit'] : '');
                }
            }
            foreach (self::SECTIONS as $sec => $label) {
                if (empty($bySec[$sec])) continue;
                $t = implode("\n", $bySec[$sec]);
                $raw[] = ["meas.$sec:" . self::h($t), 'meas', $label, $t, 'meas', "meas.$sec"];
            }
        }
        foreach (array_values((array) ($l['colors'] ?? [])) as $ci => $c) {
            $t = trim(implode(' · ', array_filter([(string) ($c['color_name'] ?? ''), (string) ($c['color_code'] ?? ''), (string) ($c['description'] ?? '')], 'strlen')));
            if ($t === '') continue;
            $piece = self::PIECES[$c['piece'] ?? 'other'] ?? 'Colour';
            $raw[] = ['colour:' . self::h(($c['piece'] ?? '') . '|' . $t), 'colour', "$piece colour", $t, 'colour', "colour.$ci"];
        }

        // stage that needs each item
        $stages = (array) ($l['stages'] ?? []);
        $byCode = []; foreach ($stages as $s) $byCode[$s['code']] = $s;
        $fallback = $byCode['final_check'] ?? null;
        if (!$fallback) foreach (array_reverse($stages) as $s) if (empty($s['has_tracking'])) { $fallback = $s; break; }
        $fallback ??= end($stages) ?: null;

        $ticks = [];
        foreach (Db::all('SELECT k.item_key, k.checked_at, u.name FROM lead_checks k LEFT JOIN users u ON u.id = k.checked_by WHERE k.lead_id = ?', [$leadId]) as $r) $ticks[$r['item_key']] = $r;

        $out = []; $seen = [];
        foreach ($raw as [$key, $group, $label, $text, $map, $ref]) {
            if (isset($seen[$key])) { $out[$seen[$key]]['refs'][] = $ref; continue; } // two identical colours share one tick
            $seen[$key] = count($out);
            $st = $byCode[self::STAGE_OF[$map] ?? ''] ?? $fallback;
            $t = $ticks[$key] ?? null;
            $out[] = [
                'key' => $key, 'refs' => [$ref], 'group' => $group, 'label' => $label, 'text' => mb_substr($text, 0, 400),
                'stage_id' => $st ? (int) $st['stage_id'] : null, 'stage' => $st['name'] ?? null, 'sort' => $st ? (int) $st['sort'] : 0,
                'checked' => $t !== null, 'by' => $t['name'] ?? null, 'at' => $t['checked_at'] ?? null,
            ];
        }
        return $out;
    }

    /** Tick / untick keys that are current items of the lead (unknown or out-of-date keys are ignored). */
    public static function set(int $leadId, array $items, array $keys, bool $checked): array
    {
        $valid = array_column($items, 'label', 'key');
        $done = [];
        foreach (array_unique(array_map('strval', $keys)) as $k) {
            if (!isset($valid[$k])) continue;
            if ($checked) {
                if (!Db::val('SELECT 1 FROM lead_checks WHERE lead_id = ? AND item_key = ?', [$leadId, $k])) {
                    Db::insert('lead_checks', ['lead_id' => $leadId, 'item_key' => $k, 'checked_by' => Auth::id(), 'checked_at' => date('Y-m-d H:i:s')]);
                    $done[] = $valid[$k];
                }
            } elseif (Db::q('DELETE FROM lead_checks WHERE lead_id = ? AND item_key = ?', [$leadId, $k])->rowCount()) {
                $done[] = $valid[$k];
            }
        }
        return $done;
    }

    /** Items that must be ticked before the stage with this sort order can be completed. */
    public static function pendingFor(array $items, int $sort, bool $all): array
    {
        return array_values(array_filter($items, static fn($i) => !$i['checked'] && ($all || $i['sort'] <= $sort)));
    }
}
