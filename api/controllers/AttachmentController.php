<?php
declare(strict_types=1);

/** Reference photos / design files on a lead. Kept private (uploads/ or a private Supabase bucket) and served only to signed-in users. */
final class AttachmentController
{
    /** design / fabric / lace = what the customer finalised; finished = the completed outfit; reference = anything else */
    public const KINDS = ['design' => 'Final design', 'fabric' => 'Final fabric', 'lace' => 'Final lace', 'finished' => 'Finished look', 'reference' => 'Reference'];
    private const COLS = 'id, original_name, mime, size_bytes, caption, kind, created_at';
    private const TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'application/pdf' => 'pdf'];

    public static function upload(int $leadId): array
    {
        Auth::need('leads.update');
        $lead = Db::one('SELECT lead_no, assigned_to FROM leads WHERE id = ? AND deleted_at IS NULL', [$leadId]) ?? Http::fail(404, 'Lead not found');
        LeadAccess::guard($lead);
        $f = $_FILES['file'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) Http::fail(422, 'Please choose a file to upload');
        $max = (int) Env::get('UPLOAD_MAX_MB', '8') * 1024 * 1024;
        if ($f['size'] > $max) Http::fail(422, 'File is too large (max ' . Env::get('UPLOAD_MAX_MB', '8') . ' MB)');

        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
        if (!isset(self::TYPES[$mime])) Http::fail(422, 'Only JPG, PNG, WEBP, GIF or PDF files are allowed');

        $name = bin2hex(random_bytes(12)) . '.' . self::TYPES[$mime];
        FileStore::put("leads/$leadId/$name", $f['tmp_name'], $mime);

        $kind = self::kind($_POST['kind'] ?? 'reference');
        $original = mb_substr(basename((string) $f['name']), 0, 255);
        $id = Db::insert('lead_attachments', [
            'lead_id' => $leadId, 'file_path' => "leads/$leadId/$name", 'original_name' => $original, 'mime' => $mime,
            'size_bytes' => (int) $f['size'], 'caption' => mb_substr(trim((string) ($_POST['caption'] ?? '')), 0, 255) ?: null,
            'kind' => $kind, 'uploaded_by' => Auth::id(),
        ]);
        Audit::log('lead', $leadId, 'update', 'Added ' . strtolower(self::KINDS[$kind]) . " photo: $original");
        return Db::one('SELECT ' . self::COLS . ' FROM lead_attachments WHERE id = ?', [$id]);
    }

    /** Change a photo's type (final design / fabric / reference) or caption. */
    public static function update(int $id): array
    {
        Auth::need('leads.update');
        $in = Http::body();
        $set = [];
        if (array_key_exists('kind', $in)) $set['kind'] = self::kind($in['kind']);
        if (array_key_exists('caption', $in)) $set['caption'] = mb_substr(trim((string) $in['caption']), 0, 255) ?: null;
        $a = Db::one('SELECT a.*, l.assigned_to FROM lead_attachments a JOIN leads l ON l.id = a.lead_id WHERE a.id = ? AND l.deleted_at IS NULL', [$id]) ?? Http::fail(404, 'File not found');
        LeadAccess::guard($a);
        unset($a['assigned_to']);
        if ($set) {
            Db::q('UPDATE lead_attachments SET ' . implode(', ', array_map(fn ($k) => "$k = ?", array_keys($set))) . ' WHERE id = ?', [...array_values($set), $id]);
            $what = isset($set['kind']) && $set['kind'] !== $a['kind'] ? 'marked as ' . strtolower(self::KINDS[$set['kind']]) : 'caption updated';
            Audit::log('lead', (int) $a['lead_id'], 'update', "Photo {$a['original_name']} $what");
        }
        return Db::one('SELECT ' . self::COLS . ' FROM lead_attachments WHERE id = ?', [$id]);
    }

    private static function kind(mixed $k): string
    {
        $k = strtolower(trim((string) $k)) ?: 'reference';
        if (!isset(self::KINDS[$k])) Http::fail(422, 'Photo type must be final design, fabric, lace, finished look or reference', ['fields' => ['kind']]);
        return $k;
    }

    public static function show(int $id): never
    {
        Auth::need('leads.view');
        $a = Db::one('SELECT a.*, l.assigned_to FROM lead_attachments a JOIN leads l ON l.id = a.lead_id WHERE a.id = ?', [$id]) ?? Http::fail(404, 'File not found');
        LeadAccess::guard($a);
        FileStore::send($a['file_path'], (string) $a['mime'], (string) ($a['original_name'] ?? 'file'));
    }

    public static function delete(int $id): array
    {
        Auth::need('leads.update');
        $a = Db::one('SELECT * FROM lead_attachments WHERE id = ?', [$id]) ?? Http::fail(404, 'File not found');
        LeadAccess::guardId((int) $a['lead_id']);
        Db::q('DELETE FROM lead_attachments WHERE id = ?', [$id]);
        FileStore::delete($a['file_path']);
        Audit::log('lead', (int) $a['lead_id'], 'update', "Removed photo/file: {$a['original_name']}");
        return ['deleted' => true];
    }
}
