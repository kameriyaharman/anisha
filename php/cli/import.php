<?php
// One-time move from the old (Railway) hosting.
//   php php/cli/import.php            -> creates tables (schema.sql) if missing
//   php php/cli/import.php --from=URL -> also copies every table and document from URL/_migrate
// Needs MIGRATION_TOKEN in the config (same value as on the old server).
date_default_timezone_set('Asia/Kolkata');
require __DIR__ . '/../src/core.php';

$opts = getopt('', ['from::']);
$root = dirname(__DIR__, 2);

echo "[schema] creating tables if missing…\n";
$sql = file_get_contents("$root/server/schema.sql");
foreach (preg_split('/;\s*\n/', $sql) as $stmt) {
  $stmt = trim(preg_replace('/^\s*--.*$/m', '', $stmt));
  if ($stmt !== '') db()->exec($stmt);
}

// One-time admin password reset (ADM-001 was locked out). Only the bcrypt hash is stored here.
$done = one("SELECT svalue FROM settings WHERE skey='admin_pw_reset_1'");
if (!$done) {
  q("UPDATE users SET password_hash=?, status='active' WHERE role='admin' AND code='ADM-001'", ['$2y$10$/WE/bZLH.1yrV6rDWXii.OOUaYIcf5lyJk4IGrzO.OIuKffQuwbUC']);
  q("INSERT INTO settings (skey, svalue) VALUES ('admin_pw_reset_1', ?)", [date('c')]);
  q("INSERT INTO audit_logs (actor, action) VALUES ('System', 'Admin password reset on deploy')");
  echo "[admin] password reset applied\n";
}

$src = rtrim($opts['from'] ?? '', '/');
if ($src === '') { echo "done (schema only)\n"; exit(0); }
$token = cfg('MIGRATION_TOKEN', '');
if (strlen($token) < 32) { fwrite(STDERR, "Set MIGRATION_TOKEN in the config first\n"); exit(1); }

function fetch_src(string $url, string $token): string {
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HTTPHEADER => ["x-migration-token: $token"], CURLOPT_TIMEOUT => 300, CURLOPT_FOLLOWLOCATION => true]);
  $body = curl_exec($ch);
  $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  if ($body === false || $code !== 200) throw new RuntimeException("GET $url -> HTTP $code " . curl_error($ch));
  return $body;
}

$val = function ($v) {
  if (is_bool($v)) return (int) $v;
  if ($v === null || is_scalar($v)) return $v;
  if (is_object($v) && isset($v->__b64) && is_string($v->__b64)) return base64_decode($v->__b64);
  return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); // JSON columns
};

$data = json_decode(fetch_src("$src/_migrate/tables", $token));
$pdo = db();
$pdo->exec('SET FOREIGN_KEY_CHECKS=0');
foreach ($data->tables as $name => $rows) {
  $cols = array_column(q('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [$name]), 'COLUMN_NAME');
  if (!$cols) { echo "[import] skip $name (not in schema)\n"; continue; }
  $pdo->exec("DELETE FROM `$name`");
  if (!$rows) { echo "[import] $name: 0\n"; continue; }
  $rows = array_map(fn($r) => (array) $r, $rows);
  $keys = array_values(array_intersect(array_keys($rows[0]), $cols));
  foreach (array_chunk($rows, 200) as $chunk) {
    $ph = '(' . implode(',', array_fill(0, count($keys), '?')) . ')';
    $st = $pdo->prepare("INSERT INTO `$name` (" . implode(',', array_map(fn($k) => "`$k`", $keys)) . ') VALUES ' . implode(',', array_fill(0, count($chunk), $ph)));
    $params = [];
    foreach ($chunk as $r) foreach ($keys as $k) $params[] = $val($r[$k] ?? null);
    $st->execute($params);
  }
  if (in_array('id', $cols, true)) { $mx = one("SELECT MAX(id) AS m FROM `$name`"); if ($mx && $mx['m']) $pdo->exec("ALTER TABLE `$name` AUTO_INCREMENT = " . ((int) $mx['m'] + 1)); }
  echo "[import] $name: " . count($rows) . "\n";
}
$pdo->exec('SET FOREIGN_KEY_CHECKS=1');

$files = json_decode(fetch_src("$src/_migrate/files", $token), true)['files'] ?? [];
$n = 0;
foreach ($files as $f) { storage_save_as($f, fetch_src("$src/_migrate/file/" . rawurlencode($f), $token)); $n++; }
echo "[import] documents copied: $n/" . count($files) . "\n[import] done\n";
