<?php
declare(strict_types=1);

/**
 * Sends email through Resend (https://resend.com) — one HTTPS call, no SMTP.
 * Env: RESEND_API_KEY (required), ALERT_FROM (e.g. "Reejh Closet <alerts@reejhcloset.com>").
 * Until a domain is verified in Resend, the default sender onboarding@resend.dev
 * can only deliver to the email address of the Resend account itself.
 */
final class Mailer
{
    public static function ready(): bool { return (string) Env::get('RESEND_API_KEY', '') !== ''; }

    public static function from(): string
    {
        return (string) (Env::get('ALERT_FROM', '') ?: 'Reejh Closet <onboarding@resend.dev>');
    }

    /** @return array{ok:bool, error?:string, id?:string} */
    public static function send(array $to, string $subject, string $html, string $text = ''): array
    {
        $to = array_values(array_unique(array_filter(array_map('trim', $to), static fn($e) => filter_var($e, FILTER_VALIDATE_EMAIL))));
        if (!$to) return ['ok' => false, 'error' => 'No valid email address'];
        if (!self::ready()) return ['ok' => false, 'error' => 'Email is not set up (RESEND_API_KEY is missing)'];
        $payload = ['from' => self::from(), 'to' => $to, 'subject' => $subject, 'html' => $html];
        if ($text !== '') $payload['text'] = $text;
        $ch = curl_init((string) Env::get('RESEND_URL', 'https://api.resend.com/emails'));
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . Env::get('RESEND_API_KEY'), 'Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
        ]);
        $res = (string) curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        $j = json_decode($res, true) ?: [];
        if ($status >= 200 && $status < 300) return ['ok' => true, 'id' => (string) ($j['id'] ?? '')];
        error_log("Mailer $status: " . mb_substr($err ?: $res, 0, 300));
        return ['ok' => false, 'error' => (string) ($j['message'] ?? ($err ?: "Email service answered $status"))];
    }
}
