<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

function ensure_recurring_bank_schema(): void {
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
        CONSTRAINT fk_tarjetas_credito_usuario2 FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

    $stmt = $pdo->query("SHOW COLUMNS FROM recurrentes LIKE 'banco_id'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE recurrentes ADD COLUMN banco_id INT UNSIGNED NULL AFTER categoria");
        $pdo->exec("ALTER TABLE recurrentes ADD INDEX idx_recurrentes_banco (usuario_id, banco_id)");
    }
    $stmt = $pdo->query("SHOW COLUMNS FROM recurrentes LIKE 'tarjeta_id'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE recurrentes ADD COLUMN tarjeta_id INT UNSIGNED NULL AFTER banco_id");
        $pdo->exec("ALTER TABLE recurrentes ADD INDEX idx_recurrentes_tarjeta (usuario_id, tarjeta_id)");
    }
    
    if ($pdo->query("SHOW TABLES LIKE 'transacciones'")->fetch()) {
        $stmt = $pdo->query("SHOW COLUMNS FROM transacciones LIKE 'cuenta_id'");
        if (!$stmt->fetch()) {
            $pdo->exec("ALTER TABLE transacciones ADD COLUMN cuenta_id INT UNSIGNED NULL AFTER usuario_id");
            $pdo->exec("ALTER TABLE transacciones ADD INDEX idx_tx_cuenta (cuenta_id)");
        }
    }
}

function normalize_recurring(array $data, int $userId): array {
    $tipo = valid_type((string)($data['tipo'] ?? ''), ['loan', 'creditcard', 'subscription']);
    $nombre = clean_text($data['nombre'] ?? '', 120);
    $categoria = clean_text($data['categoria'] ?? '', 80);
    $nombreTarjeta = clean_text($data['nombre_tarjeta'] ?? '', 120);
    $notas = clean_text($data['notas'] ?? '', 250);
    $fechaInicio = clean_date($data['fecha_inicio'] ?? '');
    $bancoId = null;
    $tarjetaId = null;

    if ($tipo === 'loan') {
        $bancoId = (int)($data['banco_id'] ?? 0);
        if ($bancoId <= 0) json_response(['ok' => false, 'message' => 'Selecciona o crea un banco para el préstamo.'], 422);
        $stmt = db()->prepare('SELECT id FROM bancos WHERE id = ? AND usuario_id = ? LIMIT 1');
        $stmt->execute([$bancoId, $userId]);
        if (!$stmt->fetch()) json_response(['ok' => false, 'message' => 'Banco no válido para este usuario.'], 422);
    }

    if ($tipo === 'creditcard' && !empty($data['tarjeta_id'])) {
        $tarjetaId = (int)$data['tarjeta_id'];
        $stmt = db()->prepare('SELECT id, nombre, banco_nombre, ultimos4 FROM tarjetas_credito WHERE id = ? AND usuario_id = ? AND activo = 1 LIMIT 1');
        $stmt->execute([$tarjetaId, $userId]);
        $card = $stmt->fetch();
        if (!$card) json_response(['ok' => false, 'message' => 'Tarjeta de crédito no válida para este usuario.'], 422);
        if ($nombreTarjeta === '') {
            $last = !empty($card['ultimos4']) ? ' •••• ' . (string)$card['ultimos4'] : '';
            $bank = !empty($card['banco_nombre']) ? ' · ' . (string)$card['banco_nombre'] : '';
            $nombreTarjeta = (string)$card['nombre'] . $last . $bank;
        }
    }

    if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa el nombre del recurrente.'], 422);
    if ($categoria === '') json_response(['ok' => false, 'message' => 'Selecciona una categoría.'], 422);

    if ($tipo === 'subscription') {
        $montoTotal = 0;
        $cuotasTotal = 1200; // Simula "infinito" (100 años de cuotas)
        $cuotasPagadas = non_negative_int($data['cuotas_pagadas'] ?? 0, 'cuotas pagadas');
        $cuotaMensual = positive_decimal($data['cuota_mensual'] ?? null, 'cuota mensual');
    } else {
        $montoTotal = positive_decimal($data['monto_total'] ?? null, 'monto total');
        $cuotasTotal = non_negative_int($data['cuotas_total'] ?? null, 'cuotas totales');
        $cuotasPagadas = non_negative_int($data['cuotas_pagadas'] ?? 0, 'cuotas pagadas');
        if ($cuotasTotal <= 0) json_response(['ok' => false, 'message' => 'Las cuotas totales deben ser mayores que cero.'], 422);
        if ($cuotasPagadas > $cuotasTotal) $cuotasPagadas = $cuotasTotal;
        $cuotaMensual = isset($data['cuota_mensual']) && $data['cuota_mensual'] !== ''
            ? positive_decimal($data['cuota_mensual'], 'cuota mensual')
            : round($montoTotal / $cuotasTotal, 2);
    }

    return [$tipo, $nombre, $montoTotal, $cuotasTotal, $cuotasPagadas, $cuotaMensual, $fechaInicio, $categoria, $bancoId, $tarjetaId, $nombreTarjeta, $notas];
}

function recurring_icon(string $tipo): string {
    if ($tipo === 'creditcard') return 'Pago de tarjeta';
    if ($tipo === 'subscription') return 'Pago de suscripción';
    if ($tipo === 'loan') return 'Pago de préstamo';
    return 'Pago recurrente';
}

try {
    ensure_recurring_bank_schema();

    if ($method === 'GET') {
        $stmt = db()->prepare('SELECT r.id, r.tipo, r.nombre, r.monto_total, r.cuotas_total, r.cuotas_pagadas, r.cuota_mensual, r.fecha_inicio, r.categoria, r.banco_id, b.nombre AS banco_nombre, r.tarjeta_id, tc.nombre AS tarjeta_nombre, tc.banco_nombre AS tarjeta_banco, tc.ultimos4 AS tarjeta_ultimos4, r.nombre_tarjeta, r.notas, r.creado_en FROM recurrentes r LEFT JOIN bancos b ON b.id = r.banco_id AND b.usuario_id = r.usuario_id LEFT JOIN tarjetas_credito tc ON tc.id = r.tarjeta_id AND tc.usuario_id = r.usuario_id WHERE r.usuario_id = ? ORDER BY r.fecha_inicio DESC, r.id DESC');
        $stmt->execute([$userId]);
        json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST' && $action === 'pay') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);

        $pdo = db();
        $pdo->beginTransaction();

        $data = input_json();
        $cuentaId = (int)($data['cuenta_id'] ?? 0) > 0 ? (int)$data['cuenta_id'] : null;
        
        if ($cuentaId) {
            $stmtC = $pdo->prepare('SELECT id FROM cuentas WHERE id = ? AND usuario_id = ? AND activo = 1 LIMIT 1');
            $stmtC->execute([$cuentaId, $userId]);
            if (!$stmtC->fetch()) {
                $pdo->rollBack();
                json_response(['ok' => false, 'message' => 'Cuenta inválida o no te pertenece.'], 422);
            }
        }

        $stmt = $pdo->prepare('SELECT r.id, r.tipo, r.nombre, r.cuota_mensual, r.categoria, r.cuotas_pagadas, r.cuotas_total, b.nombre AS banco_nombre FROM recurrentes r LEFT JOIN bancos b ON b.id = r.banco_id AND b.usuario_id = r.usuario_id WHERE r.id = ? AND r.usuario_id = ? FOR UPDATE');
        $stmt->execute([$id, $userId]);
        $rec = $stmt->fetch();

        if (!$rec) {
            $pdo->rollBack();
            json_response(['ok' => false, 'message' => 'Recurrente no encontrado.'], 404);
        }

        $cuotasPagadas = (int)$rec['cuotas_pagadas'];
        $cuotasTotal = (int)$rec['cuotas_total'];
        if ($cuotasPagadas >= $cuotasTotal) {
            $pdo->rollBack();
            json_response(['ok' => false, 'message' => 'Este recurrente ya está pagado completamente.'], 422);
        }

        $nuevaCuotaPagada = $cuotasPagadas + 1;

        $stmt = $pdo->prepare('UPDATE recurrentes SET cuotas_pagadas = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$nuevaCuotaPagada, $id, $userId]);

        $bancoTxt = !empty($rec['banco_nombre']) ? ' - banco ' . (string)$rec['banco_nombre'] : '';
        $descripcion = recurring_icon((string)$rec['tipo']) . ': ' . (string)$rec['nombre'] . $bancoTxt . ' - cuota ' . $nuevaCuotaPagada . '/' . $cuotasTotal;
        $stmt = $pdo->prepare('INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha, cuenta_id) VALUES (?, ?, ?, ?, ?, CURDATE(), ?)');
        $stmt->execute([$userId, 'expense', (string)$rec['categoria'], $descripcion, (float)$rec['cuota_mensual'], $cuentaId]);

        $pdo->commit();
        json_response(['ok' => true, 'transaction_created' => true]);
    }

    if ($method === 'POST' && $action === 'unpay') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);

        $pdo = db();
        $pdo->beginTransaction();

        $stmt = $pdo->prepare('SELECT r.id, r.tipo, r.nombre, r.cuotas_pagadas, r.cuotas_total, b.nombre AS banco_nombre FROM recurrentes r LEFT JOIN bancos b ON b.id = r.banco_id AND b.usuario_id = r.usuario_id WHERE r.id = ? AND r.usuario_id = ? FOR UPDATE');
        $stmt->execute([$id, $userId]);
        $rec = $stmt->fetch();

        if (!$rec || $rec['cuotas_pagadas'] <= 0) {
            $pdo->rollBack();
            json_response(['ok' => false, 'message' => 'No hay cuotas para desmarcar.'], 422);
        }

        $cuotasPagadas = (int)$rec['cuotas_pagadas'];
        $cuotasTotal = (int)$rec['cuotas_total'];

        $bancoTxt = !empty($rec['banco_nombre']) ? ' - banco ' . (string)$rec['banco_nombre'] : '';
        $descripcion = recurring_icon((string)$rec['tipo']) . ': ' . (string)$rec['nombre'] . $bancoTxt . ' - cuota ' . $cuotasPagadas . '/' . $cuotasTotal;

        $stmt = $pdo->prepare('DELETE FROM transacciones WHERE usuario_id = ? AND tipo = ? AND descripcion = ? ORDER BY id DESC LIMIT 1');
        $stmt->execute([$userId, 'expense', $descripcion]);

        $stmt = $pdo->prepare('UPDATE recurrentes SET cuotas_pagadas = cuotas_pagadas - 1 WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);

        $pdo->commit();
        json_response(['ok' => true]);
    }

    if ($method === 'POST') {
        [$tipo, $nombre, $montoTotal, $cuotasTotal, $cuotasPagadas, $cuotaMensual, $fechaInicio, $categoria, $bancoId, $tarjetaId, $nombreTarjeta, $notas] = normalize_recurring(input_json(), $userId);
        $stmt = db()->prepare('INSERT INTO recurrentes (usuario_id, tipo, nombre, monto_total, cuotas_total, cuotas_pagadas, cuota_mensual, fecha_inicio, categoria, banco_id, tarjeta_id, nombre_tarjeta, notas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$userId, $tipo, $nombre, $montoTotal, $cuotasTotal, $cuotasPagadas, $cuotaMensual, $fechaInicio, $categoria, $bancoId, $tarjetaId, $nombreTarjeta, $notas]);
        json_response(['ok' => true, 'id' => (int)db()->lastInsertId()], 201);
    }

    if ($method === 'PUT') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        [$tipo, $nombre, $montoTotal, $cuotasTotal, $cuotasPagadas, $cuotaMensual, $fechaInicio, $categoria, $bancoId, $tarjetaId, $nombreTarjeta, $notas] = normalize_recurring(input_json(), $userId);
        $stmt = db()->prepare('UPDATE recurrentes SET tipo = ?, nombre = ?, monto_total = ?, cuotas_total = ?, cuotas_pagadas = ?, cuota_mensual = ?, fecha_inicio = ?, categoria = ?, banco_id = ?, tarjeta_id = ?, nombre_tarjeta = ?, notas = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$tipo, $nombre, $montoTotal, $cuotasTotal, $cuotasPagadas, $cuotaMensual, $fechaInicio, $categoria, $bancoId, $tarjetaId, $nombreTarjeta, $notas, $id, $userId]);
        json_response(['ok' => true]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $stmt = db()->prepare('DELETE FROM recurrentes WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    log_error('recurring.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error al procesar recurrentes.'], 500);
}
