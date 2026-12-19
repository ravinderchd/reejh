<?php
declare(strict_types=1);

/** Writes to audit_log. Runs inside the caller's transaction, so a rolled-back change leaves no audit row. */
final class Audit
{
    public static function log(string $entity, ?int $entityId, string $action, ?string $summary = null, ?array $old = null, ?array $new = null): void
    {
        Db::insert('audit_log', [
            'user_id'    => Auth::id(),
            'entity'     => $entity,
            'entity_id'  => $entityId,
            'action'     => $action,
            'summary'    => $summary !== null ? mb_substr($summary, 0, 255) : null,
            'old_values' => $old ? json_encode($old, JSON_UNESCAPED_UNICODE) : null,
            'new_values' => $new ? json_encode($new, JSON_UNESCAPED_UNICODE) : null,
            'ip'         => Http::ip(),
            'user_agent' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255),
        ]);
    }

    /** Only the fields that actually changed. */
    public static function diff(array $old, array $new): array
    {
        $o = []; $n = [];
        foreach ($new as $k => $v) {
            if (!array_key_exists($k, $old)) continue;
            if ((string) ($old[$k] ?? '') !== (string) ($v ?? '')) { $o[$k] = $old[$k]; $n[$k] = $v; }
        }
        return [$o, $n];
    }
}
