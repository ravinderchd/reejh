<?php
declare(strict_types=1);

/** HS256 JSON Web Tokens. */
final class Jwt
{
    private static function b64(string $d): string { return rtrim(strtr(base64_encode($d), '+/', '-_'), '='); }
    private static function ub64(string $d): string { return (string) base64_decode(strtr($d, '-_', '+/')); }

    private static function secret(): string
    {
        $s = Env::get('JWT_SECRET');
        if (!$s || strlen($s) < 32) throw new RuntimeException('JWT_SECRET is missing or shorter than 32 characters');
        return $s;
    }

    public static function encode(array $payload): string
    {
        $h = self::b64(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $p = self::b64(json_encode($payload));
        $s = self::b64(hash_hmac('sha256', "$h.$p", self::secret(), true));
        return "$h.$p.$s";
    }

    public static function decode(string $token): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) return null;
        [$h, $p, $s] = $parts;
        $expected = self::b64(hash_hmac('sha256', "$h.$p", self::secret(), true));
        if (!hash_equals($expected, $s)) return null;
        $header = json_decode(self::ub64($h), true);
        if (($header['alg'] ?? '') !== 'HS256') return null;
        $data = json_decode(self::ub64($p), true);
        if (!is_array($data) || ($data['exp'] ?? 0) < time()) return null;
        return $data;
    }
}
