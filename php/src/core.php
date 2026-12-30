<?php
// ANISHA ONE — PHP backend core (port of the Node/Express server for cPanel hosting).
// Same database, same API, same pages; admin SPA and mobile app are unchanged.

const STATUSES = ['Request Received', 'Under Review', 'Documents Required', 'Partner Assigned', 'Processing', 'Completed', 'Rejected', 'Cancelled'];

// Columns stored as JSON. They are decoded in query results, as the Node driver did.
const JSON_COLS = ['documents', 'deliverables', 'faqs', 'process_steps', 'options', 'form_data', 'pending_docs', 'photos', 'items', 'content', 'service_documents'];

final class Halt extends Exception {}

// ------------------------------------------------------------------ config
function cfg($key, $default = null) {
  static $c = null;
  if ($c === null) {
    $file = getenv('ANISHA_CONFIG') ?: dirname(__DIR__, 3) . '/anisha-config.php';
    $c = is_file($file) ? (require $file) : [];
  }
  $v = $c[$key] ?? getenv($key);
  return ($v === false || $v === null || $v === '') ? $default : $v;
}

// ------------------------------------------------------------------ database
function db(): PDO {
  static $pdo = null;
  if ($pdo) return $pdo;
  $dsn = 'mysql:host=' . cfg('DB_HOST', 'localhost') . ';port=' . cfg('DB_PORT', '3306') . ';dbname=' . cfg('DB_NAME', 'anisha') . ';charset=utf8mb4';
  $pdo = new PDO($dsn, cfg('DB_USER', 'anisha'), cfg('DB_PASSWORD', ''), [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
    PDO::ATTR_STRINGIFY_FETCHES => false,
  ]);
  $pdo->exec("SET time_zone = '+05:30'");
  return $pdo;
}

function num_out($v) {
  if ($v === null) return null;
  $f = (float) $v;
  return (floor($f) == $f && abs($f) < 1e15) ? (int) $f : $f;
}

function q(string $sql, array $params = []): array {
  $st = db()->prepare($sql);
  $st->execute(array_map('db_val', array_values($params)));
  if ($st->columnCount() === 0) return [];
  $conv = [];
  for ($i = 0; $i < $st->columnCount(); $i++) {
    $m = $st->getColumnMeta($i);
    $t = strtoupper($m['native_type'] ?? '');
    if (in_array($m['name'], JSON_COLS, true)) $conv[$m['name']] = 'json';
    elseif (in_array($t, ['NEWDECIMAL', 'DECIMAL'], true)) $conv[$m['name']] = 'num';
  }
  $rows = $st->fetchAll();
  if ($conv) {
    foreach ($rows as &$r) {
      foreach ($conv as $k => $how) {
        if (!array_key_exists($k, $r) || $r[$k] === null) continue;
        if ($how === 'num') $r[$k] = num_out($r[$k]);
        elseif (is_string($r[$k])) { $d = json_decode($r[$k]); if (json_last_error() === JSON_ERROR_NONE) $r[$k] = $d; }
      }
    }
    unset($r);
  }
  return $rows;
}

function one(string $sql, array $params = []) { $r = q($sql, $params); return $r[0] ?? null; }

function exec_sql(string $sql, array $params = []): int {
  $st = db()->prepare($sql);
  $st->execute(array_map('db_val', array_values($params)));
  return $st->rowCount();
}

function db_val($v) {
  if (is_bool($v)) return $v ? 1 : 0;
  if (is_array($v) || is_object($v)) return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  return $v;
}

function insert(string $table, array $data): int {
  $keys = array_keys($data);
  $sql = 'INSERT INTO `' . $table . '` (' . implode(',', array_map(fn($k) => "`$k`", $keys)) . ') VALUES (' . implode(',', array_fill(0, count($keys), '?')) . ')';
  exec_sql($sql, array_values($data));
  return (int) db()->lastInsertId();
}

function update(string $table, $id, array $data, string $idCol = 'id'): void {
  if (!$data) return;
  $keys = array_keys($data);
  $sql = 'UPDATE `' . $table . '` SET ' . implode(',', array_map(fn($k) => "`$k`=?", $keys)) . " WHERE `$idCol`=?";
  exec_sql($sql, array_merge(array_values($data), [$id]));
}

function now_sql(): string { return date('Y-m-d H:i:s'); }
function now_iso(): string { $t = microtime(true); return gmdate('Y-m-d\TH:i:s', (int) $t) . sprintf('.%03dZ', ($t - floor($t)) * 1000); }

// A date/time sent by a browser (e.g. "2026-12-20T10:30") as a MySQL DATETIME.
function to_sql_dt($v): ?string {
  if ($v === null || $v === '') return null;
  $ts = strtotime((string) $v);
  return $ts === false ? null : date('Y-m-d H:i:s', $ts);
}

// ------------------------------------------------------------------ JS-like helpers
function truthy($v): bool {
  if ($v === null || $v === false || $v === '' || $v === 0 || $v === 0.0) return false;
  if (is_float($v) && is_nan($v)) return false;
  return true;
}
function or_($v, $d) { return truthy($v) ? $v : $d; }
function str($v): string { if ($v === null) return 'null'; if (is_bool($v)) return $v ? 'true' : 'false'; if (is_array($v) || is_object($v)) return json_encode($v); return (string) $v; }
function cut($v, int $n): string { return mb_substr(str($v), 0, $n); }
function jnum($v): float { if ($v === null || $v === '' || $v === false) return 0; if ($v === true) return 1; return is_numeric($v) ? (float) $v : NAN; }
function num_or0($v) { $n = jnum($v); return is_nan($n) ? 0 : num_out($n); }
function num_or_null($v) { $n = jnum($v); return (is_nan($n) || $n == 0) ? null : num_out($n); }
function same($a, $b): bool { return $a !== null && $b !== null && (string) $a === (string) $b; }

function parse_json($v, $fallback) {
  if ($v === null || $v === '') return $fallback;
  if (!is_string($v)) return $v;
  $d = json_decode($v);
  return json_last_error() === JSON_ERROR_NONE ? $d : $fallback;
}

function arr($v): array { return json_decode(json_encode($v), true) ?? []; }

function norm_mobile($m): string {
  $d = preg_replace('/\D/', '', str($m ?? ''));
  return strlen($d) > 10 ? substr($d, -10) : $d;
}

// Indian digit grouping, as Number#toLocaleString('en-IN')
function inr_num($n, int $minFrac = 0, int $maxFrac = 3): string {
  $n = (float) $n;
  $neg = $n < 0; $n = abs($n);
  $s = number_format($n, $maxFrac, '.', '');
  [$int, $frac] = explode('.', $s . '.');
  $frac = rtrim($frac, '0');
  if (strlen($frac) < $minFrac) $frac = str_pad($frac, $minFrac, '0');
  $last3 = substr($int, -3); $rest = substr($int, 0, -3);
  if ($rest !== '' && $rest !== false) $int = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest) . ',' . $last3;
  return ($neg ? '-' : '') . $int . ($frac !== '' ? '.' . $frac : '');
}
function js_num($n): string { $n = (float) $n; return (floor($n) == $n && abs($n) < 1e15) ? (string) (int) $n : rtrim(rtrim(sprintf('%.10F', $n), '0'), '.'); }

// ------------------------------------------------------------------ request / response
$REQ = null;
function req(): array { global $REQ; return $REQ; }
function body(): array { global $REQ; return $REQ['body']; }
function b($k, $d = null) { global $REQ; return array_key_exists($k, $REQ['body']) ? $REQ['body'][$k] : $d; }
function bset($k): bool { global $REQ; return array_key_exists($k, $REQ['body']); }
function qs($k, $d = null) { $v = $_GET[$k] ?? $d; return is_array($v) ? $d : $v; }
function param($k) { global $REQ; return $REQ['params'][$k] ?? null; }
function user() { global $REQ; return $REQ['user']; }
function client_ip(): string { return $_SERVER['REMOTE_ADDR'] ?? ''; }

function json_out($data, int $status = 200): void {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
  throw new Halt();
}
function fail(int $status, string $msg): void { json_out(['error' => $msg], $status); }
function ok(array $extra = []): void { json_out(array_merge(['ok' => true], $extra)); }
function redirect(string $to): void { http_response_code(302); header('Location: ' . $to); throw new Halt(); }

function set_cookie_token(string $token): void {
  $secure = (($_SERVER['HTTPS'] ?? '') && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
  setcookie('afs_token', $token, ['expires' => time() + 30 * 86400, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $secure]);
}
function clear_cookie_token(): void { setcookie('afs_token', '', ['expires' => 1, 'path' => '/']); }

// ------------------------------------------------------------------ JWT (HS256)
function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s) { return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }
function jwt_secret(): string {
  static $s = null;
  if ($s === null) $s = cfg('JWT_SECRET') ?: hash('sha256', __FILE__ . php_uname());
  return $s;
}
function jwt_sign(array $payload, int $ttl): string {
  $payload['iat'] = time(); $payload['exp'] = time() + $ttl;
  $h = b64u(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
  $p = b64u(json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
  return "$h.$p." . b64u(hash_hmac('sha256', "$h.$p", jwt_secret(), true));
}
function jwt_verify(string $t): ?array {
  $parts = explode('.', $t);
  if (count($parts) !== 3) return null;
  [$h, $p, $s] = $parts;
  $hd = json_decode((string) b64u_dec($h), true);
  if (!$hd || ($hd['alg'] ?? '') !== 'HS256') return null;
  if (!hash_equals(b64u(hash_hmac('sha256', "$h.$p", jwt_secret(), true)), $s)) return null;
  $pl = json_decode((string) b64u_dec($p), true);
  if (!is_array($pl)) return null;
  if (isset($pl['exp']) && time() >= $pl['exp']) return null;
  return $pl;
}

function session_minutes(): int {
  static $m = null;
  if ($m === null) { $s = one("SELECT svalue FROM settings WHERE skey='session_expiry_min'"); $m = $s ? max(5, (int) ((float) $s['svalue'] ?: 15)) : 15; }
  return $m;
}
function sign_user(array $u): string {
  return jwt_sign(['id' => (int) $u['id'], 'role' => $u['role']], $u['role'] === 'customer' ? 30 * 86400 : session_minutes() * 60);
}

function read_token(): ?string {
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (strncmp($h, 'Bearer ', 7) === 0) return substr($h, 7);
  return $_COOKIE['afs_token'] ?? null;
}

// Loads the user for a valid token. Staff/admin sessions slide: a fresh token is
// returned in X-Refresh-Token on every authenticated request.
function load_user(): void {
  global $REQ;
  $t = read_token();
  if (!$t) return;
  try {
    $p = jwt_verify($t);
    if (!$p || !empty($p['tmp'])) return;
    $u = one('SELECT id, role, code, name, mobile, email, language, status FROM users WHERE id=? AND deleted_at IS NULL', [$p['id'] ?? 0]);
    if ($u && $u['status'] === 'active') {
      $REQ['user'] = $u;
      if ($u['role'] !== 'customer') header('X-Refresh-Token: ' . sign_user($u));
    }
  } catch (Throwable $e) { /* invalid */ }
}

function require_role(string ...$roles): void {
  $u = user();
  if (!$u) fail(401, 'Please login again');
  if ($roles && !in_array($u['role'], $roles, true)) fail(403, 'Not allowed');
}

// Simple fixed-window limiter kept in files (per IP and bucket).
function rate_limit(string $bucket, int $max, int $windowSec, string $msg): void {
  $dir = rtrim(cfg('DATA_DIR', sys_get_temp_dir() . '/anisha'), '/') . '/ratelimit';
  if (!is_dir($dir)) @mkdir($dir, 0700, true);
  $f = $dir . '/' . md5($bucket . '|' . client_ip()) . '.json';
  $now = time();
  $d = is_file($f) ? json_decode((string) @file_get_contents($f), true) : null;
  if (!$d || $d['reset'] <= $now) $d = ['n' => 0, 'reset' => $now + $windowSec];
  $d['n']++;
  @file_put_contents($f, json_encode($d), LOCK_EX);
  header('RateLimit-Limit: ' . $max);
  header('RateLimit-Remaining: ' . max(0, $max - $d['n']));
  header('RateLimit-Reset: ' . ($d['reset'] - $now));
  if ($d['n'] > $max) { header('Retry-After: ' . ($d['reset'] - $now)); fail(429, $msg); }
}

// ------------------------------------------------------------------ codes / audit / notify
function next_code(string $prefix, string $table, string $col, int $pad = 6): string {
  $row = one("SELECT $col AS c FROM $table WHERE $col LIKE ? ORDER BY id DESC LIMIT 1", [$prefix . '%']);
  $n = 0;
  if ($row && $row['c']) $n = (int) substr((string) $row['c'], strlen($prefix));
  return $prefix . str_pad((string) ($n + 1), $pad, '0', STR_PAD_LEFT);
}
function next_app_no() { return next_code('AN1-' . date('Y') . '-', 'applications', 'app_no'); }
function next_customer_code() { return next_code('AN1-C-', 'users', 'code'); }
function next_staff_code() { return next_code('STF-', 'users', 'code', 3); }
function next_receipt_no() { return next_code('RC-', 'payments', 'receipt_no', 4); }
function next_invoice_no() { return next_code('INV-', 'invoices', 'invoice_no', 4); }
function next_complaint_no() { return next_code('CMP-', 'complaints', 'cmp_no', 3); }

function audit(string $action, $entity = null, $entityId = null): void {
  $u = user();
  try {
    $xf = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
    insert('audit_logs', [
      'user_id' => $u ? $u['id'] : null,
      'actor' => $u ? "{$u['name']} ({$u['role']})" : 'System',
      'action' => $action, 'entity' => $entity, 'entity_id' => $entityId === null ? null : (string) $entityId,
      'ip' => explode(',', $xf ?: client_ip())[0],
    ]);
  } catch (Throwable $e) { error_log('audit failed ' . $e->getMessage()); }
}

function notify($userId, array $n): void {
  if (!truthy($userId)) return;
  insert('notifications', ['user_id' => $userId, 'title' => $n['title'], 'body' => $n['body'], 'type' => $n['type'] ?? 'application', 'channel' => $n['channel'] ?? 'push', 'link' => $n['link'] ?? null, 'sent_at' => now_sql(), 'status' => 'sent']);
}

function add_history($applicationId, string $status, array $o = []): void {
  $u = $o['user'] ?? null;
  insert('application_status_history', [
    'application_id' => $applicationId, 'status' => $status, 'remark' => $o['remark'] ?? null, 'internal_note' => $o['internal'] ?? null,
    'user_id' => $u ? $u['id'] : null, 'actor' => ($o['actor'] ?? null) ?: ($u ? $u['name'] : 'System'),
  ]);
}

// ------------------------------------------------------------------ private document storage
// Files are AES-256-GCM encrypted (iv 12 | tag 16 | data), same format as the Node server.
function upload_dir(): string {
  $d = rtrim(cfg('UPLOAD_DIR', dirname(__DIR__, 2) . '/uploads'), '/');
  if (!is_dir($d)) @mkdir($d, 0700, true);
  return $d;
}
function file_key(): string { return hash('sha256', cfg('FILE_KEY') ?: (cfg('JWT_SECRET') ?: 'anisha-dev-key'), true); }
function storage_save_as(string $name, string $buf): string {
  $name = basename($name);
  $iv = random_bytes(12); $tag = '';
  $enc = openssl_encrypt($buf, 'aes-256-gcm', file_key(), OPENSSL_RAW_DATA, $iv, $tag, '', 16);
  file_put_contents(upload_dir() . '/' . $name, $iv . $tag . $enc);
  return $name;
}
function storage_save(string $buf): string { return storage_save_as(bin2hex(random_bytes(16)) . '.bin', $buf); }
function storage_read(string $name): ?string {
  $p = upload_dir() . '/' . basename($name);
  if (!is_file($p)) return null;
  $d = file_get_contents($p);
  $out = openssl_decrypt(substr($d, 28), 'aes-256-gcm', file_key(), OPENSSL_RAW_DATA, substr($d, 0, 12), substr($d, 12, 16));
  if ($out === false) throw new RuntimeException('Unsupported state or unable to authenticate data');
  return $out;
}
function storage_remove(string $name): void { @unlink(upload_dir() . '/' . basename($name)); }

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];
// Mirrors multer: returns null when no file was sent, fails on a bad type or size.
function uploaded_file(): ?array {
  $f = $_FILES['file'] ?? null;
  if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) return null;
  if (in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $f['size'] > 10 * 1024 * 1024) fail(400, 'File too large (max 10 MB)');
  // trust the file's real content first (phones sometimes send no / generic content-type)
  $real = function_exists('finfo_open') ? (string) @finfo_file(finfo_open(FILEINFO_MIME_TYPE), $f['tmp_name']) : '';
  if ($real === 'image/jpg') $real = 'image/jpeg';
  if (in_array($real, ALLOWED_MIME, true)) $f['type'] = $real;
  elseif (!in_array($f['type'], ALLOWED_MIME, true) || ($real !== '' && $real !== 'application/octet-stream')) fail(400, 'Only JPG, PNG or PDF up to 10 MB');
  if ($f['error'] !== UPLOAD_ERR_OK) fail(400, 'Something went wrong');
  return ['originalname' => $f['name'], 'mimetype' => $f['type'], 'size' => (int) $f['size'], 'buffer' => file_get_contents($f['tmp_name'])];
}

// ------------------------------------------------------------------ shared application loaders
const APP_SELECT = "SELECT a.*, s.name_en AS service_name, s.name_hi AS service_name_hi, s.name_or AS service_name_or, s.slug AS service_slug,
  s.documents AS service_documents, c.name_en AS category_name, c.slug AS category_slug,
  cu.name AS customer_name, cu.code AS customer_code, cu.mobile AS customer_mobile, cu.email AS customer_email, cu.language AS customer_language,
  up.district AS customer_district, up.city AS customer_city,
  st.name AS staff_name, st.mobile AS staff_mobile, p.name AS partner_name, l.name AS lender_name, d.code AS dsa_code
  FROM applications a
  JOIN services s ON s.id=a.service_id
  JOIN service_categories c ON c.id=s.category_id
  JOIN users cu ON cu.id=a.customer_id
  LEFT JOIN user_profiles up ON up.user_id=cu.id
  LEFT JOIN users st ON st.id=a.assigned_staff_id
  LEFT JOIN partners p ON p.id=a.partner_id
  LEFT JOIN lenders l ON l.id=a.lender_id
  LEFT JOIN dsa_codes d ON d.id=a.dsa_code_id";

function shape_app($a) {
  if (!$a) return $a;
  $a['form_data'] = parse_json($a['form_data'] ?? null, new stdClass());
  $a['pending_docs'] = parse_json($a['pending_docs'] ?? null, []);
  $a['service_documents'] = parse_json($a['service_documents'] ?? null, []);
  return $a;
}

function load_application($id, bool $internal = false) {
  $a = shape_app(one(APP_SELECT . ' WHERE a.id=? AND a.deleted_at IS NULL', [$id]));
  if (!$a) return null;
  $a['documents'] = q('SELECT id, doc_type, original_name, mime, size, status, remark, created_at, (stored_name IS NOT NULL) AS has_file FROM documents WHERE application_id=? AND deleted_at IS NULL ORDER BY id', [$id]);
  $a['history'] = q('SELECT status, remark, ' . ($internal ? 'internal_note,' : '') . ' actor, created_at FROM application_status_history WHERE application_id=? ORDER BY id', [$id]);
  $a['payments'] = q('SELECT id, receipt_no, amount, gst, total, paid_amount, mode, status, paid_at, created_at FROM payments WHERE application_id=? ORDER BY id', [$id]);
  $labels = new stdClass();
  foreach (q('SELECT field_key, label FROM service_fields WHERE service_id=? ORDER BY sort', [$a['service_id']]) as $f) $labels->{$f['field_key']} = $f['label'];
  $a['form_labels'] = $labels;
  if (!$internal) { unset($a['internal_note'], $a['dsa_code']); }
  return $a;
}

// Form fields of a JSON body as an associative array (form_data may arrive as an object).
function form_get($form, string $k) {
  if (is_array($form)) return $form[$k] ?? null;
  if (is_object($form)) return $form->$k ?? null;
  return null;
}

// month-wise lead & incentive count (by the month the lead was shared)
const LEAD_MONTH_COLS = "COUNT(*) AS shared,
    SUM(status='Pending') AS pending, SUM(status IN ('Approved','Converted')) AS approved, SUM(status='Converted') AS converted, SUM(status='Rejected') AS rejected,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') THEN incentive END),0) AS incentive_earned,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') AND incentive_status='Paid' THEN incentive END),0) AS incentive_paid";
function month_rows(array $rows): array {
  return array_map(function ($r) {
    foreach (['shared', 'pending', 'approved', 'converted', 'rejected'] as $k) $r[$k] = (int) $r[$k];
    $r['incentive_earned'] = num_out($r['incentive_earned']); $r['incentive_paid'] = num_out($r['incentive_paid']);
    $r['incentive_due'] = num_out((float) $r['incentive_earned'] - (float) $r['incentive_paid']);
    return $r;
  }, $rows);
}
function payment_info(): array {
  $st = [];
  foreach (q("SELECT skey, svalue FROM settings WHERE skey IN ('upi_id','upi_name','upi_qr','upi_qr_ver','upi_note')") as $x) $st[$x['skey']] = $x['svalue'];
  return ['upi_id' => trim($st['upi_id'] ?? '') ?: null, 'upi_name' => trim($st['upi_name'] ?? '') ?: 'Anisha Financial Services',
    'qr_url' => !empty($st['upi_qr']) ? '/payment-qr?v=' . ($st['upi_qr_ver'] ?? '1') : null, 'note' => trim($st['upi_note'] ?? '') ?: null];
}
