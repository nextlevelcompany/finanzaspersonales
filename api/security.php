<?php
require_once __DIR__ . '/db.php';

/* ==============================================================
   Headers HTTP de seguridad
   Se aplican a TODAS las respuestas del API.
   ============================================================== */

// Detectar HTTPS (incluyendo si hay un proxy reverso delante, ej. Cloudflare)
$isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

// X-Content-Type-Options: previene que el navegador adivine el tipo MIME
header('X-Content-Type-Options: nosniff');
// X-Frame-Options: previene que el sitio sea cargado en un <iframe> de otro dominio (clickjacking)
header('X-Frame-Options: DENY');
// Referrer-Policy: limita qué información se envía en el Referer al hacer clic en links externos
header('Referrer-Policy: strict-origin-when-cross-origin');
// Permissions-Policy: deshabilita APIs del navegador que no necesitamos
header('Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()');
// HSTS: forzar HTTPS (solo si ya estamos en HTTPS, para no romper sitios en desarrollo)
if ($isHttps) {
    header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}

/* ==============================================================
   Sesión
   ============================================================== */

if (defined('SESSION_NAME')) {
    session_name(SESSION_NAME);
}
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $isHttps,
    'httponly' => true,
    'samesite' => 'Lax',
]);
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

/* ==============================================================
   Logging de errores
   - Escribe a /api/logs/error.log
   - El cliente NUNCA recibe el mensaje real (solo "Error interno del servidor")
   - El log incluye fecha, IP, método, URL y el error
   ============================================================== */

function log_error(string $message): void {
    $logsDir = __DIR__ . '/logs';
    if (!is_dir($logsDir)) {
        // 0750: dueño puede leer/escribir/listar, grupo solo leer/listar, otros nada
        @mkdir($logsDir, 0750, true);
        // Triple seguro: crear .htaccess que bloquea acceso directo (por si el .htaccess de /api falla)
        @file_put_contents($logsDir . '/.htaccess', "Require all denied\n");
    }
    $logFile = $logsDir . '/error.log';
    $line = sprintf(
        "[%s] %s %s %s | %s\n",
        date('Y-m-d H:i:s'),
        $_SERVER['REMOTE_ADDR'] ?? '?',
        $_SERVER['REQUEST_METHOD'] ?? '?',
        $_SERVER['REQUEST_URI'] ?? '?',
        $message
    );
    @file_put_contents($logFile, $line, FILE_APPEND | LOCK_EX);
}

/* ==============================================================
   Helpers de respuesta y entrada
   ============================================================== */

function json_response($data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function input_json(): array {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw ?: '{}', true);
    return is_array($data) ? $data : [];
}

/* ==============================================================
   CSRF
   - Token rotativo en sesión
   - Verificación de Origin/Referer como defensa adicional
   ============================================================== */

function csrf_token(): string {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function require_csrf(): void {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    // 1. Token CSRF (clásico)
    $sent = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!$sent || !hash_equals(csrf_token(), $sent)) {
        json_response(['ok' => false, 'message' => 'Token de seguridad inválido. Actualiza la página e intenta nuevamente.'], 419);
    }
    // 2. Verificación de Origin/Referer (defensa en profundidad)
    require_same_origin();
}

function require_same_origin(): void {
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if (!$host) return; // si no hay host, no podemos verificar

    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $referer = $_SERVER['HTTP_REFERER'] ?? '';

    $check = function (string $url) use ($host) {
        if ($url === '') return null;
        $parsed = parse_url($url);
        if (!$parsed || empty($parsed['host'])) return false;

        $reqHost = explode(':', $parsed['host'])[0];
        $srvHost = explode(':', $host)[0];
        if ($reqHost === '127.0.0.1') $reqHost = 'localhost';
        if ($srvHost === '127.0.0.1') $srvHost = 'localhost';
        
        return strcasecmp($reqHost, $srvHost) === 0;
    };

    $originOk = $check($origin);
    $refererOk = $check($referer);

    // Si Origin existe y no coincide -> rechazar
    // Si Origin no existe pero Referer existe y no coincide -> rechazar
    // Si ninguno existe -> permitir (algunos clientes legítimos no envían ni Origin ni Referer)
    if ($originOk === false || ($originOk === null && $refererOk === false)) {
        json_response(['ok' => false, 'message' => 'Solicitud bloqueada por origen no autorizado.'], 403);
    }
}

/* ==============================================================
   Autenticación
   ============================================================== */

function require_auth(): int {
    if (empty($_SESSION['user_id'])) {
        json_response(['ok' => false, 'message' => 'Sesión no iniciada.'], 401);
    }
    return (int) $_SESSION['user_id'];
}

function current_user(): ?array {
    if (empty($_SESSION['user_id'])) {
        return null;
    }
    $stmt = db()->prepare('SELECT id, nombre, email, creado_en FROM usuarios WHERE id = ? AND activo = 1 LIMIT 1');
    $stmt->execute([(int) $_SESSION['user_id']]);
    $user = $stmt->fetch();
    return $user ?: null;
}

/* ==============================================================
   Validación de inputs
   ============================================================== */

function clean_text($value, int $max = 255): string {
    $text = trim((string)($value ?? ''));
    $text = preg_replace('/\s+/u', ' ', $text);
    return mb_substr($text, 0, $max, 'UTF-8');
}

function clean_date($value): string {
    $text = trim((string)($value ?? ''));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $text)) {
        json_response(['ok' => false, 'message' => 'Fecha inválida. Usa formato YYYY-MM-DD.'], 422);
    }
    return $text;
}

function positive_decimal($value, string $field): float {
    if (!is_numeric($value)) {
        json_response(['ok' => false, 'message' => "El campo {$field} debe ser numérico."], 422);
    }
    $n = round((float)$value, 2);
    if ($n <= 0) {
        json_response(['ok' => false, 'message' => "El campo {$field} debe ser mayor que cero."], 422);
    }
    return $n;
}

function non_negative_int($value, string $field): int {
    if (!is_numeric($value)) {
        json_response(['ok' => false, 'message' => "El campo {$field} debe ser numérico."], 422);
    }
    $n = (int)$value;
    if ($n < 0) {
        json_response(['ok' => false, 'message' => "El campo {$field} no puede ser negativo."], 422);
    }
    return $n;
}

function valid_type(string $type, array $allowed, string $field = 'tipo'): string {
    if (!in_array($type, $allowed, true)) {
        json_response(['ok' => false, 'message' => "Valor inválido para {$field}."], 422);
    }
    return $type;
}
