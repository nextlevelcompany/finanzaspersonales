<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function ensure_credit_cards_schema(): void {
    $pdo = db();
    $pdo->exec("CREATE TABLE IF NOT EXISTS tarjetas_credito (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT UNSIGNED NOT NULL,
        nombre VARCHAR(120) NOT NULL,
        banco_nombre VARCHAR(120) NULL,
        ultimos4 VARCHAR(4) NULL,
        dia_pago TINYINT UNSIGNED NULL,
        limite_credito DECIMAL(12,2) NOT NULL DEFAULT 0,
        color VARCHAR(20) NOT NULL DEFAULT '#2F6BFF',
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_tarjetas_credito_usuario (usuario_id),
        CONSTRAINT fk_tarjetas_credito_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function normalize_card(array $data): array {
    $nombre = clean_text($data['nombre'] ?? '', 120);
    $banco = clean_text($data['banco_nombre'] ?? '', 120);
    $ultimos4 = preg_replace('/\D+/', '', (string)($data['ultimos4'] ?? ''));
    $ultimos4 = substr($ultimos4, 0, 4);
    $diaPago = isset($data['dia_pago']) && $data['dia_pago'] !== '' ? (int)$data['dia_pago'] : null;
    $limite = isset($data['limite_credito']) && $data['limite_credito'] !== '' ? round((float)$data['limite_credito'], 2) : 0;
    $color = clean_text($data['color'] ?? '#2F6BFF', 20);

    if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa el nombre de la tarjeta.'], 422);
    if ($diaPago !== null && ($diaPago < 1 || $diaPago > 28)) json_response(['ok' => false, 'message' => 'El día de pago debe estar entre 1 y 28.'], 422);
    if ($limite < 0) json_response(['ok' => false, 'message' => 'El límite de crédito no puede ser negativo.'], 422);
    if (!preg_match('/^#[0-9A-Fa-f]{6}$/', $color)) $color = '#2F6BFF';

    return [$nombre, $banco, $ultimos4, $diaPago, $limite, $color];
}

try {
    ensure_credit_cards_schema();

    if ($method === 'GET') {
        $stmt = db()->prepare('SELECT id, nombre, banco_nombre, ultimos4, dia_pago, limite_credito, color, activo, creado_en FROM tarjetas_credito WHERE usuario_id = ? AND activo = 1 ORDER BY id DESC');
        $stmt->execute([$userId]);
        json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST') {
        [$nombre, $banco, $ultimos4, $diaPago, $limite, $color] = normalize_card(input_json());
        $stmt = db()->prepare('INSERT INTO tarjetas_credito (usuario_id, nombre, banco_nombre, ultimos4, dia_pago, limite_credito, color) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$userId, $nombre, $banco, $ultimos4, $diaPago, $limite, $color]);
        json_response(['ok' => true, 'id' => (int)db()->lastInsertId()], 201);
    }

    if ($method === 'PUT') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        [$nombre, $banco, $ultimos4, $diaPago, $limite, $color] = normalize_card(input_json());
        $stmt = db()->prepare('UPDATE tarjetas_credito SET nombre = ?, banco_nombre = ?, ultimos4 = ?, dia_pago = ?, limite_credito = ?, color = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$nombre, $banco, $ultimos4, $diaPago, $limite, $color, $id, $userId]);
        json_response(['ok' => true]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $stmt = db()->prepare('UPDATE tarjetas_credito SET activo = 0 WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (Throwable $e) {
    
    log_error('credit_cards.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error al procesar tarjetas de crédito.'], 500);
}
