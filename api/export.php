<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();

function csv_cell($value): string {
    $text = (string)($value ?? '');
    if (preg_match('/^[=+\-@]/', $text)) {
        $text = "'" . $text;
    }
    return '"' . str_replace('"', '""', $text) . '"';
}

header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="finanzapro_export.csv"');
echo "\xEF\xBB\xBF";

$out = fopen('php://output', 'w');
fputcsv($out, ['Tipo', 'Categoría', 'Descripción', 'Monto', 'Fecha']);
$stmt = db()->prepare('SELECT tipo, categoria, descripcion, monto, fecha FROM transacciones WHERE usuario_id = ? ORDER BY fecha DESC, id DESC');
$stmt->execute([$userId]);
while ($row = $stmt->fetch()) {
    fputcsv($out, [$row['tipo'] === 'income' ? 'Ingreso' : 'Gasto', $row['categoria'], $row['descripcion'], $row['monto'], $row['fecha']]);
}

fputcsv($out, []);
fputcsv($out, ['Gastos Recurrentes']);
fputcsv($out, ['Nombre', 'Tipo', 'Monto total', 'Cuota mensual', 'Cuotas totales', 'Cuotas pagadas', 'Inicio', 'Categoría', 'Tarjeta', 'Notas']);
$stmt = db()->prepare('SELECT nombre, tipo, monto_total, cuota_mensual, cuotas_total, cuotas_pagadas, fecha_inicio, categoria, nombre_tarjeta, notas FROM recurrentes WHERE usuario_id = ? ORDER BY fecha_inicio DESC, id DESC');
$stmt->execute([$userId]);
while ($row = $stmt->fetch()) {
    fputcsv($out, [$row['nombre'], $row['tipo'], $row['monto_total'], $row['cuota_mensual'], $row['cuotas_total'], $row['cuotas_pagadas'], $row['fecha_inicio'], $row['categoria'], $row['nombre_tarjeta'], $row['notas']]);
}
fclose($out);
