<?php
// Admin CRM API (/api/admin) — admin + team lead (checked in index.php); some routes admin only.

function admin_only() { require_role('admin'); }
function like($s) { return '%' . str($s) . '%'; }
// Copies the listed keys that were sent; empty strings become NULL.
function pick(array $o, array $keys): array { $x = []; foreach ($keys as $k) if (array_key_exists($k, $o)) $x[$k] = $o[$k] === '' ? null : $o[$k]; return $x; }
function pick_body(array $keys): array { return pick(body(), $keys); }
function json_fields(array $s, array $keys): array { foreach ($keys as $k) $s[$k] = parse_json($s[$k] ?? null, []); return $s; }
const SVC_JSON = ['documents', 'deliverables', 'faqs', 'process_steps'];

// =============================================================== dashboard
get('/api/admin/dashboard', function () {
  $m1 = "DATE_FORMAT(CURDATE(),'%Y-%m-01')";
  $k = one("SELECT
    (SELECT COUNT(*) FROM users WHERE role='customer' AND deleted_at IS NULL) AS customers,
    (SELECT COUNT(*) FROM users WHERE role='customer' AND deleted_at IS NULL AND created_at >= $m1) AS customers_month,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND submitted_at >= $m1) + (SELECT COUNT(*) FROM callback_leads WHERE created_at >= $m1) AS leads_month,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status='Request Received') AS new_apps,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND DATE(submitted_at)=CURDATE()) AS new_today,
    (SELECT COUNT(*) FROM staff_applications WHERE status='New') AS join_new,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status IN ('Request Received','Under Review','Documents Required','Partner Assigned','Processing')) AS pending,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status='Documents Required') AS docs_required,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status='Completed' AND completed_at >= $m1) AS completed_month,
    (SELECT COALESCE(SUM(paid_amount),0) FROM payments WHERE paid_at >= $m1) AS fees_month,
    (SELECT COALESCE(SUM(commission),0) FROM commissions WHERE created_at >= $m1) AS commission_month");
  $revenue = q("SELECT c.name_en AS category, c.slug,
      COALESCE((SELECT SUM(p.paid_amount) FROM payments p JOIN applications a ON a.id=p.application_id JOIN services s ON s.id=a.service_id WHERE s.category_id=c.id AND p.paid_at >= $m1),0)
    + COALESCE((SELECT SUM(cm.commission) FROM commissions cm JOIN applications a ON a.id=cm.application_id JOIN services s ON s.id=a.service_id WHERE s.category_id=c.id AND cm.created_at >= $m1),0) AS amount
    FROM service_categories c ORDER BY c.sort");
  $staff = q("SELECT u.id, u.name, sp.department,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.deleted_at IS NULL) AS assigned,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.status='Completed') AS completed,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.status NOT IN ('Completed','Rejected','Cancelled')) AS pending
    FROM users u LEFT JOIN staff_profiles sp ON sp.user_id=u.id WHERE u.role='staff' AND u.deleted_at IS NULL ORDER BY u.name");
  $partners = q("SELECT p.id, p.name, COUNT(a.id) AS cases, SUM(a.status='Completed') AS done,
      (SELECT COALESCE(SUM(c.commission),0) FROM commissions c WHERE c.partner_id=p.id) AS commission
    FROM partners p LEFT JOIN applications a ON a.partner_id=p.id AND a.deleted_at IS NULL GROUP BY p.id HAVING cases > 0 ORDER BY cases DESC");
  $pending = q("SELECT status, COUNT(*) AS count, DATEDIFF(NOW(), MIN(updated_at)) AS oldest_days FROM applications
    WHERE deleted_at IS NULL AND status IN ('Request Received','Under Review','Documents Required','Partner Assigned','Processing') GROUP BY status
    ORDER BY FIELD(status,'Request Received','Under Review','Documents Required','Partner Assigned','Processing')");
  json_out(['kpi' => $k, 'revenue' => $revenue, 'staff' => $staff, 'partners' => $partners, 'pending' => $pending]);
});

// =============================================================== applications / leads
get('/api/admin/applications', function () {
  $sql = APP_SELECT . ' WHERE a.deleted_at IS NULL';
  $p = [];
  $tab = qs('tab') ?: 'all';
  if ($tab === 'unassigned') $sql .= ' AND a.assigned_staff_id IS NULL';
  elseif ($tab === 'others') $sql .= " AND c.slug NOT IN ('loans','insurance','tax','gst','business','property')";
  elseif ($tab !== 'all') { $sql .= ' AND c.slug=?'; $p[] = $tab; }
  if (truthy(qs('status'))) { $sql .= ' AND a.status=?'; $p[] = qs('status'); }
  if (truthy(qs('staff'))) { $sql .= ' AND a.assigned_staff_id=?'; $p[] = qs('staff'); }
  if (truthy(qs('customer'))) { $sql .= ' AND a.customer_id=?'; $p[] = qs('customer'); }
  if (truthy(qs('q'))) { $sql .= ' AND (a.app_no LIKE ? OR cu.name LIKE ? OR cu.mobile LIKE ? OR cu.code LIKE ?)'; $l = like(qs('q')); array_push($p, $l, $l, $l, $l); }
  $sql .= ' ORDER BY a.id DESC LIMIT 500';
  $rows = array_map('shape_app', q($sql, $p));
  $counts = new stdClass();
  foreach (q("SELECT c.slug, COUNT(*) AS n FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id
    WHERE a.deleted_at IS NULL AND a.status NOT IN ('Completed','Rejected','Cancelled') GROUP BY c.slug") as $c) $counts->{$c['slug']} = $c['n'];
  $un = one("SELECT COUNT(*) AS n FROM applications WHERE deleted_at IS NULL AND assigned_staff_id IS NULL AND status NOT IN ('Completed','Rejected','Cancelled')");
  $all = one("SELECT COUNT(*) AS n FROM applications WHERE deleted_at IS NULL AND status NOT IN ('Completed','Rejected','Cancelled')");
  json_out(['rows' => $rows, 'counts' => $counts, 'unassigned' => $un['n'], 'open' => $all['n']]);
});

get('/api/admin/applications/:id', function () {
  $a = load_application(param('id'), true);
  if (!$a) fail(404, 'Not found');
  $a['assignments'] = q('SELECT aa.*, u.name AS staff_name, b.name AS by_name FROM application_assignments aa JOIN users u ON u.id=aa.staff_id LEFT JOIN users b ON b.id=aa.assigned_by WHERE aa.application_id=? ORDER BY aa.id DESC', [$a['id']]);
  json_out($a);
});

post('/api/admin/applications', function () {
  $m = norm_mobile(b('mobile'));
  if (strlen($m) !== 10 || !truthy(b('name')) || !truthy(b('service_id'))) fail(400, 'Customer name, 10-digit mobile and service are required');
  $cu = one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [$m]);
  if (!$cu) {
    $id = insert('users', ['role' => 'customer', 'code' => next_customer_code(), 'name' => b('name'), 'mobile' => $m, 'language' => or_(b('language'), 'en')]);
    insert('user_profiles', ['user_id' => $id, 'city' => or_(b('city'), null), 'district' => or_(b('district'), null)]);
    $cu = ['id' => $id];
  }
  $s = one('SELECT * FROM services WHERE id=?', [b('service_id')]);
  $app_no = next_app_no();
  $src = or_(b('source'), 'office');
  $id = insert('applications', ['app_no' => $app_no, 'customer_id' => $cu['id'], 'service_id' => $s['id'], 'form_data' => or_(b('form_data'), new stdClass()), 'amount' => num_or_null(b('amount')), 'fee' => $s['fee'], 'source' => $src, 'priority' => or_(b('priority'), 'Normal')]);
  add_history($id, 'Request Received', ['remark' => 'Created by ' . user()['name'] . " ($src)", 'user' => user()]);
  audit("Created application $app_no", 'application', $id);
  ok(['id' => $id, 'app_no' => $app_no]);
});

post('/api/admin/applications/bulk-assign', function () {
  $ids = b('ids', []); $staff_id = b('staff_id');
  if (!truthy($staff_id) || !is_array($ids) || !count($ids)) fail(400, 'Select applications and a staff member');
  foreach ($ids as $id) {
    $a = one('SELECT * FROM applications WHERE id=?', [$id]);
    if (!$a) continue;
    $data = ['assigned_staff_id' => $staff_id];
    if ($a['status'] === 'Request Received') $data['status'] = 'Under Review';
    update('applications', $id, $data);
    exec_sql('UPDATE application_assignments SET active=0 WHERE application_id=?', [$id]);
    insert('application_assignments', ['application_id' => $id, 'staff_id' => $staff_id, 'assigned_by' => user()['id']]);
    if (isset($data['status'])) { add_history($id, $data['status'], ['remark' => 'Assigned to our expert', 'user' => user()]); notify($a['customer_id'], ['title' => 'Application update', 'body' => "{$a['app_no']} moved to Under Review", 'type' => 'application']); }
  }
  notify($staff_id, ['title' => 'Applications assigned', 'body' => count($ids) . ' application(s) assigned to you', 'type' => 'assignment']);
  audit('Bulk assigned ' . count($ids) . " applications → staff $staff_id", 'application', null);
  ok();
});

post('/api/admin/applications/:id/assign', function () {
  $a = one('SELECT * FROM applications WHERE id=?', [param('id')]);
  if (!$a) fail(404, 'Not found');
  $data = [];
  foreach (['assigned_staff_id', 'partner_id', 'lender_id', 'dsa_code_id'] as $k) if (bset($k)) $data[$k] = or_(b($k), null);
  if (truthy(b('priority'))) $data['priority'] = b('priority');
  if (bset('amount')) $data['amount'] = or_(b('amount'), null);
  if (bset('fee')) $data['fee'] = or_(b('fee'), 0);
  if (truthy($data['lender_id'] ?? null) && !truthy($data['dsa_code_id'] ?? null)) {
    $d = one('SELECT id FROM dsa_codes WHERE lender_id=? AND active=1 ORDER BY id LIMIT 1', [$data['lender_id']]);
    if ($d) $data['dsa_code_id'] = $d['id'];
  }
  $newStatus = null;
  if (truthy($data['partner_id'] ?? null) && in_array($a['status'], ['Request Received', 'Under Review'], true)) $newStatus = 'Partner Assigned';
  elseif (truthy($data['assigned_staff_id'] ?? null) && $a['status'] === 'Request Received') $newStatus = 'Under Review';
  if ($newStatus) $data['status'] = $newStatus;
  update('applications', $a['id'], $data);
  if (truthy($data['assigned_staff_id'] ?? null) && !same($data['assigned_staff_id'], $a['assigned_staff_id'])) {
    exec_sql('UPDATE application_assignments SET active=0 WHERE application_id=?', [$a['id']]);
    insert('application_assignments', ['application_id' => $a['id'], 'staff_id' => $data['assigned_staff_id'], 'assigned_by' => user()['id']]);
    $st = one('SELECT name FROM users WHERE id=?', [$data['assigned_staff_id']]);
    notify($data['assigned_staff_id'], ['title' => 'New application assigned', 'body' => "{$a['app_no']} assigned to you", 'type' => 'assignment']);
    audit("Assigned {$a['app_no']} → " . ($st ? $st['name'] : $data['assigned_staff_id']), 'application', $a['id']);
  }
  if ($newStatus) {
    add_history($a['id'], $newStatus, ['remark' => $newStatus === 'Under Review' ? 'Assigned to our expert' : 'Authorized partner assigned', 'user' => user()]);
    if (b('notify') !== false) notify($a['customer_id'], ['title' => 'Application update', 'body' => "{$a['app_no']} moved to $newStatus", 'type' => 'application', 'channel' => 'push+sms']);
  }
  audit("Updated assignment {$a['app_no']}", 'application', $a['id']);
  ok();
});

post('/api/admin/applications/:id/status', function () {
  $a = one('SELECT * FROM applications WHERE id=?', [param('id')]);
  if (!$a) fail(404, 'Not found');
  if (!in_array(b('status'), STATUSES, true)) fail(400, 'Invalid status');
  $data = ['status' => b('status')];
  if (bset('remark')) $data['customer_remark'] = or_(b('remark'), null);
  if (truthy(b('internal_note'))) $data['internal_note'] = b('internal_note');
  if (is_array(b('pending_docs'))) $data['pending_docs'] = b('pending_docs');
  if (b('status') === 'Completed') $data['completed_at'] = now_sql();
  update('applications', $a['id'], $data);
  add_history($a['id'], b('status'), ['remark' => or_(b('remark'), null), 'internal' => or_(b('internal_note'), null), 'user' => user()]);
  if (b('notify') !== false) notify($a['customer_id'], ['title' => 'Application update', 'body' => "{$a['app_no']} moved to " . b('status') . (truthy(b('remark')) ? ' — ' . str(b('remark')) : ''), 'type' => 'application', 'channel' => 'push+sms']);
  audit('Status → ' . b('status') . " ({$a['app_no']})", 'application', $a['id']);
  ok();
});

del('/api/admin/applications/:id', function () {
  admin_only();
  update('applications', param('id'), ['deleted_at' => now_sql()]);
  audit('Deleted (soft) application', 'application', param('id'));
  ok();
});

// =============================================================== customers
get('/api/admin/customers', function () {
  $sql = "SELECT u.id, u.code, u.name, u.mobile, u.email, u.language, u.status, u.created_at, u.delete_requested_at, p.district, p.city,
    (SELECT COUNT(*) FROM applications a WHERE a.customer_id=u.id AND a.deleted_at IS NULL) AS apps,
    (SELECT GROUP_CONCAT(DISTINCT s.name_en SEPARATOR ', ') FROM applications a JOIN services s ON s.id=a.service_id WHERE a.customer_id=u.id AND a.deleted_at IS NULL) AS services,
    (SELECT GROUP_CONCAT(DISTINCT st.name SEPARATOR ', ') FROM applications a JOIN users st ON st.id=a.assigned_staff_id WHERE a.customer_id=u.id AND a.deleted_at IS NULL) AS staff_names
    FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.role='customer' AND u.deleted_at IS NULL";
  $p = [];
  if (truthy(qs('q'))) { $sql .= ' AND (u.name LIKE ? OR u.mobile LIKE ? OR u.code LIKE ? OR p.district LIKE ?)'; $l = like(qs('q')); array_push($p, $l, $l, $l, $l); }
  if (truthy(qs('deletion'))) $sql .= ' AND u.delete_requested_at IS NOT NULL';
  if (truthy(qs('service_id'))) { $sql .= ' AND u.id IN (SELECT customer_id FROM applications WHERE service_id=? AND deleted_at IS NULL)'; $p[] = qs('service_id'); }
  if (truthy(qs('category_id'))) { $sql .= ' AND u.id IN (SELECT a.customer_id FROM applications a JOIN services s ON s.id=a.service_id WHERE s.category_id=? AND a.deleted_at IS NULL)'; $p[] = qs('category_id'); }
  if (truthy(qs('staff_id'))) { $sql .= ' AND u.id IN (SELECT customer_id FROM applications WHERE assigned_staff_id=? AND deleted_at IS NULL)'; $p[] = qs('staff_id'); }
  $sql .= ' ORDER BY u.id DESC LIMIT 500';
  json_out(q($sql, $p));
});

get('/api/admin/customers-by-service', function () {
  json_out(q('SELECT s.id, s.name_en AS service, c.name_en AS category, COUNT(DISTINCT a.customer_id) AS customers, COUNT(a.id) AS applications
    FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id WHERE a.deleted_at IS NULL GROUP BY s.id ORDER BY c.sort, s.sort'));
});
get('/api/admin/customers-by-staff', function () {
  json_out(q("SELECT u.id, u.code, u.name, sp.department, COUNT(DISTINCT a.customer_id) AS customers, COUNT(a.id) AS applications,
      (SELECT COUNT(*) FROM staff_leads l WHERE l.staff_id=u.id) AS leads
    FROM users u LEFT JOIN staff_profiles sp ON sp.user_id=u.id LEFT JOIN applications a ON a.assigned_staff_id=u.id AND a.deleted_at IS NULL
    WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL GROUP BY u.id ORDER BY u.name"));
});

get('/api/admin/customers/:id', function () {
  $u = one("SELECT u.*, p.city, p.district, p.state, p.pin, p.address FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=? AND u.role='customer'", [param('id')]);
  if (!$u) fail(404, 'Not found');
  unset($u['password_hash'], $u['totp_secret']);
  $u['applications'] = array_map('shape_app', q(APP_SELECT . ' WHERE a.customer_id=? AND a.deleted_at IS NULL ORDER BY a.id DESC', [$u['id']]));
  $u['documents'] = q('SELECT d.*, a.app_no FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.customer_id=? AND d.deleted_at IS NULL ORDER BY d.id DESC', [$u['id']]);
  $u['consents'] = q('SELECT * FROM consent_records WHERE user_id=? ORDER BY id DESC', [$u['id']]);
  $u['payments'] = q('SELECT * FROM payments WHERE customer_id=? ORDER BY id DESC', [$u['id']]);
  audit("Viewed customer {$u['code']}", 'user', $u['id']);
  json_out($u);
});

put('/api/admin/customers/:id', function () {
  $ud = [];
  foreach (['name', 'email', 'language', 'status'] as $k) if (bset($k)) $ud[$k] = b($k);
  if (truthy(b('mobile'))) $ud['mobile'] = norm_mobile(b('mobile'));
  update('users', param('id'), $ud);
  $pd = [];
  foreach (['city', 'district', 'state', 'pin', 'address'] as $k) if (bset($k)) $pd[$k] = b($k);
  if ($pd) {
    $ex = one('SELECT user_id FROM user_profiles WHERE user_id=?', [param('id')]);
    if ($ex) update('user_profiles', param('id'), $pd, 'user_id'); else insert('user_profiles', ['user_id' => param('id')] + $pd);
  }
  audit('Updated customer', 'user', param('id'));
  ok();
});

post('/api/admin/customers/:id/reset-password', function () {
  $u = one("SELECT id, code FROM users WHERE id=? AND role='customer'", [param('id')]);
  if (!$u) fail(404, 'Not found');
  $password = bin2hex(random_bytes(4));
  update('users', $u['id'], ['password_hash' => pw_hash($password)]);
  audit("Reset customer password {$u['code']}", 'user', $u['id']);
  ok(['password' => $password]);
});

// Admin sets any user's password (customer, staff, team lead, admin)
post('/api/admin/users/:id/password', function () {
  admin_only();
  $u = one('SELECT id, code, name, role FROM users WHERE id=? AND deleted_at IS NULL', [param('id')]);
  if (!$u) fail(404, 'User not found');
  $pw = str(or_(b('password'), ''));
  if (mb_strlen($pw) < 4) fail(400, 'Password must be at least 4 characters');
  update('users', $u['id'], ['password_hash' => pw_hash($pw)]);
  audit("Changed password of {$u['role']} " . (truthy($u['code']) ? $u['code'] : $u['name']), 'user', $u['id']);
  ok();
});

get('/api/admin/admins', function () {
  admin_only();
  json_out(q("SELECT id, code, name, mobile, email, role, status, last_login_at FROM users WHERE role='admin' AND deleted_at IS NULL ORDER BY id"));
});

post('/api/admin/customers/:id/approve-deletion', function () {
  admin_only();
  $u = one("SELECT * FROM users WHERE id=? AND role='customer'", [param('id')]);
  if (!$u) fail(404, 'Not found');
  // soft delete + anonymise personal data; financial records retained as per rules
  update('users', $u['id'], ['deleted_at' => now_sql(), 'status' => 'deleted', 'name' => 'Deleted customer', 'email' => null, 'mobile' => null]);
  exec_sql('UPDATE user_profiles SET address=NULL, pin=NULL, dob=NULL WHERE user_id=?', [$u['id']]);
  audit("Approved deletion of {$u['code']}", 'user', $u['id']);
  ok();
});

// =============================================================== documents
get('/api/admin/documents', function () {
  $sql = 'SELECT d.id, d.doc_type, d.original_name, d.status, d.mime, d.size, d.created_at, (d.stored_name IS NOT NULL) AS has_file, a.app_no, u.name AS customer_name, u.code AS customer_code
    FROM documents d LEFT JOIN applications a ON a.id=d.application_id JOIN users u ON u.id=d.customer_id WHERE d.deleted_at IS NULL';
  $p = [];
  if (truthy(qs('q'))) { $sql .= ' AND (a.app_no LIKE ? OR u.name LIKE ? OR d.doc_type LIKE ? OR d.original_name LIKE ?)'; $l = like(qs('q')); array_push($p, $l, $l, $l, $l); }
  if (truthy(qs('status'))) { $sql .= ' AND d.status=?'; $p[] = qs('status'); }
  $sql .= ' ORDER BY d.id DESC LIMIT 500';
  json_out(q($sql, $p));
});
get('/api/admin/document-access-logs', function () {
  json_out(q('SELECT l.*, u.name AS user_name, u.role AS user_role, d.original_name, d.doc_type, a.app_no FROM document_access_logs l
    LEFT JOIN users u ON u.id=l.user_id JOIN documents d ON d.id=l.document_id LEFT JOIN applications a ON a.id=d.application_id ORDER BY l.id DESC LIMIT 300'));
});
post('/api/admin/documents/:id/verify', function () {
  $status = in_array(b('status'), ['Verified', 'Rejected', 'Final', 'Uploaded'], true) ? b('status') : 'Verified';
  $d = one('SELECT * FROM documents WHERE id=?', [param('id')]);
  if (!$d) fail(404, 'Not found');
  update('documents', $d['id'], ['status' => $status, 'remark' => or_(b('remark'), null)]);
  insert('document_access_logs', ['document_id' => $d['id'], 'user_id' => user()['id'], 'action' => strtolower($status), 'ip' => client_ip()]);
  if ($status === 'Rejected') notify($d['customer_id'], ['title' => 'Document reupload needed', 'body' => "{$d['doc_type']}: " . str(or_(b('remark'), 'please upload a clear copy')), 'type' => 'document']);
  ok();
});
post('/api/admin/applications/:id/documents', function () {
  $file = uploaded_file();
  $a = one('SELECT * FROM applications WHERE id=?', [param('id')]);
  if (!$a || !$file) fail(400, 'Choose a file');
  $id = insert('documents', ['application_id' => $a['id'], 'customer_id' => $a['customer_id'], 'doc_type' => cut(or_(b('doc_type'), 'Document'), 80), 'original_name' => $file['originalname'], 'stored_name' => storage_save($file['buffer']), 'mime' => $file['mimetype'], 'size' => $file['size'], 'status' => truthy(b('final')) ? 'Final' : 'Uploaded', 'uploaded_by' => user()['id']]);
  insert('document_access_logs', ['document_id' => $id, 'user_id' => user()['id'], 'action' => 'uploaded (admin)', 'ip' => client_ip()]);
  if (truthy(b('final'))) notify($a['customer_id'], ['title' => 'Document ready', 'body' => str(b('doc_type')) . " for {$a['app_no']} is ready in My Documents", 'type' => 'document']);
  ok(['id' => $id]);
});

// =============================================================== staff & roles
get('/api/admin/staff', function () {
  json_out(q("SELECT u.id, u.code, u.name, u.mobile, u.email, u.role, u.status, u.last_login_at, s.department, s.services_handled, s.designation,
     (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.status NOT IN ('Completed','Rejected','Cancelled')) AS open_cases
    FROM users u LEFT JOIN staff_profiles s ON s.user_id=u.id WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL ORDER BY u.code"));
});
post('/api/admin/staff', function () {
  admin_only();
  if (!truthy(b('name')) || !truthy(b('mobile'))) fail(400, 'Name and mobile are required');
  $password = truthy(b('password')) ? str(b('password')) : b64u(random_bytes(5));
  $code = next_staff_code();
  $id = insert('users', ['role' => b('role') === 'teamlead' ? 'teamlead' : 'staff', 'code' => $code, 'name' => b('name'), 'mobile' => norm_mobile(b('mobile')), 'email' => or_(b('email'), null), 'password_hash' => pw_hash($password)]);
  insert('staff_profiles', ['user_id' => $id, 'department' => or_(b('department'), null), 'services_handled' => or_(b('services_handled'), null), 'designation' => or_(b('designation'), null)]);
  audit("Created staff login $code (" . str(b('name')) . ')', 'user', $id);
  ok(['id' => $id, 'code' => $code, 'password' => $password]);
});
put('/api/admin/staff/:id', function () {
  admin_only();
  $ud = [];
  foreach (['name', 'email', 'status'] as $k) if (bset($k)) $ud[$k] = b($k);
  if (truthy(b('role'))) $ud['role'] = b('role') === 'teamlead' ? 'teamlead' : 'staff';
  if (truthy(b('mobile'))) $ud['mobile'] = norm_mobile(b('mobile'));
  update('users', param('id'), $ud);
  $sd = [];
  foreach (['department', 'services_handled', 'designation'] as $k) if (bset($k)) $sd[$k] = b($k);
  if ($sd) {
    $ex = one('SELECT user_id FROM staff_profiles WHERE user_id=?', [param('id')]);
    if ($ex) update('staff_profiles', param('id'), $sd, 'user_id'); else insert('staff_profiles', ['user_id' => param('id')] + $sd);
  }
  audit('Updated staff', 'user', param('id'));
  ok();
});
post('/api/admin/staff/:id/reset-password', function () {
  admin_only();
  $password = b64u(random_bytes(5));
  update('users', param('id'), ['password_hash' => pw_hash($password)]);
  audit('Reset staff password', 'user', param('id'));
  ok(['password' => $password]);
});

get('/api/admin/roles', function () {
  json_out(['roles' => q('SELECT * FROM roles ORDER BY id'), 'perms' => q('SELECT p.*, r.name AS role FROM permissions p JOIN roles r ON r.id=p.role_id')]);
});
put('/api/admin/roles', function () {
  admin_only();
  $role = b('role'); $perm_key = b('perm_key'); $scope = b('scope');
  $ro = one('SELECT id FROM roles WHERE name=?', [$role]);
  if (!$ro || $role === 'admin') fail(400, 'Admin permissions are fixed');
  if (!truthy($scope) || $scope === 'none') exec_sql('DELETE FROM permissions WHERE role_id=? AND perm_key=?', [$ro['id'], $perm_key]);
  else exec_sql('INSERT INTO permissions (role_id, perm_key, scope) VALUES (?,?,?) ON DUPLICATE KEY UPDATE scope=VALUES(scope)', [$ro['id'], $perm_key, $scope]);
  audit("Permission $role.$perm_key → " . (truthy($scope) ? $scope : 'none'), 'role', $ro['id']);
  ok();
});

// =============================================================== categories / services / forms
const CAT_FIELDS = ['slug', 'name_en', 'name_hi', 'name_or', 'icon', 'color', 'description', 'show_web', 'show_app', 'sort', 'active'];
get('/api/admin/categories', function () {
  json_out(q('SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id=c.id) AS services FROM service_categories c ORDER BY c.sort'));
});
post('/api/admin/categories', function () {
  admin_only();
  if (!truthy(b('name_en')) || !truthy(b('slug'))) fail(400, 'Name and slug required');
  $id = insert('service_categories', pick_body(CAT_FIELDS));
  audit('Created category ' . str(b('name_en')), 'category', $id);
  ok(['id' => $id]);
});
put('/api/admin/categories/:id', function () {
  admin_only();
  update('service_categories', param('id'), pick_body(CAT_FIELDS));
  audit('Updated category', 'category', param('id'));
  ok();
});

const SVC_FIELDS = ['category_id', 'slug', 'name_en', 'name_hi', 'name_or', 'tagline', 'about', 'eligibility', 'rate_text', 'amount_text', 'who_can_apply', 'fee', 'fee_mrp', 'gst_pct', 'govt_fee_text', 'processing_time', 'documents', 'deliverables', 'faqs', 'process_steps', 'compliance_note', 'tags', 'popular', 'active', 'sort'];
get('/api/admin/services', function () {
  $p = [];
  $sql = 'SELECT s.*, c.name_en AS category_name, (SELECT COUNT(*) FROM service_fields f WHERE f.service_id=s.id) AS field_count FROM services s JOIN service_categories c ON c.id=s.category_id';
  if (truthy(qs('category'))) { $sql .= ' WHERE s.category_id=?'; $p[] = qs('category'); }
  $sql .= ' ORDER BY c.sort, s.sort';
  json_out(array_map(fn($s) => json_fields($s, SVC_JSON), q($sql, $p)));
});
get('/api/admin/services/:id', function () {
  $s = one('SELECT * FROM services WHERE id=?', [param('id')]);
  if (!$s) fail(404, 'Not found');
  $fields = q('SELECT * FROM service_fields WHERE service_id=? ORDER BY sort', [$s['id']]);
  $out = json_fields($s, SVC_JSON);
  $out['fields'] = array_map(fn($f) => array_merge($f, ['options' => parse_json($f['options'], [])]), $fields);
  json_out($out);
});
function save_fields($serviceId, $fields): void {
  if (!is_array($fields)) return;
  exec_sql('DELETE FROM service_fields WHERE service_id=?', [$serviceId]);
  $i = 0;
  foreach ($fields as $f) {
    $f = is_object($f) ? (array) $f : (array) $f;
    if (!truthy($f['label'] ?? null)) continue;
    $key = truthy($f['field_key'] ?? null) ? $f['field_key'] : substr(preg_replace('/^_|_$/', '', preg_replace('/[^a-z0-9]+/', '_', mb_strtolower(str($f['label'])))), 0, 60);
    $opts = $f['options'] ?? null;
    $opts = is_array($opts) ? $opts : array_values(array_filter(array_map('trim', explode(',', str(or_($opts, '')))), fn($x) => $x !== ''));
    insert('service_fields', ['service_id' => $serviceId, 'field_key' => $key, 'label' => $f['label'], 'type' => or_($f['type'] ?? null, 'text'), 'options' => $opts, 'required' => truthy($f['required'] ?? null) ? 1 : 0, 'condition_text' => or_($f['condition_text'] ?? null, null), 'sort' => ++$i]);
  }
}
post('/api/admin/services', function () {
  admin_only();
  $b = body();
  if (!truthy($b['name_en'] ?? null) || !truthy($b['category_id'] ?? null)) fail(400, 'Name and category required');
  if (!truthy($b['slug'] ?? null)) $b['slug'] = preg_replace('/^-|-$/', '', preg_replace('/[^a-z0-9]+/', '-', mb_strtolower(str($b['name_en']))));
  $id = insert('services', pick($b, SVC_FIELDS));
  save_fields($id, $b['fields'] ?? null);
  audit('Created service ' . str($b['name_en']), 'service', $id);
  ok(['id' => $id]);
});
put('/api/admin/services/:id', function () {
  admin_only();
  update('services', param('id'), pick_body(SVC_FIELDS));
  save_fields(param('id'), b('fields'));
  audit('Updated service ' . str(or_(b('name_en'), param('id'))), 'service', param('id'));
  ok();
});

// =============================================================== generic CRUD modules
function crud(string $path, string $table, array $fields, array $o = []): void {
  $list = $o['list'] ?? "SELECT * FROM $table t"; $search = $o['search'] ?? []; $lead = !empty($o['lead']); $order = $o['order'] ?? 'id DESC';
  $guard = function () use ($lead) { if (!$lead) admin_only(); };
  get("/api/admin/$path", function () use ($list, $search, $order) {
    $sql = $list; $p = []; $where = [];
    if (truthy(qs('q')) && $search) { $where[] = '(' . implode(' OR ', array_map(fn($c) => "$c LIKE ?", $search)) . ')'; foreach ($search as $_) $p[] = like(qs('q')); }
    if (truthy(qs('status'))) { $where[] = 't.status=?'; $p[] = qs('status'); }
    if ($where) $sql .= (preg_match('/\bWHERE\b/i', $sql) ? ' AND ' : ' WHERE ') . implode(' AND ', $where);
    $sql .= " ORDER BY $order LIMIT 500";
    json_out(q($sql, $p));
  });
  post("/api/admin/$path", function () use ($guard, $table, $fields) {
    $guard();
    $id = insert($table, pick_body($fields));
    audit("Created $table #$id", $table, $id);
    ok(['id' => $id]);
  });
  put("/api/admin/$path/:id", function () use ($guard, $table, $fields) {
    $guard();
    update($table, param('id'), pick_body($fields));
    audit("Updated $table #" . param('id'), $table, param('id'));
    ok();
  });
  del("/api/admin/$path/:id", function () use ($table) {
    admin_only();
    exec_sql("DELETE FROM $table WHERE id=?", [param('id')]);
    audit("Deleted $table #" . param('id'), $table, param('id'));
    ok();
  });
}

crud('partners', 'partners', ['name', 'type', 'services', 'registration', 'contact_person', 'phone', 'email', 'active'], [
  'list' => 'SELECT t.*, (SELECT COUNT(*) FROM applications a WHERE a.partner_id=t.id) AS cases FROM partners t', 'search' => ['t.name', 't.type', 't.services'], 'order' => 't.id']);
crud('lenders', 'lenders', ['partner_id', 'name', 'type', 'products', 'eligibility_rules', 'active'], [
  'list' => 'SELECT t.*, (SELECT GROUP_CONCAT(code) FROM dsa_codes d WHERE d.lender_id=t.id AND d.active=1) AS dsa_codes FROM lenders t', 'search' => ['t.name', 't.products'], 'order' => 't.id']);
crud('dsa-codes', 'dsa_codes', ['lender_id', 'code', 'products', 'valid_till', 'active'], [
  'list' => 'SELECT t.*, l.name AS lender_name, l.eligibility_rules FROM dsa_codes t JOIN lenders l ON l.id=t.lender_id', 'search' => ['t.code', 'l.name'], 'order' => 't.id']);
crud('commissions', 'commissions', ['application_id', 'partner_id', 'base_amount', 'commission', 'status', 'received_on', 'notes'], [
  'list' => 'SELECT t.*, a.app_no, p.name AS partner_name, u.name AS customer_name FROM commissions t LEFT JOIN applications a ON a.id=t.application_id LEFT JOIN partners p ON p.id=t.partner_id LEFT JOIN users u ON u.id=a.customer_id',
  'search' => ['a.app_no', 'p.name'], 'order' => 't.id DESC']);
crud('insurance-policies', 'insurance_policies', ['customer_id', 'application_id', 'policy_type', 'insurer', 'policy_no', 'premium', 'start_date', 'expiry_date', 'renewal_status'], [
  'list' => 'SELECT t.*, u.name AS customer_name, u.code AS customer_code FROM insurance_policies t JOIN users u ON u.id=t.customer_id', 'search' => ['u.name', 't.policy_no', 't.insurer'], 'lead' => true, 'order' => 't.expiry_date']);
crud('tax-filings', 'tax_filings', ['customer_id', 'application_id', 'return_type', 'period', 'due_date', 'status', 'ack_no'], [
  'list' => 'SELECT t.*, u.name AS customer_name, u.code AS customer_code FROM tax_filings t JOIN users u ON u.id=t.customer_id', 'search' => ['u.name', 't.return_type', 't.ack_no'], 'lead' => true, 'order' => 't.id DESC']);
crud('property-listings', 'property_listings', ['code', 'title', 'type', 'location', 'area_text', 'price_text', 'rera_no', 'owner_name', 'owner_phone', 'photos', 'map_url', 'description', 'leads', 'status'], [
  'list' => 'SELECT * FROM property_listings t', 'search' => ['t.code', 't.title', 't.location'], 'lead' => true, 'order' => 't.id DESC']);
crud('appointments', 'appointments', ['customer_id', 'customer_name', 'application_id', 'type', 'scheduled_at', 'staff_id', 'status', 'notes'], [
  'list' => 'SELECT t.*, s.name AS staff_name, u.mobile AS customer_mobile FROM appointments t LEFT JOIN users s ON s.id=t.staff_id LEFT JOIN users u ON u.id=t.customer_id', 'search' => ['t.customer_name', 't.type'], 'lead' => true, 'order' => 't.scheduled_at']);
crud('complaints', 'complaints', ['issue', 'details', 'assigned_to', 'status', 'resolution'], [
  'list' => 'SELECT t.*, u.name AS customer_name, u.mobile AS customer_mobile, a.app_no, s.name AS assigned_name FROM complaints t JOIN users u ON u.id=t.customer_id LEFT JOIN applications a ON a.id=t.application_id LEFT JOIN users s ON s.id=t.assigned_to',
  'search' => ['t.cmp_no', 'u.name', 't.issue'], 'lead' => true, 'order' => 't.id DESC']);
crud('callback-leads', 'callback_leads', ['name', 'mobile', 'service', 'city', 'status', 'assigned_to', 'notes'], [
  'list' => 'SELECT t.*, s.name AS assigned_name FROM callback_leads t LEFT JOIN users s ON s.id=t.assigned_to', 'search' => ['t.name', 't.mobile', 't.service'], 'lead' => true, 'order' => 't.id DESC']);
crud('join-requests', 'staff_applications', ['name', 'mobile', 'email', 'city', 'position', 'qualification', 'experience', 'message', 'status', 'notes'], [
  'list' => 'SELECT * FROM staff_applications t', 'search' => ['t.name', 't.mobile', 't.position', 't.city'], 'lead' => true, 'order' => 't.id DESC']);
crud('translations', 'translations', ['tkey', 'en', 'hi', 'od'], ['list' => 'SELECT * FROM translations t', 'search' => ['t.tkey', 't.en'], 'order' => 't.tkey']);

// =============================================================== staff shared leads
get('/api/admin/staff-leads', function () {
  $sql = 'SELECT l.*, u.name AS staff_name, u.code AS staff_code, s.name_en AS service_name, a.app_no,
    (SELECT COUNT(*) FROM staff_lead_documents d WHERE d.lead_id=l.id AND d.deleted_at IS NULL) AS doc_count FROM staff_leads l JOIN users u ON u.id=l.staff_id
    LEFT JOIN services s ON s.id=l.service_id LEFT JOIN applications a ON a.id=l.application_id WHERE 1=1';
  $p = [];
  if (truthy(qs('status'))) { $sql .= ' AND l.status=?'; $p[] = qs('status'); }
  if (truthy(qs('staff_id'))) { $sql .= ' AND l.staff_id=?'; $p[] = qs('staff_id'); }
  if (truthy(qs('q'))) { $sql .= ' AND (l.lead_no LIKE ? OR l.customer_name LIKE ? OR l.mobile LIKE ?)'; $l = like(qs('q')); array_push($p, $l, $l, $l); }
  $rows = q($sql . ' ORDER BY l.id DESC LIMIT 500', $p);
  $sum = one("SELECT SUM(status='Pending') AS pending, SUM(status IN ('Approved','Converted')) AS approved, SUM(status='Rejected') AS rejected,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') THEN incentive END),0) AS incentive_total,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') AND incentive_status<>'Paid' THEN incentive END),0) AS incentive_due FROM staff_leads");
  json_out(['rows' => $rows, 'summary' => $sum]);
});
post('/api/admin/staff-leads/:id/decision', function () {
  $l = one('SELECT * FROM staff_leads WHERE id=?', [param('id')]);
  if (!$l) fail(404, 'Not found');
  $status = b('status') === 'Rejected' ? 'Rejected' : 'Approved';
  $incentive = $status === 'Approved' ? num_or0(b('incentive')) : 0;
  update('staff_leads', $l['id'], ['status' => ($l['status'] === 'Converted' && $status === 'Approved') ? 'Converted' : $status, 'incentive' => $incentive,
    'incentive_status' => $status === 'Approved' ? (truthy(b('incentive_status')) ? b('incentive_status') : ($incentive > 0 ? 'Pending' : 'Not set')) : 'Not set',
    'admin_remark' => or_(b('admin_remark'), null), 'approved_by' => user()['id'], 'approved_at' => now_sql()]);
  notify($l['staff_id'], ['title' => 'Lead ' . strtolower($status), 'body' => "{$l['lead_no']} · {$l['customer_name']}" . (($status === 'Approved' && $incentive) ? ' · Incentive ₹' . js_num($incentive) : '') . (truthy(b('admin_remark')) ? ' — ' . str(b('admin_remark')) : ''), 'type' => 'lead']);
  audit("Lead {$l['lead_no']} $status" . ($incentive ? ' (incentive ₹' . js_num($incentive) . ')' : ''), 'staff_lead', $l['id']);
  ok();
});
post('/api/admin/staff-leads/:id/incentive', function () {
  $l = one('SELECT * FROM staff_leads WHERE id=?', [param('id')]);
  if (!$l) fail(404, 'Not found');
  $st = in_array(b('incentive_status'), ['Pending', 'Paid'], true) ? b('incentive_status') : 'Paid';
  update('staff_leads', $l['id'], ['incentive_status' => $st, 'incentive' => bset('incentive') ? num_or0(b('incentive')) : $l['incentive']]);
  if ($st === 'Paid') notify($l['staff_id'], ['title' => 'Incentive paid', 'body' => '₹' . str(bset('incentive') ? b('incentive') : $l['incentive']) . " for lead {$l['lead_no']}", 'type' => 'lead']);
  audit("Incentive $st for {$l['lead_no']}", 'staff_lead', $l['id']);
  ok();
});
post('/api/admin/staff-leads/:id/convert', function () {
  $l = one('SELECT * FROM staff_leads WHERE id=?', [param('id')]);
  if (!$l) fail(404, 'Not found');
  if ($l['application_id']) fail(400, 'Already converted');
  $serviceId = or_(b('service_id'), $l['service_id']);
  if (!truthy($serviceId)) fail(400, 'Choose a service for this lead first');
  $cu = one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [$l['mobile']]);
  if (!$cu) {
    $id = insert('users', ['role' => 'customer', 'code' => next_customer_code(), 'name' => $l['customer_name'], 'mobile' => $l['mobile']]);
    insert('user_profiles', ['user_id' => $id, 'city' => or_($l['city'], null)]);
    $cu = ['id' => $id];
  }
  $s = one('SELECT * FROM services WHERE id=?', [$serviceId]);
  $app_no = next_app_no();
  $appId = insert('applications', ['app_no' => $app_no, 'customer_id' => $cu['id'], 'service_id' => $s['id'], 'form_data' => ['lead_no' => $l['lead_no'], 'notes' => or_($l['notes'], '')], 'amount' => $l['amount'], 'fee' => $s['fee'], 'source' => 'staff lead', 'assigned_staff_id' => $l['staff_id'], 'status' => 'Under Review']);
  insert('application_assignments', ['application_id' => $appId, 'staff_id' => $l['staff_id'], 'assigned_by' => user()['id']]);
  add_history($appId, 'Request Received', ['remark' => "From staff lead {$l['lead_no']}", 'user' => user()]);
  add_history($appId, 'Under Review', ['remark' => 'Assigned to our expert', 'user' => user()]);
  // documents the staff uploaded with the lead go onto the new application
  foreach (q('SELECT * FROM staff_lead_documents WHERE lead_id=? AND deleted_at IS NULL AND stored_name IS NOT NULL', [$l['id']]) as $ld) {
    $buf = storage_read($ld['stored_name']);
    if ($buf === null) continue;
    insert('documents', ['application_id' => $appId, 'customer_id' => $cu['id'], 'doc_type' => $ld['doc_type'], 'original_name' => $ld['original_name'], 'stored_name' => storage_save($buf), 'mime' => $ld['mime'], 'size' => $ld['size'], 'uploaded_by' => $ld['uploaded_by']]);
  }
  update('staff_leads', $l['id'], ['application_id' => $appId, 'service_id' => $s['id'], 'status' => 'Converted', 'approved_by' => or_($l['approved_by'], user()['id']), 'approved_at' => or_($l['approved_at'], now_sql())]);
  notify($l['staff_id'], ['title' => 'Lead converted', 'body' => "{$l['lead_no']} is now application $app_no (assigned to you)", 'type' => 'lead']);
  audit("Converted lead {$l['lead_no']} → $app_no", 'staff_lead', $l['id']);
  ok(['app_no' => $app_no, 'application_id' => $appId]);
});

// =============================================================== payments & invoices
get('/api/admin/payments', function () {
  $p = [];
  $sql = 'SELECT t.*, u.name AS customer_name, u.code AS customer_code, a.app_no, s.name_en AS service_name, i.invoice_no FROM payments t JOIN users u ON u.id=t.customer_id
    LEFT JOIN applications a ON a.id=t.application_id LEFT JOIN services s ON s.id=a.service_id LEFT JOIN invoices i ON i.payment_id=t.id';
  if (truthy(qs('q'))) { $sql .= ' WHERE (t.receipt_no LIKE ? OR u.name LIKE ? OR a.app_no LIKE ?)'; $l = like(qs('q')); array_push($p, $l, $l, $l); }
  json_out(q($sql . ' ORDER BY t.id DESC LIMIT 500', $p));
});
function make_invoice($paymentId): void {
  if (one('SELECT id FROM invoices WHERE payment_id=?', [$paymentId])) return;
  $p = one('SELECT p.*, s.name_en FROM payments p LEFT JOIN applications a ON a.id=p.application_id LEFT JOIN services s ON s.id=a.service_id WHERE p.id=?', [$paymentId]);
  insert('invoices', ['invoice_no' => next_invoice_no(), 'payment_id' => $p['id'], 'application_id' => $p['application_id'], 'customer_id' => $p['customer_id'],
    'items' => [['name' => (truthy($p['name_en']) ? $p['name_en'] : 'Service') . ' — service fee', 'amount' => num_out($p['amount'])], ['name' => 'GST @18%', 'amount' => num_out($p['gst'])]], 'total' => $p['total']]);
}
post('/api/admin/payments', function () {
  $a = one('SELECT a.*, s.name_en, s.gst_pct FROM applications a JOIN services s ON s.id=a.service_id WHERE a.id=? OR a.app_no=?', [or_(b('application_id'), 0), or_(b('app_no'), '')]);
  if (!$a) fail(400, 'Application not found');
  $amount = jnum(or_(b('amount'), or_($a['fee'], 0)));
  if (!$amount || is_nan($amount)) fail(400, 'Enter fee amount');
  $gst = (bset('gst') && b('gst') !== '') ? jnum(b('gst')) : round($amount * jnum(or_($a['gst_pct'], 18))) / 100;
  $total = round(($amount + $gst) * 100) / 100;
  $paid = jnum(or_(b('paid_amount'), 0));
  $status = $paid >= $total ? 'Paid' : ($paid > 0 ? 'Part paid' : 'Unpaid');
  $receipt_no = next_receipt_no();
  $id = insert('payments', ['receipt_no' => $receipt_no, 'application_id' => $a['id'], 'customer_id' => $a['customer_id'], 'amount' => $amount, 'gst' => $gst, 'total' => $total, 'paid_amount' => $paid, 'mode' => or_(b('mode'), null), 'status' => $status, 'reference' => or_(b('reference'), null), 'paid_at' => $paid ? now_sql() : null]);
  if ($status === 'Paid') make_invoice($id);
  if ($paid) notify($a['customer_id'], ['title' => 'Payment received', 'body' => '₹' . js_num($paid) . " received for {$a['app_no']}. Receipt $receipt_no", 'type' => 'payment']);
  audit("Recorded payment $receipt_no", 'payment', $id);
  ok(['id' => $id, 'receipt_no' => $receipt_no]);
});
put('/api/admin/payments/:id', function () {
  $p = one('SELECT * FROM payments WHERE id=?', [param('id')]);
  if (!$p) fail(404, 'Not found');
  $paid = bset('paid_amount') ? jnum(b('paid_amount')) : jnum($p['paid_amount']);
  $status = $paid >= jnum($p['total']) ? 'Paid' : ($paid > 0 ? 'Part paid' : 'Unpaid');
  update('payments', $p['id'], ['paid_amount' => $paid, 'status' => $status, 'mode' => or_(b('mode'), $p['mode']), 'reference' => or_(b('reference'), $p['reference']), 'paid_at' => $paid ? or_($p['paid_at'], now_sql()) : null]);
  if ($status === 'Paid') make_invoice($p['id']);
  if ($paid > jnum($p['paid_amount'])) notify($p['customer_id'], ['title' => 'Payment received', 'body' => "Payment updated for receipt {$p['receipt_no']}", 'type' => 'payment']);
  audit("Updated payment {$p['receipt_no']} → $status", 'payment', $p['id']);
  ok();
});
get('/api/admin/invoices', function () {
  json_out(q('SELECT i.*, u.name AS customer_name, a.app_no FROM invoices i JOIN users u ON u.id=i.customer_id LEFT JOIN applications a ON a.id=i.application_id ORDER BY i.id DESC LIMIT 500'));
});

// =============================================================== notifications
get('/api/admin/notifications', function () {
  json_out(q('SELECT audience, language, channel, type, title, body, MIN(created_at) AS created_at, MAX(scheduled_at) AS scheduled_at, COUNT(*) AS recipients
    FROM notifications WHERE audience IS NOT NULL GROUP BY audience, language, channel, type, title, body ORDER BY MIN(id) DESC LIMIT 100'));
});
post('/api/admin/notifications', function () {
  admin_only();
  if (!truthy(b('title'))) fail(400, 'Title required');
  $sql = "SELECT id FROM users WHERE role='customer' AND deleted_at IS NULL";
  $p = [];
  if (truthy(b('language')) && b('language') !== 'all') { $sql .= ' AND language=?'; $p[] = b('language'); }
  if (b('audience') === 'active') $sql .= " AND id IN (SELECT customer_id FROM applications WHERE status NOT IN ('Completed','Rejected','Cancelled'))";
  if (b('audience') === 'gst') $sql .= " AND id IN (SELECT customer_id FROM tax_filings WHERE return_type LIKE 'GSTR%')";
  $users = q($sql, $p);
  $sched = truthy(b('scheduled_at')) ? to_sql_dt(b('scheduled_at')) : null;
  $future = $sched && strtotime($sched) > time();
  foreach ($users as $u) {
    insert('notifications', ['user_id' => $u['id'], 'audience' => or_(b('audience'), 'all'), 'language' => or_(b('language'), 'all'), 'channel' => or_(b('channel'), 'push'), 'type' => 'announcement', 'title' => b('title'), 'body' => or_(b('body'), ''), 'scheduled_at' => $sched, 'sent_at' => $future ? null : now_sql(), 'status' => $future ? 'scheduled' : 'sent']);
  }
  audit('Sent notification "' . str(b('title')) . '" to ' . count($users) . ' customers', 'notification', null);
  ok(['recipients' => count($users)]);
});

// =============================================================== reports & export
function report_data(string $type, string $from, string $to): array {
  $p = [$from, $to];
  $range = 'a.submitted_at BETWEEN ? AND ?';
  switch ($type) {
    case 'leads_service': return q("SELECT s.name_en AS service, c.name_en AS category, COUNT(*) AS leads FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id WHERE $range AND a.deleted_at IS NULL GROUP BY s.id ORDER BY leads DESC", $p);
    case 'leads_district': return q("SELECT COALESCE(up.district,'—') AS district, COUNT(*) AS leads FROM applications a LEFT JOIN user_profiles up ON up.user_id=a.customer_id WHERE $range AND a.deleted_at IS NULL GROUP BY up.district ORDER BY leads DESC", $p);
    case 'leads_month': return q("SELECT DATE_FORMAT(a.submitted_at,'%Y-%m') AS month, COUNT(*) AS leads, SUM(a.status='Completed') AS completed FROM applications a WHERE $range AND a.deleted_at IS NULL GROUP BY month ORDER BY month", $p);
    case 'conversion': return q("SELECT c.name_en AS category, COUNT(*) AS leads, SUM(a.status='Completed') AS completed, ROUND(100*SUM(a.status='Completed')/COUNT(*),1) AS conversion_pct FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id WHERE $range AND a.deleted_at IS NULL GROUP BY c.id ORDER BY c.sort", $p);
    case 'revenue': return q("SELECT c.name_en AS category,
        COALESCE(SUM(pay.paid_amount),0) AS fees, COALESCE((SELECT SUM(cm.commission) FROM commissions cm JOIN applications a2 ON a2.id=cm.application_id JOIN services s2 ON s2.id=a2.service_id WHERE s2.category_id=c.id AND cm.created_at BETWEEN ? AND ?),0) AS commission
        FROM service_categories c LEFT JOIN services s ON s.category_id=c.id LEFT JOIN applications a ON a.service_id=s.id LEFT JOIN payments pay ON pay.application_id=a.id AND pay.paid_at BETWEEN ? AND ? GROUP BY c.id ORDER BY c.sort", [$from, $to, $from, $to]);
    case 'staff': return q("SELECT u.code, u.name, COUNT(a.id) AS assigned, SUM(a.status='Completed') AS completed, SUM(a.status NOT IN ('Completed','Rejected','Cancelled')) AS pending FROM users u LEFT JOIN applications a ON a.assigned_staff_id=u.id AND a.submitted_at BETWEEN ? AND ? WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL GROUP BY u.id ORDER BY u.code", $p);
    case 'partners': return q('SELECT pt.name AS partner, pt.type, COUNT(a.id) AS cases, SUM(a.status=\'Completed\') AS done, (SELECT COALESCE(SUM(commission),0) FROM commissions WHERE partner_id=pt.id) AS commission FROM partners pt LEFT JOIN applications a ON a.partner_id=pt.id AND a.submitted_at BETWEEN ? AND ? GROUP BY pt.id ORDER BY cases DESC', $p);
    case 'ageing': return q("SELECT a.status, COUNT(*) AS count, ROUND(AVG(DATEDIFF(NOW(), a.updated_at)),1) AS avg_days, MAX(DATEDIFF(NOW(), a.updated_at)) AS oldest_days FROM applications a WHERE a.deleted_at IS NULL AND a.status NOT IN ('Completed','Rejected','Cancelled') GROUP BY a.status");
    case 'customers': return q("SELECT u.code, u.name, u.mobile, u.email, u.language, up.district, u.created_at FROM users u LEFT JOIN user_profiles up ON up.user_id=u.id WHERE u.role='customer' AND u.deleted_at IS NULL ORDER BY u.id");
    case 'applications': return q("SELECT a.app_no, u.name AS customer, u.mobile, s.name_en AS service, a.status, a.amount, st.name AS staff, pt.name AS partner, a.submitted_at FROM applications a JOIN users u ON u.id=a.customer_id JOIN services s ON s.id=a.service_id LEFT JOIN users st ON st.id=a.assigned_staff_id LEFT JOIN partners pt ON pt.id=a.partner_id WHERE $range AND a.deleted_at IS NULL ORDER BY a.id", $p);
    default: return [];
  }
}
function report_range(): array {
  $to = truthy(qs('to')) ? qs('to') . ' 23:59:59' : '2100-01-01';
  $from = truthy(qs('from')) ? qs('from') . ' 00:00:00' : '2000-01-01';
  return [$from, $to];
}
get('/api/admin/reports/:type', function () { [$f, $t] = report_range(); json_out(report_data(param('type'), $f, $t)); });
get('/api/admin/export/:type', function () {
  admin_only();
  [$f, $t] = report_range();
  $rows = report_data(param('type'), $f, $t);
  audit('Exported ' . param('type') . ' report', 'report', null);
  $cols = $rows ? array_keys($rows[0]) : ['no_data'];
  $esc = function ($v) { $s = $v === null ? '' : (is_bool($v) ? ($v ? 'true' : 'false') : (is_float($v) ? js_num($v) : (string) $v)); return preg_match('/[",\n]/', $s) ? '"' . str_replace('"', '""', $s) . '"' : $s; };
  $lines = [implode(',', $cols)];
  foreach ($rows as $r) $lines[] = implode(',', array_map(fn($c) => $esc($r[$c] ?? null), $cols));
  header('Content-Type: text/csv; charset=utf-8');
  header('Content-Disposition: attachment; filename="anisha-' . param('type') . '-' . gmdate('Y-m-d') . '.csv"');
  echo "\xEF\xBB\xBF" . implode("\n", $lines);
  throw new Halt();
});

// =============================================================== content / settings / audit / backup
get('/api/admin/content', function () {
  json_out(array_map(fn($c) => array_merge($c, ['content' => parse_json($c['content'], null)]), q('SELECT * FROM app_content ORDER BY id')));
});
put('/api/admin/content/:ckey', function () {
  admin_only();
  $ex = one('SELECT id FROM app_content WHERE ckey=?', [param('ckey')]);
  if ($ex) { $d = ['content' => b('content')]; if (truthy(b('title'))) $d['title'] = b('title'); update('app_content', $ex['id'], $d); }
  else insert('app_content', ['ckey' => param('ckey'), 'title' => or_(b('title'), param('ckey')), 'screen' => or_(b('screen'), null), 'content' => b('content')]);
  audit('Updated app content: ' . param('ckey'), 'content', param('ckey'));
  ok();
});

get('/api/admin/settings', function () {
  $o = new stdClass();
  foreach (q('SELECT * FROM settings') as $s) $o->{$s['skey']} = $s['svalue'];
  json_out($o);
});
put('/api/admin/settings', function () {
  admin_only();
  foreach (body() as $k => $v) exec_sql('INSERT INTO settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)', [$k, str($v)]);
  audit('Updated settings: ' . implode(', ', array_keys(body())), 'settings', null);
  ok();
});

get('/api/admin/audit-logs', function () {
  $p = [];
  $sql = 'SELECT * FROM audit_logs';
  if (truthy(qs('q'))) { $sql .= ' WHERE actor LIKE ? OR action LIKE ?'; $l = like(qs('q')); array_push($p, $l, $l); }
  json_out(q($sql . ' ORDER BY id DESC LIMIT 500', $p));
});

get('/api/admin/backup', function () {
  admin_only();
  $tables = array_map(fn($t) => array_values($t)[0], q('SHOW TABLES'));
  $dump = ['created_at' => now_iso(), 'tables' => new stdClass()];
  foreach ($tables as $t) {
    $rows = q("SELECT * FROM `$t`");
    if ($t === 'users') foreach ($rows as &$u) { unset($u['password_hash'], $u['totp_secret']); } unset($u);
    $dump['tables']->$t = $rows;
  }
  exec_sql("INSERT INTO settings (skey, svalue) VALUES ('last_backup', ?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)", [now_iso()]);
  audit('Downloaded backup', 'backup', null);
  header('Content-Type: application/json');
  header('Content-Disposition: attachment; filename="anisha-backup-' . gmdate('Y-m-d') . '.json"');
  echo json_encode($dump, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
  throw new Halt();
});

get('/api/admin/lookups', function () {
  json_out([
    'staff' => q("SELECT u.id, u.name, u.code, s.department FROM users u LEFT JOIN staff_profiles s ON s.user_id=u.id WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL AND u.status='active' ORDER BY u.name"),
    'partners' => q('SELECT id, name, type FROM partners WHERE active=1 ORDER BY name'),
    'lenders' => q('SELECT id, name, partner_id FROM lenders WHERE active=1 ORDER BY name'),
    'dsa' => q('SELECT id, code, lender_id FROM dsa_codes WHERE active=1'),
    'services' => q('SELECT s.id, s.name_en, s.fee, c.name_en AS category FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 ORDER BY c.sort, s.sort'),
    'categories' => q('SELECT id, slug, name_en FROM service_categories ORDER BY sort'),
    'statuses' => STATUSES,
    'me' => user(),
  ]);
});

get('/api/admin/customers-search', function () {
  $l = like(qs('q', ''));
  json_out(q("SELECT id, code, name, mobile FROM users WHERE role='customer' AND deleted_at IS NULL AND (name LIKE ? OR mobile LIKE ? OR code LIKE ?) LIMIT 20", [$l, $l, $l]));
});

// own password
post('/api/admin/me/password', function () {
  $u = one('SELECT * FROM users WHERE id=?', [user()['id']]);
  if (!pw_ok(b('current'), $u['password_hash'] ?? '')) fail(400, 'Current password is wrong');
  if (!truthy(b('next')) || mb_strlen(str(b('next'))) < 4) fail(400, 'New password must be at least 4 characters');
  update('users', $u['id'], ['password_hash' => pw_hash(b('next'))]);
  audit('Changed own password', 'user', $u['id']);
  ok();
});

// =============================================================== staff leads: monthly report
get('/api/admin/staff-leads/monthly', function () {
  require_role('admin', 'teamlead');
  $months = month_rows(q("SELECT DATE_FORMAT(created_at,'%Y-%m') AS month, " . LEAD_MONTH_COLS . " FROM staff_leads GROUP BY month ORDER BY month DESC LIMIT 36"));
  $m = preg_match('/^\d{4}-\d{2}$/', (string) qs('month')) ? qs('month') : ($months[0]['month'] ?? date('Y-m'));
  $rows = month_rows(q("SELECT u.id AS staff_id, u.code AS staff_code, u.name AS staff_name, '$m' AS month, t.* FROM
    (SELECT staff_id AS sid, " . LEAD_MONTH_COLS . " FROM staff_leads WHERE DATE_FORMAT(created_at,'%Y-%m')=? GROUP BY staff_id) t
    JOIN users u ON u.id=t.sid ORDER BY t.shared DESC, u.name", [$m]));
  json_out(['month' => $m, 'months' => $months, 'rows' => $rows]);
});

// =============================================================== payment (UPI ID + QR)
post('/api/admin/payment-qr', function () {
  require_role('admin');
  $file = uploaded_file();
  if (!$file) fail(400, 'Choose the QR image');
  if (!str_starts_with($file['mimetype'], 'image/')) fail(400, 'QR must be an image (JPG / PNG)');
  $old = one("SELECT svalue FROM settings WHERE skey='upi_qr'");
  $name = storage_save($file['buffer']);
  foreach (['upi_qr' => $name, 'upi_qr_mime' => $file['mimetype'], 'upi_qr_ver' => (string) time()] as $k => $v) exec_sql('INSERT INTO settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)', [$k, $v]);
  if ($old && $old['svalue']) storage_remove($old['svalue']);
  audit('Updated payment QR', 'settings', null);
  ok();
});
post('/api/admin/payment-qr/delete', function () {
  require_role('admin');
  $old = one("SELECT svalue FROM settings WHERE skey='upi_qr'");
  if ($old && $old['svalue']) storage_remove($old['svalue']);
  exec_sql("DELETE FROM settings WHERE skey IN ('upi_qr','upi_qr_mime','upi_qr_ver')");
  audit('Removed payment QR', 'settings', null);
  ok();
});
