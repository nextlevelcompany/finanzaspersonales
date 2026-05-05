<?php
require_once __DIR__ . '/security.php';

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

/* ==============================================================
   Rate limiting de login
   - Bloquea tras 5 intentos fallidos en 15 minutos
   - Cuenta por IP y por email separadamente
   - Si tiene éxito, limpia los intentos previos de esa IP+email
   ============================================================== */

const LOGIN_MAX_ATTEMPTS = 5;          // Máximo de intentos fallidos
const LOGIN_WINDOW_MINUTES = 15;       // Ventana de tiempo (minutos)

function ensure_login_attempts_schema(): void {
    $pdo = db();
    $pdo->exec("CREATE TABLE IF NOT EXISTS intentos_login (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        ip VARCHAR(45) NOT NULL,
        email VARCHAR(160) NULL,
        exito TINYINT(1) NOT NULL DEFAULT 0,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_intentos_ip_fecha (ip, creado_en),
        INDEX idx_intentos_email_fecha (email, creado_en)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function client_ip(): string {
    // Soporte para proxies confiables (Cloudflare, etc.)
    foreach (['HTTP_CF_CONNECTING_IP', 'HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'REMOTE_ADDR'] as $key) {
        if (!empty($_SERVER[$key])) {
            // X-Forwarded-For puede ser una lista; tomar la primera
            $ip = explode(',', $_SERVER[$key])[0];
            $ip = trim($ip);
            if (filter_var($ip, FILTER_VALIDATE_IP)) {
                return $ip;
            }
        }
    }
    return '0.0.0.0';
}

function check_login_rate_limit(string $email): void {
    ensure_login_attempts_schema();
    $pdo = db();
    $ip = client_ip();
    $window = LOGIN_WINDOW_MINUTES;

    // Limpiar registros viejos (> 24 horas) para no acumular basura
    $pdo->exec("DELETE FROM intentos_login WHERE creado_en < DATE_SUB(NOW(), INTERVAL 1 DAY)");

    // Contar fallos recientes por IP
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM intentos_login
        WHERE ip = ? AND exito = 0
        AND creado_en > DATE_SUB(NOW(), INTERVAL ? MINUTE)");
    $stmt->execute([$ip, $window]);
    $byIp = (int)$stmt->fetchColumn();

    // Contar fallos recientes por email
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM intentos_login
        WHERE email = ? AND exito = 0
        AND creado_en > DATE_SUB(NOW(), INTERVAL ? MINUTE)");
    $stmt->execute([$email, $window]);
    $byEmail = (int)$stmt->fetchColumn();

    if ($byIp >= LOGIN_MAX_ATTEMPTS || $byEmail >= LOGIN_MAX_ATTEMPTS) {
        // Mensaje genérico para no revelar si bloquea por IP o email
        json_response([
            'ok' => false,
            'message' => 'Demasiados intentos fallidos. Por seguridad, espera ' . $window . ' minutos antes de volver a intentar.'
        ], 429);
    }
}

function record_login_attempt(string $email, bool $success): void {
    try {
        $stmt = db()->prepare('INSERT INTO intentos_login (ip, email, exito) VALUES (?, ?, ?)');
        $stmt->execute([client_ip(), $email, $success ? 1 : 0]);
        // Si fue exitoso, limpiar los intentos previos de esa combinación IP+email
        if ($success) {
            $stmt = db()->prepare('DELETE FROM intentos_login WHERE ip = ? AND email = ? AND exito = 0');
            $stmt->execute([client_ip(), $email]);
        }
    } catch (Throwable $e) {
        // No bloquear el flujo si el log de intentos falla
        log_error('record_login_attempt failed: ' . $e->getMessage());
    }
}

function seed_default_categories(int $userId): void {
    $defaults = [
        ['income', 'Salario', '💰'], ['income', 'Freelance', '💻'], ['income', 'Inversiones', '📈'], ['income', 'Ventas', '🛒'], ['income', 'Otros ingresos', '💵'],
        ['expense', 'Alimentación', '🍔'], ['expense', 'Transporte', '🚗'], ['expense', 'Vivienda', '🏠'], ['expense', 'Salud', '💊'], ['expense', 'Educación', '📚'],
        ['expense', 'Entretenimiento', '🎬'], ['expense', 'Servicios', '📱'], ['expense', 'Ropa', '👕'], ['expense', 'Otros gastos', '📦'],
    ];
    $stmt = db()->prepare('INSERT INTO categorias (usuario_id, tipo, nombre, icono) VALUES (?, ?, ?, ?)');
    foreach ($defaults as $cat) {
        $stmt->execute([$userId, $cat[0], $cat[1], $cat[2]]);
    }
}

try {
    if ($action === 'me') {
        $user = current_user();
        json_response(['ok' => true, 'user' => $user, 'csrf' => csrf_token()]);
    }

    if ($action === 'register' && $method === 'POST') {
        $data = input_json();
        $nombre = clean_text($data['nombre'] ?? '', 120);
        $email = strtolower(clean_text($data['email'] ?? '', 160));
        $password = (string)($data['password'] ?? '');

        if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa tu nombre.'], 422);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json_response(['ok' => false, 'message' => 'Ingresa un correo válido.'], 422);
        if (strlen($password) < 8) json_response(['ok' => false, 'message' => 'La contraseña debe tener al menos 8 caracteres.'], 422);

        $pdo = db();
        $stmt = $pdo->prepare('SELECT id FROM usuarios WHERE email = ? LIMIT 1');
        $stmt->execute([$email]);
        if ($stmt->fetch()) json_response(['ok' => false, 'message' => 'Ese correo ya está registrado.'], 409);

        $pdo->beginTransaction();
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare('INSERT INTO usuarios (nombre, email, password_hash) VALUES (?, ?, ?)');
        $stmt->execute([$nombre, $email, $hash]);
        $userId = (int)$pdo->lastInsertId();
        seed_default_categories($userId);
        $pdo->commit();

        session_regenerate_id(true);
        $_SESSION['user_id'] = $userId;
        unset($_SESSION['csrf_token']);
        json_response(['ok' => true, 'user' => ['id' => $userId, 'nombre' => $nombre, 'email' => $email], 'csrf' => csrf_token()], 201);
    }

    if ($action === 'login' && $method === 'POST') {
        $data = input_json();
        $email = strtolower(clean_text($data['email'] ?? '', 160));
        $password = (string)($data['password'] ?? '');

        // === Rate limiting: verificar antes de hacer cualquier consulta sensible ===
        check_login_rate_limit($email);

        $stmt = db()->prepare('SELECT id, nombre, email, password_hash FROM usuarios WHERE email = ? AND activo = 1 LIMIT 1');
        $stmt->execute([$email]);
        $user = $stmt->fetch();
        $passwordOk = $user && password_verify($password, $user['password_hash']);

        if (!$passwordOk) {
            // Registrar intento fallido (incluso si el email no existe — para no filtrar info)
            record_login_attempt($email, false);
            json_response(['ok' => false, 'message' => 'Correo o contraseña incorrectos.'], 401);
        }

        // Login exitoso: registrar y limpiar fallos previos
        record_login_attempt($email, true);

        session_regenerate_id(true);
        $_SESSION['user_id'] = (int)$user['id'];
        unset($_SESSION['csrf_token']);
        json_response(['ok' => true, 'user' => ['id' => (int)$user['id'], 'nombre' => $user['nombre'], 'email' => $user['email']], 'csrf' => csrf_token()]);
    }

    if ($action === 'update_profile' && $method === 'POST') {
        $userId = require_auth();
        require_csrf();
        $data = input_json();
        $nombre = clean_text($data['nombre'] ?? '', 120);
        $email = strtolower(clean_text($data['email'] ?? '', 160));
        $password = (string)($data['password'] ?? '');

        if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa tu nombre.'], 422);
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json_response(['ok' => false, 'message' => 'Correo inválido.'], 422);

        $pdo = db();
        $stmt = $pdo->prepare('SELECT id FROM usuarios WHERE email = ? AND id != ? LIMIT 1');
        $stmt->execute([$email, $userId]);
        if ($stmt->fetch()) json_response(['ok' => false, 'message' => 'El correo ya está en uso por otra cuenta.'], 409);

        if (strlen($password) > 0) {
            if (strlen($password) < 8) json_response(['ok' => false, 'message' => 'La contraseña debe tener al menos 8 caracteres.'], 422);
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare('UPDATE usuarios SET nombre = ?, email = ?, password_hash = ? WHERE id = ?');
            $stmt->execute([$nombre, $email, $hash, $userId]);
        } else {
            $stmt = $pdo->prepare('UPDATE usuarios SET nombre = ?, email = ? WHERE id = ?');
            $stmt->execute([$nombre, $email, $userId]);
        }
        json_response(['ok' => true]);
    }

    if ($action === 'logout' && $method === 'POST') {
        require_csrf();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'] ?? '', $params['secure'], $params['httponly']);
        }
        session_destroy();
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Acción no encontrada.'], 404);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('auth.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error interno del servidor.'], 500);
}
