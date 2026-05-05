<?php
require_once __DIR__ . '/security.php';
$userId = require_auth();
require_csrf();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $stmt = db()->prepare('SELECT id, tipo, nombre, icono FROM categorias WHERE usuario_id = ? ORDER BY tipo, nombre');
        $stmt->execute([$userId]);
        json_response(['ok' => true, 'items' => $stmt->fetchAll()]);
    }

    if ($method === 'POST') {
        $data = input_json();
        $tipo = valid_type((string)($data['tipo'] ?? ''), ['income', 'expense']);
        $nombre = clean_text($data['nombre'] ?? '', 80);
        $icono = clean_text($data['icono'] ?? '📦', 8);
        if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa el nombre de la categoría.'], 422);

        $stmt = db()->prepare('INSERT INTO categorias (usuario_id, tipo, nombre, icono) VALUES (?, ?, ?, ?)');
        $stmt->execute([$userId, $tipo, $nombre, $icono ?: '📦']);
        json_response(['ok' => true, 'id' => (int)db()->lastInsertId()], 201);
    }

    if ($method === 'PUT') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $data = input_json();
        $tipo = valid_type((string)($data['tipo'] ?? ''), ['income', 'expense']);
        $nombre = clean_text($data['nombre'] ?? '', 80);
        $icono = clean_text($data['icono'] ?? '📦', 8);
        if ($nombre === '') json_response(['ok' => false, 'message' => 'Ingresa el nombre de la categoría.'], 422);

        $pdo = db();
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('SELECT nombre FROM categorias WHERE id = ? AND usuario_id = ? FOR UPDATE');
        $stmt->execute([$id, $userId]);
        $oldCat = $stmt->fetch();
        if (!$oldCat) { $pdo->rollBack(); json_response(['ok' => false, 'message' => 'Categoría no encontrada.'], 404); }
        
        $stmt = $pdo->prepare('UPDATE categorias SET tipo = ?, nombre = ?, icono = ? WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$tipo, $nombre, $icono ?: '📦', $id, $userId]);
        if ($oldCat['nombre'] !== $nombre) {
            $pdo->prepare('UPDATE transacciones SET categoria = ? WHERE categoria = ? AND usuario_id = ?')->execute([$nombre, $oldCat['nombre'], $userId]);
            $pdo->prepare('UPDATE recurrentes SET categoria = ? WHERE categoria = ? AND usuario_id = ?')->execute([$nombre, $oldCat['nombre'], $userId]);
        }
        $pdo->commit();
        json_response(['ok' => true]);
    }

    if ($method === 'DELETE') {
        $id = (int)($_GET['id'] ?? 0);
        if ($id <= 0) json_response(['ok' => false, 'message' => 'ID inválido.'], 422);
        $stmt = db()->prepare('DELETE FROM categorias WHERE id = ? AND usuario_id = ?');
        $stmt->execute([$id, $userId]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'message' => 'Método no permitido.'], 405);
} catch (PDOException $e) {
    if (($e->errorInfo[1] ?? null) == 1062) {
        json_response(['ok' => false, 'message' => 'Esa categoría ya existe.'], 409);
    }
    log_error('categories.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error al procesar categorías.'], 500);
} catch (Throwable $e) {
    log_error('categories.php: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_response(['ok' => false, 'message' => 'Error al procesar categorías.'], 500);
}
