<?php
declare(strict_types=1);

/**
 * Where uploaded files live.
 *  - Supabase Storage (private bucket) when SUPABASE_URL and SUPABASE_SERVICE_KEY are set: needed on Vercel,
 *    whose disk is wiped between requests.
 *  - Otherwise the local uploads/ folder (normal PHP hosting).
 * Paths look like "leads/12/ab34….jpg".
 */
final class FileStore
{
    public static function remote(): bool
    {
        return (string) Env::get('SUPABASE_URL', '') !== '' && (string) Env::get('SUPABASE_SERVICE_KEY', '') !== '';
    }

    private static function bucket(): string { return (string) Env::get('SUPABASE_BUCKET', 'attachments'); }

    private static function base(): string { return rtrim((string) Env::get('SUPABASE_URL'), '/') . '/storage/v1'; }

    public static function put(string $path, string $tmpFile, string $mime): void
    {
        if (!self::remote()) {
            $full = APP_ROOT . '/uploads/' . $path;
            if (!is_dir(dirname($full)) && !mkdir(dirname($full), 0775, true)) Http::fail(500, 'Upload folder is not writable');
            if (!move_uploaded_file($tmpFile, $full) && !rename($tmpFile, $full)) Http::fail(500, 'Could not save the file');
            return;
        }
        $body = (string) file_get_contents($tmpFile);
        $url = self::base() . '/object/' . self::bucket() . '/' . self::enc($path);
        [$status, $res] = self::call('POST', $url, $body, $mime);
        if ($status === 404 || ($status === 400 && str_contains($res, 'Bucket not found'))) {
            self::createBucket();
            [$status, $res] = self::call('POST', $url, $body, $mime);
        }
        if ($status < 200 || $status >= 300) {
            error_log("FileStore put $status: " . mb_substr($res, 0, 300));
            Http::fail(502, 'Could not save the file to storage. Please try again.');
        }
    }

    /** Local: stream the file and exit. Remote: redirect to a short-lived signed link. */
    public static function send(string $path, string $mime, string $name, bool $public = false): never
    {
        if (self::remote()) {
            [$status, $res] = self::call('POST', self::base() . '/object/sign/' . self::bucket() . '/' . self::enc($path), json_encode(['expiresIn' => 3600]), 'application/json');
            $signed = $status === 200 ? (json_decode($res, true)['signedURL'] ?? null) : null;
            if (!$signed) Http::fail(404, 'File not found');
            header($public ? 'Cache-Control: public, max-age=1800' : 'Cache-Control: private, no-store');
            header('Location: ' . self::base() . (str_starts_with($signed, '/') ? '' : '/') . $signed, true, 302);
            exit;
        }
        $full = realpath(APP_ROOT . '/uploads/' . $path);
        $root = realpath(APP_ROOT . '/uploads');
        if (!$full || !$root || !str_starts_with($full, $root) || !is_file($full)) Http::fail(404, 'File not found');
        header('Content-Type: ' . $mime);
        $size = (int) filesize($full);
        [$from, $to] = [0, $size - 1];
        header('Accept-Ranges: bytes');
        if (preg_match('/^bytes=(\d*)-(\d*)$/', (string) ($_SERVER['HTTP_RANGE'] ?? ''), $m) && ($m[1] !== '' || $m[2] !== '')) {
            if ($m[1] === '') $from = max(0, $size - (int) $m[2]);                 // the last N bytes
            else { $from = (int) $m[1]; if ($m[2] !== '') $to = min($size - 1, (int) $m[2]); }
            if ($from > $to || $from >= $size) { header("Content-Range: bytes */$size"); http_response_code(416); exit; }
            http_response_code(206);
            header("Content-Range: bytes $from-$to/$size");
        }
        header('Content-Length: ' . ($to - $from + 1));
        if ($public) header('Cache-Control: public, max-age=604800');   // website pictures: anyone may cache them
        else {
            header('Cache-Control: private, max-age=86400');
            header('Vary: Authorization');   // never reuse a signed-in copy for a request without sign-in
        }
        header('Content-Disposition: inline; filename="' . str_replace(['"', "\r", "\n"], '', $name) . '"');
        if ($from === 0 && $to === $size - 1) { readfile($full); exit; }
        $fh = fopen($full, 'rb');
        fseek($fh, $from);
        for ($left = $to - $from + 1; $left > 0 && !feof($fh); $left -= 65536) echo fread($fh, min(65536, $left));
        fclose($fh);
        exit;
    }

    public static function delete(string $path): void
    {
        if (!self::remote()) { @unlink(APP_ROOT . '/uploads/' . $path); return; }
        [$status, $res] = self::call('DELETE', self::base() . '/object/' . self::bucket() . '/' . self::enc($path));
        if ($status >= 300 && $status !== 404) error_log("FileStore delete $status: " . mb_substr($res, 0, 300));
    }

    /** For /api/health: where files go and whether the bucket answers (no secrets). */
    public static function status(): array
    {
        if (!self::remote()) return ['files' => 'uploads folder', 'writable' => is_writable(APP_ROOT . '/uploads')];
        [$st] = self::call('GET', self::base() . '/bucket/' . self::bucket());
        return ['files' => 'supabase storage', 'bucket' => self::bucket(),
                'bucket_ok' => $st === 200 ? true : ($st === 404 || $st === 400 ? 'not created yet (made on first upload)' : "error $st")];
    }

    private static function createBucket(): void
    {
        [$status, $res] = self::call('POST', self::base() . '/bucket', json_encode([
            'id' => self::bucket(), 'name' => self::bucket(), 'public' => false,
            'file_size_limit' => max((int) Env::get('UPLOAD_MAX_MB', '8'), (int) Env::get('VIDEO_MAX_MB', '100')) * 1024 * 1024,
            'allowed_mime_types' => ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'video/mp4', 'video/webm', 'video/quicktime'],
        ]), 'application/json');
        if (($status < 200 || $status >= 300) && !str_contains($res, 'already exists')) error_log("FileStore bucket $status: " . mb_substr($res, 0, 300));
    }

    private static function enc(string $path): string { return implode('/', array_map('rawurlencode', explode('/', $path))); }

    /** @return array{0:int,1:string} */
    private static function call(string $method, string $url, ?string $body = null, ?string $type = null): array
    {
        $key = (string) Env::get('SUPABASE_SERVICE_KEY');
        $headers = ["Authorization: Bearer $key", "apikey: $key"];
        if ($type) $headers[] = "Content-Type: $type";
        if ($method === 'POST' && str_contains($url, '/object/') && !str_contains($url, '/object/sign/')) $headers[] = 'x-upsert: false';
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 20, CURLOPT_CONNECTTIMEOUT => 5]);
            if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
            $res = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
            return [$status, is_string($res) ? $res : (string) curl_error($ch)];
        }
        $ctx = stream_context_create(['http' => ['method' => $method, 'header' => implode("\r\n", $headers), 'content' => $body ?? '',
            'ignore_errors' => true, 'timeout' => 20]]);
        $res = @file_get_contents($url, false, $ctx);
        $status = preg_match('#^HTTP/\S+\s+(\d+)#', $http_response_header[0] ?? '', $m) ? (int) $m[1] : 0;
        return [$status, (string) $res];
    }
}
