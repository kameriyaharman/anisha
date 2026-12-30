<?php
// Public API: catalog, content, logins, callback leads, join requests, tracking.

function local_name(array $row, string $lang) {
  if ($lang === 'hi' && truthy($row['name_hi'] ?? null)) return $row['name_hi'];
  if (($lang === 'or' || $lang === 'od') && truthy($row['name_or'] ?? null)) return $row['name_or'];
  return $row['name_en'];
}
function form_limiter() { rate_limit('form', 8, 600, 'Too many attempts, try again in a few minutes'); }
function login_limiter() { rate_limit('login', 20, 600, 'Too many attempts, try again later'); }

// ---- catalog
get('/api/catalog', function () {
  $lang = qs('lang') ?: 'en';
  $app = qs('app') === '1';
  $cats = q('SELECT * FROM service_categories WHERE active=1 ' . ($app ? 'AND show_app=1' : '') . ' ORDER BY sort');
  $svcs = q('SELECT id, category_id, slug, name_en, name_hi, name_or, tagline, rate_text, amount_text, who_can_apply, fee, fee_mrp, processing_time, popular FROM services WHERE active=1 ORDER BY sort');
  json_out(array_map(fn($c) => [
    'id' => $c['id'], 'slug' => $c['slug'], 'name' => local_name($c, $lang), 'name_en' => $c['name_en'], 'name_hi' => $c['name_hi'], 'name_or' => $c['name_or'], 'icon' => $c['icon'], 'color' => $c['color'], 'description' => $c['description'],
    'services' => array_values(array_map(fn($s) => $s + ['name' => local_name($s, $lang)], array_filter($svcs, fn($s) => $s['category_id'] === $c['id']))),
  ], $cats));
});

get('/api/services/:slug', function () {
  $lang = qs('lang') ?: 'en';
  $s = one('SELECT s.*, c.slug AS category_slug, c.name_en AS category_name FROM services s JOIN service_categories c ON c.id=s.category_id WHERE (s.slug=? OR s.id=?) AND s.active=1', [param('slug'), param('slug')]);
  if (!$s) fail(404, 'Service not found');
  $fields = q('SELECT field_key, label, type, options, required, condition_text, sort FROM service_fields WHERE service_id=? ORDER BY sort', [$s['id']]);
  $out = $s;
  $out['name'] = local_name($s, $lang);
  foreach (['documents', 'deliverables', 'faqs', 'process_steps'] as $k) $out[$k] = parse_json($s[$k], []);
  $out['fields'] = array_map(fn($f) => array_merge($f, ['options' => parse_json($f['options'], [])]), $fields);
  json_out($out);
});

get('/api/content', function () {
  $out = new stdClass();
  foreach (q('SELECT ckey, content FROM app_content') as $x) $out->{$x['ckey']} = parse_json($x['content'], null);
  $contact = new stdClass();
  foreach (q("SELECT skey, svalue FROM settings WHERE skey IN ('phone','whatsapp','email','office_address','consent_version')") as $x) $contact->{$x['skey']} = $x['svalue'];
  $out->contact = $contact;
  json_out($out);
});

get('/api/payment-info', function () { json_out(payment_info()); });

get('/api/translations', function () {
  $out = ['en' => new stdClass(), 'hi' => new stdClass(), 'or' => new stdClass()];
  foreach (q('SELECT tkey, en, hi, od FROM translations') as $t) {
    $out['en']->{$t['tkey']} = $t['en'];
    $out['hi']->{$t['tkey']} = truthy($t['hi']) ? $t['hi'] : $t['en'];
    $out['or']->{$t['tkey']} = truthy($t['od']) ? $t['od'] : $t['en'];
  }
  json_out($out);
});

get('/api/statuses', function () { json_out(STATUSES); });

// ---- callback lead
post('/api/leads/callback', function () {
  form_limiter();
  $m = norm_mobile(b('mobile'));
  if (!truthy(b('name')) || strlen($m) !== 10) fail(400, 'Please enter your name and a valid 10-digit mobile number');
  insert('callback_leads', ['name' => cut(b('name'), 120), 'mobile' => $m, 'service' => cut(or_(b('service'), ''), 120), 'city' => cut(or_(b('city'), ''), 80), 'source' => or_(b('source'), 'website')]);
  ok(['message' => 'Thank you! Our expert will call you within 30 minutes (Mon–Sat 9:30 AM – 7 PM).']);
});

// ---- Join Our Staff
post('/api/join', function () {
  form_limiter();
  $m = norm_mobile(b('mobile'));
  if (!truthy(b('name')) || strlen($m) !== 10) fail(400, 'Please enter your name and a valid 10-digit mobile number');
  $c = fn($k, $n) => truthy(b($k)) ? cut(b($k), $n) : null;
  insert('staff_applications', ['name' => $c('name', 120), 'mobile' => $m, 'email' => $c('email', 160), 'city' => $c('city', 80), 'position' => $c('position', 80), 'qualification' => $c('qualification', 120), 'experience' => $c('experience', 60), 'message' => $c('message', 2000)]);
  ok(['message' => 'Thank you for your interest! Our team will review your details and contact you.']);
});

// tells the user which login screen to use when the account exists under another role
function role_hint($login, array $wantRoles): ?string {
  $l = trim(str($login ?? ''));
  $u = one('SELECT role FROM users WHERE deleted_at IS NULL AND (mobile=? OR email=? OR code=?) LIMIT 1', [norm_mobile($l) ?: '-', mb_strtolower($l), mb_strtoupper($l)]);
  if (!$u || in_array($u['role'], $wantRoles, true)) return null;
  if ($u['role'] === 'customer') return 'This number is registered as a customer. Please use Customer Login (website /login or app Login screen).';
  if ($u['role'] === 'staff') return 'This is a staff account. Please use Staff login in the ANISHA ONE app.';
  return 'This is an admin account. Please login at /admin.';
}

function user_out(array $u): array { return ['id' => $u['id'], 'code' => $u['code'], 'name' => $u['name'], 'mobile' => $u['mobile'], 'email' => $u['email'], 'language' => $u['language'], 'role' => $u['role']]; }
function pw_ok($pw, $hash): bool { return is_string($hash) && $hash !== '' && password_verify(str($pw ?? ''), $hash); }
function pw_hash($pw): string { return password_hash(str($pw), PASSWORD_BCRYPT, ['cost' => 10]); }

// ---- customer: mobile + password
post('/api/auth/register', function () {
  login_limiter();
  $m = norm_mobile(b('mobile'));
  if (strlen($m) !== 10) fail(400, 'Enter a valid 10-digit mobile number');
  if (!truthy(b('name')) || trim(str(b('name'))) === '') fail(400, 'Full name is required');
  if (!truthy(b('password')) || mb_strlen(str(b('password'))) < 4) fail(400, 'Password must be at least 4 characters');
  if (!truthy(b('consent'))) fail(400, 'Please agree to the Terms & Privacy Policy');
  $ex = one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [$m]);
  if ($ex && truthy($ex['password_hash'])) fail(400, 'This mobile number is already registered. Please login.');
  if ($ex) fail(400, 'This mobile number already has an account created by our office. Please call 8908090002 to get your password.');
  $id = insert('users', ['role' => 'customer', 'code' => next_customer_code(), 'name' => cut(b('name'), 120), 'mobile' => $m, 'email' => or_(b('email'), null), 'password_hash' => pw_hash(b('password')), 'language' => in_array(b('language'), ['en', 'hi', 'or'], true) ? b('language') : 'en']);
  insert('user_profiles', ['user_id' => $id, 'city' => or_(b('city'), null), 'district' => or_(b('district'), null), 'state' => or_(b('state'), null)]);
  $user = one('SELECT * FROM users WHERE id=?', [$id]);
  $cv = one("SELECT svalue FROM settings WHERE skey='consent_version'");
  insert('consent_records', ['user_id' => $user['id'], 'version' => $cv ? $cv['svalue'] : 'v1.2', 'purpose' => 'Account creation & processing of service requests', 'ip' => client_ip()]);
  update('users', $user['id'], ['last_login_at' => now_sql()]);
  $token = sign_user($user);
  set_cookie_token($token);
  json_out(['token' => $token, 'user' => user_out($user)]);
});

post('/api/auth/login', function () {
  login_limiter();
  $m = norm_mobile(b('mobile'));
  $u = one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [$m]);
  if (!$u) { $h = role_hint(b('mobile'), ['customer']); if ($h) fail(400, $h); }
  if ($u && !truthy($u['password_hash'])) fail(400, 'Password not set for this number yet. Please call 8908090002 — our office will share your password.');
  if (!$u || !pw_ok(b('password'), $u['password_hash'])) fail(401, 'Wrong mobile number or password');
  if ($u['status'] !== 'active') fail(403, 'Account disabled — please contact support');
  update('users', $u['id'], ['last_login_at' => now_sql()]);
  $token = sign_user($u);
  set_cookie_token($token);
  json_out(['token' => $token, 'user' => user_out($u)]);
});

post('/api/auth/logout', function () { clear_cookie_token(); ok(); });

// ---- staff login (Staff ID / mobile + password)
post('/api/auth/staff/login', function () {
  global $REQ;
  login_limiter();
  $l = trim(str(b('login') ?? ''));
  $u = one("SELECT * FROM users WHERE role IN ('staff','teamlead') AND deleted_at IS NULL AND (code=? OR mobile=? OR email=?)", [mb_strtoupper($l), norm_mobile($l), mb_strtolower($l)]);
  if (!$u) { $h = role_hint($l, ['staff', 'teamlead']); if ($h) fail(400, $h); }
  if (!$u || !truthy($u['password_hash']) || !pw_ok(b('password'), $u['password_hash'])) {
    insert('audit_logs', ['actor' => $l !== '' ? $l : 'unknown', 'action' => 'Failed staff login', 'ip' => client_ip()]);
    fail(401, 'Wrong Staff ID / mobile or password');
  }
  if ($u['status'] !== 'active') fail(403, 'Account disabled — contact admin');
  update('users', $u['id'], ['last_login_at' => now_sql()]);
  $REQ['user'] = $u;
  audit('Staff login', 'user', $u['id']);
  json_out(['token' => sign_user($u), 'user' => user_out($u)]);
});

// ---- admin / team lead login (mobile or email + password)
post('/api/auth/admin/login', function () {
  global $REQ;
  login_limiter();
  $l = trim(str(or_(b('login'), or_(b('email'), ''))));
  $u = one("SELECT * FROM users WHERE role IN ('admin','teamlead') AND deleted_at IS NULL AND (mobile=? OR email=?)", [norm_mobile($l) ?: '-', mb_strtolower($l)]);
  if (!$u) { $h = role_hint($l, ['admin', 'teamlead']); if ($h) fail(400, $h); }
  if (!$u || !pw_ok(b('password'), $u['password_hash'] ?? '')) {
    insert('audit_logs', ['actor' => $l !== '' ? $l : 'unknown', 'action' => 'Failed admin login', 'ip' => client_ip()]);
    fail(401, 'Wrong mobile / email or password');
  }
  if ($u['status'] !== 'active') fail(403, 'Account disabled');
  update('users', $u['id'], ['last_login_at' => now_sql()]);
  $REQ['user'] = $u;
  audit('Admin login', 'user', $u['id']);
  json_out(['token' => sign_user($u), 'user' => user_out($u)]);
});

// ---- public tracking
get('/api/track', function () {
  form_limiter();
  $appNo = mb_strtoupper(trim(str(qs('app_no', ''))));
  $m = norm_mobile(qs('mobile'));
  $a = one('SELECT a.id, a.app_no, a.status, a.submitted_at, a.customer_remark, a.pending_docs, s.name_en AS service, u.mobile
    FROM applications a JOIN services s ON s.id=a.service_id JOIN users u ON u.id=a.customer_id WHERE a.app_no=? AND a.deleted_at IS NULL', [$appNo]);
  if (!$a || $a['mobile'] !== $m) fail(404, 'No application found for this ID and mobile number');
  $history = q('SELECT status, remark, created_at FROM application_status_history WHERE application_id=? ORDER BY id', [$a['id']]);
  unset($a['mobile'], $a['id']);
  $a['pending_docs'] = parse_json($a['pending_docs'], []);
  $a['history'] = $history;
  json_out($a);
});
