<?php
declare(strict_types=1);

/**
 * Who sees which leads. With "leads.view_all" (Owner, Manager) a user sees every lead;
 * everyone else only sees the leads assigned to them (and the customers of those leads).
 */
final class LeadAccess
{
    /** null = sees every lead; otherwise the id of the user whose assigned leads are visible. */
    public static function onlyMine(): ?int
    {
        return Auth::can('leads.view_all') ? null : (Auth::id() ?? 0);
    }

    /** SQL condition that keeps only visible leads; $col is the assigned_to column of the query. */
    public static function sql(string $col = 'l.assigned_to'): string
    {
        $u = self::onlyMine();
        return $u === null ? '1=1' : "$col = " . (int) $u;
    }

    /** SQL condition that keeps only customers with at least one visible lead; $col is the customer id column. */
    public static function customerSql(string $col = 'c.id'): string
    {
        $u = self::onlyMine();
        return $u === null ? '1=1'
            : "EXISTS (SELECT 1 FROM leads xl WHERE xl.customer_id = $col AND xl.deleted_at IS NULL AND xl.assigned_to = " . (int) $u . ')';
    }

    /** 404 (not 403: do not reveal that it exists) when the lead row is not visible. */
    public static function guard(array $lead): void
    {
        $u = self::onlyMine();
        if ($u !== null && (int) ($lead['assigned_to'] ?? 0) !== $u) Http::fail(404, 'Lead not found');
    }

    public static function guardId(int $leadId): void
    {
        if (self::onlyMine() === null) return;
        self::guard(Db::one('SELECT assigned_to FROM leads WHERE id = ?', [$leadId]) ?? Http::fail(404, 'Lead not found'));
    }

    public static function guardCustomer(int $customerId): void
    {
        if (self::onlyMine() === null) return;
        if (!Db::val('SELECT 1 FROM customers c WHERE c.id = ? AND ' . self::customerSql('c.id'), [$customerId])) Http::fail(404, 'Customer not found');
    }
}
