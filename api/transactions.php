<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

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
    if ($method === 'GET') {
        $stmt = db()->prepare('SELECT id, tipo, categoria, descripcion, monto, fecha, creado_en FROM transacciones WHERE usuario_id = ? ORDER BY fecha DESC, id DESC');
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

            $stmt = db()->prepare('INSERT INTO recurrentes (usuario_id, tipo, nombre, monto_total, cuotas_total, cuotas_pagadas, cuota_mensual, fecha_inicio, categoria, banco_id, tarjeta_id, nombre_tarjeta, notas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)');
            $stmt->execute([$userId, 'creditcard', $nombreDeuda, $monto, $cuotasTotal, 0, $cuotaMensual, $fechaPrimerPago, $categoria, $tarjetaId, $nombreTarjeta, $notas]);
            json_response(['ok' => true, 'scheduled_credit_card' => true, 'id' => (int)db()->lastInsertId()], 201);
        }

        $stmt = db()->prepare('INSERT INTO transacciones (usuario_id, tipo, categoria, descripcion, monto, fecha) VALUES (?, ?, ?, ?, ?, ?)');
        $stmt->execute([$userId, $tipo, $categoria, $descripcion, $monto, $fecha]);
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

        $stmt = db()->prepare('UPDATE transacciones SET tipo = ?, categoria = ?, descripcion = ?, monto = ?, fecha = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$tipo, $categoria, $descripcion, $monto, $fecha, $id, $userId]);
        json_response(['ok' => true]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $stmt = db()->prepare('DELETE FROM transacciones WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (Throwable $e) {
    
    log_error('transactions.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error al procesar transacciones.'], 500);
}
