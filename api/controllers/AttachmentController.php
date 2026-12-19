<?php
declare(strict_types=1);

/** Reference photos / design files on a lead. Stored outside the public web folder and served only to signed-in users. */
final class AttachmentController
{
    private const TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'application/pdf' => 'pdf'];

    public static function upload(int $leadId): array
    {
        Auth::need('leads.update');
        $lead = Db::one('SELECT lead_no FROM leads WHERE id = ? AND deleted_at IS NULL', [$leadId]) ?? Http::fail(404, 'Lead not found');
        $f = $_FILES['file'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) Http::fail(422, 'Please choose a file to upload');
        $max = (int) Env::get('UPLOAD_MAX_MB', '8') * 1024 * 1024;
        if ($f['size'] > $max) Http::fail(422, 'File is too large (max ' . Env::get('UPLOAD_MAX_MB', '8') . ' MB)');

        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
        if (!isset(self::TYPES[$mime])) Http::fail(422, 'Only JPG, PNG, WEBP, GIF or PDF files are allowed');

        $dir = APP_ROOT . "/uploads/leads/$leadId";
        if (!is_dir($dir) && !mkdir($dir, 0775, true)) Http::fail(500, 'Upload folder is not writable');
        $name = bin2hex(random_bytes(12)) . '.' . self::TYPES[$mime];
        if (!move_uploaded_file($f['tmp_name'], "$dir/$name")) Http::fail(500, 'Could not save the file');

        $original = mb_substr(basename((string) $f['name']), 0, 255);
        $id = Db::insert('lead_attachments', [
            'lead_id' => $leadId, 'file_path' => "leads/$leadId/$name", 'original_name' => $original, 'mime' => $mime,
            'size_bytes' => (int) $f['size'], 'caption' => mb_substr(trim((string) ($_POST['caption'] ?? '')), 0, 255) ?: null,
            'uploaded_by' => Auth::id(),
        ]);
        Audit::log('lead', $leadId, 'update', "Added photo/file: $original");
        return Db::one('SELECT id, original_name, mime, size_bytes, caption, created_at FROM lead_attachments WHERE id = ?', [$id]);
    }

    public static function show(int $id): never
    {
        Auth::need('leads.view');
        $a = Db::one('SELECT a.* FROM lead_attachments a JOIN leads l ON l.id = a.lead_id WHERE a.id = ?', [$id]) ?? Http::fail(404, 'File not found');
        $path = realpath(APP_ROOT . '/uploads/' . $a['file_path']);
        $root = realpath(APP_ROOT . '/uploads');
        if (!$path || !$root || !str_starts_with($path, $root) || !is_file($path)) Http::fail(404, 'File not found');
        header('Content-Type: ' . $a['mime']);
        header('Content-Length: ' . filesize($path));
        header('Cache-Control: private, max-age=86400');
        header('Content-Disposition: inline; filename="' . str_replace('"', '', $a['original_name'] ?? 'file') . '"');
        readfile($path);
        exit;
    }

    public static function delete(int $id): array
    {
        Auth::need('leads.update');
        $a = Db::one('SELECT * FROM lead_attachments WHERE id = ?', [$id]) ?? Http::fail(404, 'File not found');
        Db::q('DELETE FROM lead_attachments WHERE id = ?', [$id]);
        @unlink(APP_ROOT . '/uploads/' . $a['file_path']);
        Audit::log('lead', (int) $a['lead_id'], 'update', "Removed photo/file: {$a['original_name']}");
        return ['deleted' => true];
    }
}
