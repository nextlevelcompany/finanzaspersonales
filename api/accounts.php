<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

function ensure_accounts_schema(): void {
    $pdo = db();
    $pdo->exec("CREATE TABLE IF NOT EXISTS cuentas (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        usuario_id INT UNSIGNED NOT NULL,
        nombre VARCHAR(120) NOT NULL,
        color VARCHAR(20) NOT NULL DEFAULT '#21A67A',
        saldo_inicial DECIMAL(12,2) NOT NULL DEFAULT 0,
        activo TINYINT(1) NOT NULL DEFAULT 1,
        creado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_cuentas_usuario (usuario_id),
        CONSTRAINT fk_cuentas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    // Modificamos dinámicamente la tabla de transacciones para aceptar la cuenta
    if ($pdo->query("SHOW TABLES LIKE 'transacciones'")->fetch()) {
        $stmt = $pdo->query("SHOW COLUMNS FROM transacciones LIKE 'cuenta_id'");
        if (!$stmt->fetch()) {
            $pdo->exec("ALTER TABLE transacciones ADD COLUMN cuenta_id INT UNSIGNED NULL AFTER usuario_id");
            $pdo->exec("ALTER TABLE transacciones ADD INDEX idx_tx_cuenta (cuenta_id)");
        }
    }
}

try {
    ensure_accounts_schema();

    // Parche seguro para vincular la transacción a la cuenta desde el frontend
    if ($action === 'link_tx' && $method === 'POST') {
        $data = input_json();
        $txId = (int)($data['tx_id'] ?? 0);
        $cuentaId = (int)($data['cuenta_id'] ?? 0);
        if ($txId > 0 && $cuentaId > 0) {
            $stmtC = db()->prepare('SELECT id FROM cuentas WHERE id = ? AND usuario_id = ? AND activo = 1 LIMIT 1');
            $stmtC->execute([$cuentaId, $userId]);
            if ($stmtC->fetch()) {
                $stmt = db()->prepare('UPDATE transacciones SET cuenta_id = ? WHERE id = ? AND usuario_id = ?');
                $stmt->execute([$cuentaId, $txId, $userId]);
            }
        }
        json_response(['ok' => true]);
    }

    if ($action === 'balances' && $method === 'GET') {
        $stmt = db()->prepare("
            SELECT c.id, c.nombre, c.color, c.saldo_inicial,
            (c.saldo_inicial + 
             COALESCE((SELECT SUM(monto) FROM transacciones WHERE cuenta_id = c.id AND tipo = 'income' AND usuario_id = c.usuario_id), 0) -
             COALESCE((SELECT SUM(monto) FROM transacciones WHERE cuenta_id = c.id AND tipo = 'expense' AND usuario_id = c.usuario_id), 0)) AS saldo_actual
            FROM cuentas c
            WHERE c.usuario_id = ? AND c.activo = 1
            ORDER BY c.id ASC
        ");
        $stmt->execute([$userId]);
        json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST' || $method === 'PUT') {
        $id = (int)($_GET['id'] ?? 0);
        $data = input_json();
        $nombre = clean_text($data['nombre'] ?? '', 120);
        $color = clean_text($data['color'] ?? '#21A67A', 20);
        $saldo = (float)($data['saldo_inicial'] ?? 0);
        if ($nombre === '') json_response(['ok' => false, 'message' => 'El nombre de la cuenta es obligatorio.'], 422);

        if ($method === 'POST') {
            // Se inserta la cuenta con 0 porque el dinero real vivirá en la transacción generada
            $stmt = db()->prepare('INSERT INTO cuentas (usuario_id, nombre, color, saldo_inicial) VALUES (?, ?, ?, ?)');
            $stmt->execute([$userId, $nombre, $color, 0]);
            $cuentaId = (int)db()->lastInsertId();
            
            if ($saldo > 0) {
                $stmtTx = db()->prepare("INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha, cuenta_id) VALUES (?, 'income', 'Otros ingresos', 'Saldo inicial', ?, CURDATE(), ?)");
                $stmtTx->execute([$userId, $saldo, $cuentaId]);
            } elseif ($saldo < 0) {
                $stmtTx = db()->prepare("INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha, cuenta_id) VALUES (?, 'expense', 'Otros gastos', 'Saldo inicial (negativo)', ?, CURDATE(), ?)");
                $stmtTx->execute([$userId, abs($saldo), $cuentaId]);
            }
            json_response(['ok' => true, 'id' => $cuentaId], 201);
        } else {
            // Al editar la cuenta, ya no modificamos su saldo base, solo el nombre y color
            $stmt = db()->prepare('UPDATE cuentas SET nombre = ?, color = ? WHERE id = ? AND usuario_id = ?');
            $stmt->execute([$nombre, $color, $id, $userId]);
            json_response(['ok' => true]);
        }
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        $stmt = db()->prepare('UPDATE cuentas SET activo = 0 WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (Throwable $e) {
    log_error('accounts.php: ' . $e->getMessage());
    json_response(['ok' => false, 'message' => 'Error interno al procesar las cuentas.'], 500);
}