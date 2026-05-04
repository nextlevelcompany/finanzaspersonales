<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function ensure_banks_schema(): void {
    $pdo = db();
    $pdo->exec("CREATE TABLE IF NOT EXISTS bancos (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT UNSIGNED NOT NULL,
        nombre VARCHAR(120) NOT NULL,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uk_bancos_usuario_nombre (usuario_id, nombre),
        INDEX idx_bancos_usuario (usuario_id),
        CONSTRAINT fk_bancos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $stmt = $pdo->query("SHOW COLUMNS FROM recurrentes LIKE 'banco_id'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE recurrentes ADD COLUMN banco_id INT UNSIGNED NULL AFTER categoria");
        $pdo->exec("ALTER TABLE recurrentes ADD INDEX idx_recurrentes_banco (usuario_id, banco_id)");
    }
}

function bank_payload(array $data): string {
    $nombre = clean_text($data['nombre'] ?? '', 120);
    if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa el nombre del banco.'], 422);
    return $nombre;
}

try {
    ensure_banks_schema();

    if ($method === 'GET') {
        $stmt = db()->prepare('SELECT id, nombre FROM bancos WHERE usuario_id = ? ORDER BY nombre');
        $stmt->execute([$userId]);
        json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST') {
        $nombre = bank_payload(input_json());
        $stmt = db()->prepare('INSERT INTO bancos (usuario_id, nombre) VALUES (?, ?)');
        $stmt->execute([$userId, $nombre]);
        json_response(['ok' => true, 'id' => (int)db()->lastInsertId(), 'nombre' => $nombre], 201);
    }

    if ($method === 'PUT') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $nombre = bank_payload(input_json());
        $stmt = db()->prepare('UPDATE bancos SET nombre = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$nombre, $id, $userId]);
        json_response(['ok' => true]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $stmt = db()->prepare('UPDATE recurrentes SET banco_id = NULL WHERE usuario_id = ? AND banco_id = ?');
        $stmt->execute([$userId, $id]);
        $stmt = db()->prepare('DELETE FROM bancos WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null) == 1062) {
        json_response(['ok' => false, 'message' => 'Ese banco ya existe.'], 409);
    }
    json_response(['ok' => false, 'message' => 'Error al procesar bancos.'], 500);
} catch (Throwable $e) {
    
    log_error('banks.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error inesperado al procesar bancos.'], 500);
}
