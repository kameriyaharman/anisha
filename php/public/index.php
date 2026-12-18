<?php
// Front controller: every request that is not a real file in this folder comes here.
declare(strict_types=0);
date_default_timezone_set('Asia/Kolkata');
require __DIR__ . '/../src/core.php';

$ROOT = dirname(__DIR__, 2); // repository root

// ---------------------------------------------------------------- routing table
$ROUTES = [];
function route(string $method, string $pattern, callable $handler): void {
  global $ROUTES;
  $rx = preg_replace_callback('#:([a-zA-Z_]+)#', fn($m) => '(?P<' . $m[1] . '>[^/]+)', $pattern);
  $ROUTES[] = [$method, '#^' . $rx . '/?$#i', $handler];
}
function get($p, $h) { route('GET', $p, $h); }
function post($p, $h) { route('POST', $p, $h); }
function put($p, $h) { route('PUT', $p, $h); }
function del($p, $h) { route('DELETE', $p, $h); }

// ---------------------------------------------------------------- request
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
$path = '/' . ltrim(preg_replace('#/+#', '/', $path), '/');

$body = [];
$ctype = $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($ctype, 'application/json') !== false) {
  $raw = file_get_contents('php://input');
  if (strlen($raw) > 1024 * 1024) { http_response_code(413); exit('Payload too large'); }
  $d = json_decode($raw);
  if ($raw !== '' && json_last_error() !== JSON_ERROR_NONE) { header('Content-Type: application/json'); http_response_code(400); exit(json_encode(['error' => 'Something went wrong'])); }
  $body = is_object($d) ? (array) $d : (is_array($d) ? $d : []);
} elseif ($method !== 'GET') {
  $body = $_POST;
}
$REQ = ['method' => $method, 'path' => $path, 'body' => $body, 'params' => [], 'user' => null];

// ---------------------------------------------------------------- security headers (as helmet)
header_remove('X-Powered-By');
header("Content-Security-Policy: default-src 'self';script-src 'self' 'unsafe-inline';script-src-attr 'unsafe-inline';style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;font-src 'self' https://fonts.gstatic.com data:;img-src 'self' data: blob: https:;connect-src 'self';frame-src 'self' blob:;object-src 'self' blob:;base-uri 'self';form-action 'self';frame-ancestors 'self';upgrade-insecure-requests");
header('Cross-Origin-Opener-Policy: same-origin');
header('Cross-Origin-Resource-Policy: same-origin');
header('Origin-Agent-Cluster: ?1');
header('Referrer-Policy: no-referrer');
header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
header('X-Content-Type-Options: nosniff');
header('X-DNS-Prefetch-Control: off');
header('X-Download-Options: noopen');
header('X-Frame-Options: SAMEORIGIN');
header('X-Permitted-Cross-Domain-Policies: none');
header('X-XSS-Protection: 0');

$isApi = ($path === '/api' || strncmp($path, '/api/', 5) === 0);
if ($isApi) {
  header('Access-Control-Allow-Origin: *');
  header('Access-Control-Allow-Headers: Content-Type, Authorization');
  header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
  header('Access-Control-Expose-Headers: X-Refresh-Token');
  if ($method === 'OPTIONS') { http_response_code(204); exit; }
}

// ---------------------------------------------------------------- static files
function send_static(string $file, int $maxAge = 0): void {
  static $types = ['html' => 'text/html; charset=UTF-8', 'css' => 'text/css; charset=UTF-8', 'js' => 'application/javascript; charset=UTF-8', 'json' => 'application/json; charset=UTF-8',
    'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'svg' => 'image/svg+xml', 'webp' => 'image/webp', 'ico' => 'image/x-icon',
    'woff' => 'font/woff', 'woff2' => 'font/woff2', 'ttf' => 'font/ttf', 'otf' => 'font/otf', 'map' => 'application/json; charset=UTF-8', 'txt' => 'text/plain; charset=UTF-8', 'webmanifest' => 'application/manifest+json'];
  $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
  $mtime = filemtime($file); $size = filesize($file);
  $etag = 'W/"' . dechex($size) . '-' . dechex($mtime) . '"';
  header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
  header('Cache-Control: public, max-age=' . $maxAge);
  header('Last-Modified: ' . gmdate('D, d M Y H:i:s', $mtime) . ' GMT');
  header('ETag: ' . $etag);
  if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
  header('Content-Length: ' . $size);
  if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') readfile($file);
  exit;
}
function static_from(string $base, string $rel, int $maxAge, bool $index = false): void {
  $base = realpath($base);
  if (!$base) return;
  $f = realpath($base . '/' . $rel);
  if ($f && strncmp($f, $base . DIRECTORY_SEPARATOR, strlen($base) + 1) !== 0 && $f !== $base) return;
  if ($f && is_dir($f) && $index) {
    if (substr($rel, -1) !== '/' && $rel !== '') { redirect_raw($_SERVER['REQUEST_URI'] . '/'); }
    $f = realpath($f . '/index.html');
  }
  if ($f && is_file($f) && basename($f)[0] !== '.') send_static($f, $maxAge);
}
function redirect_raw(string $to): void { http_response_code(301); header('Location: ' . $to); exit; }

if (in_array($method, ['GET', 'HEAD'], true)) {
  if (preg_match('#^/static/(.*)$#', $path, $m)) static_from("$ROOT/server/public", $m[1], 7 * 86400);
  // Android APK (Apache normally serves this file directly; this is the fallback)
  if ($path === '/downloads/anisha-one.apk' && is_file(__DIR__ . '/downloads/anisha-one.apk')) {
    header('Content-Disposition: attachment; filename="ANISHA-ONE.apk"');
    header('Content-Type: application/vnd.android.package-archive');
    header('Content-Length: ' . filesize(__DIR__ . '/downloads/anisha-one.apk'));
    header('Cache-Control: no-cache');
    while (ob_get_level()) ob_end_clean();
    readfile(__DIR__ . '/downloads/anisha-one.apk');
    exit;
  }
  if (preg_match('#^/admin(/.*)?$#i', $path, $m)) {
    if (($m[1] ?? '') === '') redirect_raw('/admin/' . (($_SERVER['QUERY_STRING'] ?? '') ? '?' . $_SERVER['QUERY_STRING'] : ''));
    static_from("$ROOT/admin", ltrim($m[1], '/'), 0, true);
  }
  if (is_dir("$ROOT/mobile/dist") && preg_match('#^/app(/.*)?$#i', $path, $m)) {
    if (($m[1] ?? '') === '') redirect_raw('/app/');
    static_from("$ROOT/mobile/dist", ltrim($m[1], '/'), 0, true);
    if (($m[1] ?? '') !== '/') send_static("$ROOT/mobile/dist/index.html");
  }
}

// ---------------------------------------------------------------- dispatch
try {
  load_user();

  // which commit is live (read from .git, no shell needed)
  get('/version', function () use ($ROOT) {
    $head = @trim((string) @file_get_contents($ROOT . '/.git/HEAD'));
    $sha = $head;
    if (strncmp($head, 'ref: ', 5) === 0) {
      $ref = substr($head, 5);
      $sha = @trim((string) @file_get_contents($ROOT . '/.git/' . $ref));
      if ($sha === '' && is_file($ROOT . '/.git/packed-refs')) {
        foreach (file($ROOT . '/.git/packed-refs') as $line) { $parts = explode(' ', trim($line)); if (count($parts) === 2 && $parts[1] === $ref) { $sha = $parts[0]; break; } }
      }
    }
    json_out(['commit' => substr($sha, 0, 7)]);
  });
  get('/healthz', function () { try { one('SELECT 1 AS ok'); json_out(['ok' => true]); } catch (PDOException $e) { json_out(['ok' => false], 500); } });

  if ($isApi) {
    if (preg_match('#^/api/me(/|$)#i', $path)) require_role('customer');
    if (preg_match('#^/api/staff(/|$)#i', $path)) require_role('staff', 'teamlead', 'admin');
    if (preg_match('#^/api/admin(/|$)#i', $path)) require_role('admin', 'teamlead');
    require __DIR__ . '/../src/routes_public.php';
    if (preg_match('#^/api/me(/|$)#i', $path)) require __DIR__ . '/../src/routes_customer.php';
    if (preg_match('#^/api/staff(/|$)#i', $path)) require __DIR__ . '/../src/routes_staff.php';
    if (preg_match('#^/api/admin(/|$)#i', $path)) require __DIR__ . '/../src/routes_admin.php';
    if (preg_match('#^/api/documents(/|$)#i', $path)) require __DIR__ . '/../src/routes_documents.php';
  } else {
    require __DIR__ . '/../src/routes_web.php';
  }

  $verb = $method === 'HEAD' ? 'GET' : $method;
  foreach ($ROUTES as [$m, $rx, $h]) {
    if ($m !== $verb || !preg_match($rx, $path, $mm)) continue;
    $REQ['params'] = array_filter($mm, 'is_string', ARRAY_FILTER_USE_KEY);
    if ($h() !== false) throw new Halt(); // false = continue to the next match
  }
  if ($isApi) fail(404, 'Not found');
  web_not_found();
} catch (Halt $h) {
  // response already sent
} catch (Throwable $e) {
  error_log('[anisha] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
  if (!headers_sent()) {
    if ($isApi) { http_response_code(400); header('Content-Type: application/json; charset=utf-8'); echo json_encode(['error' => 'Something went wrong']); }
    else { http_response_code(500); header('Content-Type: text/html; charset=utf-8'); echo 'Something went wrong'; }
  }
}
