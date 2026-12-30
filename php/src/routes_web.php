<?php
// Public website — server-rendered pages (PHP templates in ../views).

function e($v): string { return htmlspecialchars(str($v ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function jsj($v): string { return json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG); }

function site_data(): array {
  static $data = null;
  if ($data) return $data;
  $cats = q('SELECT * FROM service_categories WHERE active=1 AND show_web=1 ORDER BY sort');
  $svcs = q('SELECT id, category_id, slug, name_en, tagline, rate_text, amount_text, who_can_apply, fee, fee_mrp, tags, popular, processing_time FROM services WHERE active=1 ORDER BY sort');
  foreach ($cats as &$c) $c['services'] = array_values(array_filter($svcs, fn($s) => $s['category_id'] === $c['id']));
  unset($c);
  $settings = [];
  foreach (q('SELECT skey, svalue FROM settings') as $s) $settings[$s['skey']] = $s['svalue'];
  $content = [];
  foreach (q('SELECT ckey, content FROM app_content') as $x) $content[$x['ckey']] = arr(parse_json($x['content'], null));
  return $data = ['cats' => $cats, 'svcs' => $svcs, 'settings' => $settings, 'content' => $content, 'count' => count($svcs)];
}

const NAV = [
  ['/', 'Home'], ['/loans', 'Loans'], ['/tax-gst', 'Tax & GST'], ['/business', 'Business'], ['/insurance', 'Insurance'],
  ['/accounting', 'Accounting'], ['/property', 'Property'], ['/tools', 'Tools'], ['/about', 'About'], ['/contact', 'Contact'],
];

function render(string $view, array $data = []): void {
  $u = user();
  $vars = array_merge(['site' => site_data(), 'nav' => NAV, 'user' => ($u && $u['role'] === 'customer') ? $u : null, 'path' => req()['path'], 'title' => null], $data);
  if (!headers_sent()) header('Content-Type: text/html; charset=utf-8');
  (function () use ($view, $vars) { extract($vars); $S = $site['settings']; require __DIR__ . '/../views/' . $view . '.php'; })();
  throw new Halt();
}

function web_not_found(): void { http_response_code(404); render('page', ['title' => 'Page not found', 'page' => '404']); }

function svc_with_cat(string $slug) {
  return one('SELECT s.*, c.name_en AS category_name, c.slug AS category_slug FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.slug=? AND s.active=1', [$slug]);
}

get('/', fn() => render('home'));

get('/tax-gst', function () {
  $cats = array_values(array_filter(site_data()['cats'], fn($c) => in_array($c['slug'], ['tax', 'gst'], true)));
  render('category', ['title' => 'Tax & GST Services', 'cats' => $cats, 'crumb' => 'Tax & GST', 'heading' => 'Tax & GST Services', 'sub' => 'ITR, PAN, TAN, TDS and every GST service — filed by eligible professionals with due-date reminders.']);
});

get('/services', function () {
  $s = site_data();
  render('category', ['title' => 'All Services', 'cats' => $s['cats'], 'crumb' => 'All services', 'heading' => 'All Services', 'sub' => "{$s['count']} services under one roof — apply online and track every step."]);
});

get('/tools', fn() => render('tools', ['title' => 'EMI Calculator & Tools']));
get('/about', fn() => render('page', ['title' => 'About us', 'page' => 'about']));
get('/contact', fn() => render('page', ['title' => 'Contact us', 'page' => 'contact']));
get('/privacy-policy', fn() => render('page', ['title' => 'Privacy policy', 'page' => 'privacy']));
get('/terms', fn() => render('page', ['title' => 'Terms of service', 'page' => 'terms']));
get('/faqs', fn() => render('page', ['title' => 'FAQs', 'page' => 'faqs']));
get('/documents-required', function () {
  $rows = q('SELECT c.name_en, c.slug, s.name_en AS service, s.slug AS sslug, s.documents FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 AND c.active=1 ORDER BY c.sort, s.sort');
  render('page', ['title' => 'Documents required', 'page' => 'documents', 'rows' => array_map(fn($x) => array_merge($x, ['documents' => arr(parse_json($x['documents'], []))]), $rows)]);
});
get('/track', fn() => render('track', ['title' => 'Track application', 'appNo' => qs('app_no', '')]));
get('/login', fn() => render('login', ['title' => qs('mode') === 'reg' ? 'Customer registration' : 'Customer login', 'next' => qs('next') ?: '/my-account', 'mode' => qs('mode') === 'reg' ? 'reg' : 'login']));
get('/register', fn() => redirect('/login?mode=reg'));
get('/join-our-staff', fn() => render('join', ['title' => 'Join Our Staff']));
// Android app download — permanent links: /apk (file, always the latest build) and /app-download (page)
function apk_info(): array {
  $dir = __DIR__ . '/../public/downloads';
  $f = "$dir/anisha-one.apk";
  $info = is_file("$dir/apk-info.json") ? (json_decode((string) file_get_contents("$dir/apk-info.json"), true) ?: []) : [];
  return ['exists' => is_file($f), 'size' => is_file($f) ? filesize($f) : 0, 'built' => $info['built'] ?? null, 'commit' => $info['commit'] ?? null];
}
get('/apk', function () { if (!apk_info()['exists']) web_not_found(); redirect('/downloads/anisha-one.apk?v=' . substr((string) (apk_info()['commit'] ?? 'x'), 0, 7)); });
get('/payment-qr', function () {
  $q = one("SELECT svalue FROM settings WHERE skey='upi_qr'");
  $m = one("SELECT svalue FROM settings WHERE skey='upi_qr_mime'");
  $buf = $q && $q['svalue'] ? storage_read($q['svalue']) : null;
  if ($buf === null) { http_response_code(404); echo 'QR not set'; throw new Halt(); }
  header('Content-Type: ' . ($m['svalue'] ?? 'image/png'));
  header('Cache-Control: public, max-age=86400');
  header('Content-Length: ' . strlen($buf));
  echo $buf;
  throw new Halt();
});
get('/pay', fn() => render('pay', ['title' => 'Pay online — UPI', 'pay' => payment_info()]));
get('/app-download', fn() => render('download', ['title' => 'Download the ANISHA ONE app', 'apk' => apk_info()]));
get('/logout', function () { clear_cookie_token(); redirect('/'); });
get('/my-account', function () {
  $u = user();
  if (!$u || $u['role'] !== 'customer') redirect('/login?next=/my-account');
  render('account', ['title' => 'My account']);
});

get('/apply/:slug', function () {
  $s = svc_with_cat(param('slug'));
  if (!$s) return false;
  $fields = q('SELECT field_key, label, type, options, required, condition_text FROM service_fields WHERE service_id=? ORDER BY sort', [$s['id']]);
  $s['documents'] = arr(parse_json($s['documents'], []));
  render('apply', ['title' => 'Apply — ' . $s['name_en'], 'svc' => $s, 'fields' => array_map(fn($f) => array_merge($f, ['options' => arr(parse_json($f['options'], []))]), $fields)]);
});

// category or service by slug
get('/:slug', function () {
  $s = site_data();
  foreach ($s['cats'] as $cat) {
    if ($cat['slug'] === param('slug')) render('category', ['title' => $cat['name_en'], 'cats' => [$cat], 'crumb' => $cat['name_en'], 'heading' => $cat['name_en'], 'sub' => $cat['description'], 'single' => true]);
  }
  $svc = svc_with_cat(param('slug'));
  if (!$svc) return false;
  foreach (['documents', 'deliverables', 'faqs', 'process_steps'] as $k) $svc[$k] = arr(parse_json($svc[$k], []));
  $related = array_slice(array_values(array_filter($s['svcs'], fn($x) => $x['category_id'] === $svc['category_id'] && $x['id'] !== $svc['id'])), 0, 4);
  render('service', ['title' => $svc['name_en'], 'svc' => $svc, 'related' => $related]);
});
