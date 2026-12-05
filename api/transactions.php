<?php
require_once __DIR__ . '/security.php' ;
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

function ensure_credit_purchase_schema(): void {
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
        CONSTRAINT fk_tarjetas_credito_usuario_tx FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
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
        $stmt = $pdo->query("SHOW COLUMNS FROM transacciones LIKE 'tarjeta_id'");
        if (!$stmt->fetch()) {
            $pdo->exec("ALTER TABLE transacciones ADD COLUMN tarjeta_id INT UNSIGNED NULL AFTER cuenta_id");
            $pdo->exec("ALTER TABLE transacciones ADD INDEX idx_tx_tarjeta (tarjeta_id)");
        }
    }
}

function next_month_date_php(string $date, ?int $day = null): string {
    $dt = DateTime::createFromFormat('Y-m-d', $date) ?: new DateTime();
    $dt->modify('+1 month');
    if ($day !== null && $day >= 1 && $day <= 28) {
        $dt->setDate((int)$dt->format('Y'), (int)$dt->format('m'), $day);
    }
    return $dt->format('Y-m-d');
}

try {
    ensure_credit_purchase_schema();

    if ($action === 'transfer' && $method === 'POST') {
        $data = input_json();
        $origen = (int)($data['cuenta_origen'] ?? 0);
        $destino = (int)($data['cuenta_destino'] ?? 0);
        $monto = positive_decimal($data['monto'] ?? null, 'monto');
        $fecha = clean_date($data['fecha'] ?? '');
        
        if ($origen === $destino || $origen <= 0 || $destino <= 0) json_response(['ok' => false, 'message' => 'Cuentas inválidas.'], 422);
        
        $pdo = db();
        $stmtCheck = $pdo->prepare('SELECT id FROM cuentas WHERE id IN (?, ?) AND usuario_id = ? AND activo = 1');
        $stmtCheck->execute([$origen, $destino, $userId]);
        if ($stmtCheck->rowCount() !== 2) {
            json_response(['ok' => false, 'message' => 'Una de las cuentas seleccionadas no es válida o no te pertenece.'], 422);
        }

        $pdo->beginTransaction();
        // Salida de origen
        $stmt1 = $pdo->prepare("INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha, cuenta_id) VALUES (?, 'expense', 'Transferencia', 'Dinero enviado', ?, ?, ?)");
        $stmt1->execute([$userId, $monto, $fecha, $origen]);
        // Ingreso en destino
        $stmt2 = $pdo->prepare("INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha, cuenta_id) VALUES (?, 'income', 'Transferencia', 'Dinero recibido', ?, ?, ?)");
        $stmt2->execute([$userId, $monto, $fecha, $destino]);
        $pdo->commit();
        json_response(['ok' => true]);
    }

    if ($method === 'GET') {
        $stmt = db()->prepare('SELECT id, tipo, categoria, descripcion, monto, fecha, creado_en, cuenta_id, tarjeta_id FROM transacciones WHERE usuario_id = ? ORDER BY fecha DESC, id DESC');
        $stmt->execute([$userId]);
        json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST') {
        $data = input_json();
        $tipo = valid_type((string)($data['tipo'] ?? ''), ['income', 'expense']);
        $categoria = clean_text($data['categoria'] ?? '', 80);
        $descripcion = clean_text($data['descripcion'] ?? '', 180);
        $monto = positive_decimal($data['monto'] ?? null, 'monto');
        $fecha = clean_date($data['fecha'] ?? '');
        if ($categoria === '') json_response(['ok' => false, 'message' => 'Selecciona una categoría.'], 422);

        $tarjetaIdToSave = null;
        $metodoPago = (string)($data['metodo_pago'] ?? 'cash');
        if ($tipo === 'expense' && $metodoPago === 'creditcard') {
            $tarjetaId = (int)($data['tarjeta_id'] ?? 0);
            if ($tarjetaId <= 0) json_response(['ok' => false, 'message' => 'Selecciona una tarjeta de crédito.'], 422);
            $stmt = db()->prepare('SELECT id, nombre, banco_nombre, ultimos4, dia_pago FROM tarjetas_credito WHERE id = ? AND usuario_id = ? AND activo = 1 LIMIT 1');
            $stmt->execute([$tarjetaId, $userId]);
            $card = $stmt->fetch();
            if (!$card) json_response(['ok' => false, 'message' => 'Tarjeta de crédito no válida.'], 422);

            $modo = (string)($data['tipo_pago_tarjeta'] ?? 'direct');
            $cuotasTotal = $modo === 'installments' ? non_negative_int($data['cuotas_tarjeta'] ?? 0, 'cuotas') : 1;
            if ($cuotasTotal <= 0) $cuotasTotal = 1;
            if ($modo === 'installments' && $cuotasTotal < 2) json_response(['ok' => false, 'message' => 'Para cuotas, indica al menos 2 cuotas.'], 422);
            $cuotaMensual = round($monto / $cuotasTotal, 2);
            $fechaPrimerPago = !empty($data['fecha_primer_pago']) ? clean_date($data['fecha_primer_pago']) : next_month_date_php($fecha, isset($card['dia_pago']) ? (int)$card['dia_pago'] : null);
            $last = !empty($card['ultimos4']) ? ' •••• ' . (string)$card['ultimos4'] : '';
            $bank = !empty($card['banco_nombre']) ? ' · ' . (string)$card['banco_nombre'] : '';
            $nombreTarjeta = (string)$card['nombre'] . $last . $bank;
            $nombreDeuda = $descripcion !== '' ? $descripcion : 'Compra con tarjeta';
            $notas = 'Compra programada con tarjeta. Fecha compra: ' . $fecha . '. Modalidad: ' . ($cuotasTotal === 1 ? 'pago directo' : $cuotasTotal . ' cuotas') . '.';

            $tarjetaIdToSave = $tarjetaId;
            $stmt = db()->prepare('INSERT INTO recurrentes (usuario_id, tipo, nombre, monto_total, cuotas_total, cuotas_pagadas, cuota_mensual, fecha_inicio, categoria, banco_id, tarjeta_id, nombre_tarjeta, notas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)');
            $stmt->execute([$userId, 'creditcard', $nombreDeuda, $monto, $cuotasTotal, 0, $cuotaMensual, $fechaPrimerPago, $categoria, $tarjetaId, $nombreTarjeta, $notas]);
            json_response(['ok' => true, 'scheduled_credit_card' => true, 'id' => (int)db()->lastInsertId()], 201);
        }

        $stmt = db()->prepare('INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha, tarjeta_id, cuenta_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$userId, $tipo, $categoria, $descripcion, $monto, $fecha, $tarjetaIdToSave, $cuentaIdToSave]);
        json_response(['ok' => true, 'id' => (int)db()->lastInsertId()], 201);
    }

    if ($method === 'PUT') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $data = input_json();
        $tipo = valid_type((string)($data['tipo'] ?? ''), ['income', 'expense']);
        $categoria = clean_text($data['categoria'] ?? '', 80);
        $descripcion = clean_text($data['descripcion'] ?? '', 180);
        $monto = positive_decimal($data['monto'] ?? null, 'monto');
        $fecha = clean_date($data['fecha'] ?? '');
        if ($categoria === '') json_response(['ok' => false, 'message' => 'Selecciona una categoría.'], 422);

        $cuentaIdToSave = (int)($data['cuenta_id'] ?? 0) > 0 ? (int)$data['cuenta_id'] : null;
        if ($cuentaIdToSave) {
            $stmtC = db()->prepare('SELECT id FROM cuentas WHERE id = ? AND usuario_id = ? AND activo = 1 LIMIT 1');
            $stmtC->execute([$cuentaIdToSave, $userId]);
            if (!$stmtC->fetch()) json_response(['ok' => false, 'message' => 'Cuenta inválida.'], 422);
        }

        $stmt = db()->prepare('UPDATE transacciones SET tipo = ?, categoria = ?, descripcion = ?, monto = ?, fecha = ?, cuenta_id = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$tipo, $categoria, $descripcion, $monto, $fecha, $cuentaIdToSave, $id, $userId]);
        json_response(['ok' => true]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        
        $stmtTx = db()->prepare('SELECT tipo, categoria, monto, fecha FROM transacciones WHERE id = ? AND usuario_id = ?');
        $stmtTx->execute([$id, $userId]);
        $tx = $stmtTx->fetch();
        
        if ($tx && $tx['categoria'] === 'Transferencia') {
            $oppType = $tx['tipo'] === 'income' ? 'expense' : 'income';
            $stmtDelOpp = db()->prepare('DELETE FROM transacciones WHERE usuario_id = ? AND tipo = ? AND categoria = ? AND monto = ? AND fecha = ? ORDER BY id DESC LIMIT 1');
            $stmtDelOpp->execute([$userId, $oppType, 'Transferencia', $tx['monto'], $tx['fecha']]);
        }

        $stmt = db()->prepare('DELETE FROM transacciones WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (Throwable $e) {
    
    log_error('transactions.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error al procesar transacciones.'], 500);
}
