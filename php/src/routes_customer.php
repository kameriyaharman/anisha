<?php
// Customer API (/api/me) — role checked in index.php before these routes run.

get('/api/me', function () {
  $uid = user()['id'];
  $u = one('SELECT u.id, u.code, u.name, u.mobile, u.email, u.language, u.created_at, u.delete_requested_at, p.city, p.district, p.state, p.pin, p.address
    FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=?', [$uid]);
  $counts = one("SELECT SUM(status NOT IN ('Completed','Rejected','Cancelled')) AS active, SUM(status='Completed') AS completed, COUNT(*) AS total
    FROM applications WHERE customer_id=? AND deleted_at IS NULL", [$uid]);
  $docs = one('SELECT COUNT(*) AS n FROM documents WHERE customer_id=? AND deleted_at IS NULL', [$uid]);
  $unread = one('SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL', [$uid]);
  $u['stats'] = ['active' => num_or0($counts['active']), 'completed' => num_or0($counts['completed']), 'total' => $counts['total'], 'documents' => $docs['n'], 'unread' => $unread['n']];
  json_out($u);
});

put('/api/me', function () {
  $uid = user()['id'];
  $ud = [];
  if (truthy(b('name'))) $ud['name'] = cut(b('name'), 120);
  if (bset('email')) $ud['email'] = or_(b('email'), null);
  if (in_array(b('language'), ['en', 'hi', 'or'], true)) $ud['language'] = b('language');
  update('users', $uid, $ud);
  $prof = [];
  foreach (['city', 'district', 'state', 'pin', 'address'] as $k) if (bset($k)) $prof[$k] = b($k);
  if ($prof) {
    $ex = one('SELECT user_id FROM user_profiles WHERE user_id=?', [$uid]);
    if ($ex) update('user_profiles', $uid, $prof, 'user_id'); else insert('user_profiles', ['user_id' => $uid] + $prof);
  }
  ok();
});

post('/api/me/password', function () {
  $u = one('SELECT * FROM users WHERE id=?', [user()['id']]);
  if (!pw_ok(b('current'), $u['password_hash'] ?? '')) fail(400, 'Current password is wrong');
  if (!truthy(b('next')) || mb_strlen(str(b('next'))) < 4) fail(400, 'New password must be at least 4 characters');
  update('users', $u['id'], ['password_hash' => pw_hash(b('next'))]);
  ok();
});

post('/api/me/delete-request', function () {
  update('users', user()['id'], ['delete_requested_at' => now_sql()]);
  audit('Customer requested account deletion', 'user', user()['id']);
  ok(['message' => 'Deletion request received. Our team will process it as per retention rules.']);
});

// ---- applications
get('/api/me/applications', function () {
  $rows = q(APP_SELECT . ' WHERE a.customer_id=? AND a.deleted_at IS NULL ORDER BY a.id DESC', [user()['id']]);
  json_out(array_map(function ($a) { $x = shape_app($a); unset($x['internal_note'], $x['dsa_code']); return $x; }, $rows));
});

get('/api/me/applications/:id', function () {
  $a = load_application(param('id'));
  if (!$a || $a['customer_id'] !== user()['id']) fail(404, 'Not found');
  json_out($a);
});

post('/api/me/applications', function () {
  $s = one('SELECT * FROM services WHERE (id=? OR slug=?) AND active=1', [or_(b('service_id'), 0), or_(b('service_slug'), or_(b('service_id'), ''))]);
  if (!$s) fail(400, 'Service not found');
  $fields = q('SELECT * FROM service_fields WHERE service_id=?', [$s['id']]);
  $form = or_(b('form_data'), new stdClass());
  foreach ($fields as $f) {
    $v = form_get($form, $f['field_key']);
    if (truthy($f['required']) && !truthy($f['condition_text']) && ($v === null || $v === '' || $v === false)) fail(400, "{$f['label']} is required");
  }
  if (!truthy(b('declaration'))) fail(400, 'Please accept the declaration');
  $amount = num_or_null(or_(form_get($form, 'loan_amount'), or_(form_get($form, 'amount'), 0)));
  $app_no = next_app_no();
  $src = b('source') === 'app' ? 'app' : 'web';
  $id = insert('applications', ['app_no' => $app_no, 'customer_id' => user()['id'], 'service_id' => $s['id'], 'form_data' => $form, 'status' => 'Request Received', 'amount' => $amount, 'fee' => $s['fee'], 'source' => $src]);
  add_history($id, 'Request Received', ['remark' => "Submitted by customer ($src)", 'actor' => 'Customer']);
  add_history($id, 'Request Received', ['remark' => 'Application ID generated', 'actor' => 'System']);
  if (truthy(b('consent_partner'))) insert('consent_records', ['user_id' => user()['id'], 'version' => 'v1.2', 'purpose' => "Share details with partners for $app_no", 'ip' => client_ip()]);
  notify(user()['id'], ['title' => 'Request submitted', 'body' => "$app_no · {$s['name_en']} received. Our team will call you within 1 working day.", 'type' => 'application']);
  audit("Submitted application $app_no", 'application', $id);
  ok(['id' => $id, 'app_no' => $app_no, 'submitted_at' => now_iso()]);
});

post('/api/me/applications/:id/cancel', function () {
  $a = one('SELECT * FROM applications WHERE id=? AND customer_id=?', [param('id'), user()['id']]);
  if (!$a) fail(404, 'Not found');
  if (!in_array($a['status'], ['Request Received', 'Under Review', 'Documents Required'], true)) fail(400, 'This application can no longer be cancelled online. Please contact support.');
  update('applications', $a['id'], ['status' => 'Cancelled']);
  add_history($a['id'], 'Cancelled', ['remark' => 'Cancelled by customer', 'actor' => 'Customer']);
  ok();
});

// ---- documents
get('/api/me/documents', function () {
  json_out(q('SELECT d.id, d.doc_type, d.original_name, d.mime, d.size, d.status, d.remark, d.created_at, a.app_no, (d.stored_name IS NOT NULL) AS has_file
    FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.customer_id=? AND d.deleted_at IS NULL ORDER BY d.id DESC', [user()['id']]));
});

post('/api/me/applications/:id/documents', function () {
  $file = uploaded_file();
  $uid = user()['id'];
  $a = one('SELECT * FROM applications WHERE id=? AND customer_id=?', [param('id'), $uid]);
  if (!$a) fail(404, 'Not found');
  if (!$file) fail(400, 'Please choose a file');
  $docType = cut(or_(b('doc_type'), 'Document'), 80);
  $old = one('SELECT * FROM documents WHERE application_id=? AND doc_type=? AND deleted_at IS NULL', [$a['id'], $docType]);
  $stored = storage_save($file['buffer']);
  if ($old) {
    if ($old['stored_name']) storage_remove($old['stored_name']);
    update('documents', $old['id'], ['original_name' => $file['originalname'], 'stored_name' => $stored, 'mime' => $file['mimetype'], 'size' => $file['size'], 'status' => 'Uploaded', 'remark' => null, 'uploaded_by' => $uid]);
    $id = $old['id'];
    insert('document_access_logs', ['document_id' => $id, 'user_id' => $uid, 'action' => 'replaced', 'ip' => client_ip()]);
  } else {
    $id = insert('documents', ['application_id' => $a['id'], 'customer_id' => $uid, 'doc_type' => $docType, 'original_name' => $file['originalname'], 'stored_name' => $stored, 'mime' => $file['mimetype'], 'size' => $file['size'], 'uploaded_by' => $uid]);
    insert('document_access_logs', ['document_id' => $id, 'user_id' => $uid, 'action' => 'uploaded', 'ip' => client_ip()]);
  }
  // remove from pending list if staff requested it
  $pending = arr(parse_json($a['pending_docs'], []));
  $left = array_values(array_filter($pending, fn($p) => mb_strtolower(str($p)) !== mb_strtolower($docType)));
  if (count($left) !== count($pending)) update('applications', $a['id'], ['pending_docs' => $left]);
  if ($a['assigned_staff_id']) notify($a['assigned_staff_id'], ['title' => 'Document uploaded', 'body' => "{$a['app_no']}: $docType uploaded by customer", 'type' => 'document']);
  ok(['id' => $id]);
});

del('/api/me/documents/:id', function () {
  $d = one('SELECT * FROM documents WHERE id=? AND customer_id=? AND deleted_at IS NULL', [param('id'), user()['id']]);
  if (!$d) fail(404, 'Not found');
  if ($d['status'] === 'Verified' || $d['status'] === 'Final') fail(400, 'Verified documents cannot be deleted');
  update('documents', $d['id'], ['deleted_at' => now_sql()]);
  insert('document_access_logs', ['document_id' => $d['id'], 'user_id' => user()['id'], 'action' => 'deleted', 'ip' => client_ip()]);
  ok();
});

// ---- notifications / reminders
get('/api/me/notifications', function () {
  json_out(q('SELECT id, title, body, type, link, read_at, created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100', [user()['id']]));
});
post('/api/me/notifications/read', function () {
  exec_sql('UPDATE notifications SET read_at=NOW() WHERE user_id=? AND read_at IS NULL', [user()['id']]);
  ok();
});

get('/api/me/reminders', function () {
  $tax = q("SELECT return_type, period, due_date, status FROM tax_filings WHERE customer_id=? AND due_date IS NOT NULL AND status<>'Filed' ORDER BY due_date", [user()['id']]);
  $ins = q('SELECT policy_type, insurer, expiry_date FROM insurance_policies WHERE customer_id=? AND expiry_date >= CURDATE() ORDER BY expiry_date', [user()['id']]);
  $items = array_merge(
    array_map(fn($t) => ['title' => "{$t['return_type']} ({$t['period']})", 'date' => $t['due_date'], 'kind' => 'tax'], $tax),
    array_map(fn($p) => ['title' => "{$p['policy_type']} insurance renewal", 'date' => $p['expiry_date'], 'kind' => 'insurance'], $ins)
  );
  usort($items, fn($a, $b) => strcmp(str($a['date']), str($b['date'])));
  json_out($items);
});

// ---- payments
get('/api/me/payments', function () {
  json_out(q('SELECT p.*, a.app_no, s.name_en AS service_name FROM payments p LEFT JOIN applications a ON a.id=p.application_id LEFT JOIN services s ON s.id=a.service_id
    WHERE p.customer_id=? ORDER BY p.id DESC', [user()['id']]));
});

post('/api/me/applications/:id/pay', function () {
  $a = one('SELECT a.*, s.name_en, s.gst_pct FROM applications a JOIN services s ON s.id=a.service_id WHERE a.id=? AND a.customer_id=?', [param('id'), user()['id']]);
  if (!$a) fail(404, 'Not found');
  $fee = (float) ($a['fee'] ?? 0);
  if (!$fee) fail(400, 'No service fee is due for this application');
  $mode = in_array(b('mode'), ['UPI', 'Card / Net banking', 'Pay at office'], true) ? b('mode') : 'Pay at office';
  $existing = one("SELECT * FROM payments WHERE application_id=? AND status IN ('Paid','Pending','Unpaid')", [$a['id']]);
  if ($existing && $existing['status'] === 'Paid') fail(400, 'Already paid');
  $gst = round($fee * (float) or_($a['gst_pct'], 18)) / 100;
  $pid = $existing ? $existing['id'] : null;
  $ref = cut(trim((string) b('reference')), 80);
  $claim = $mode === 'UPI' && $ref !== '';
  if (!$pid) $pid = insert('payments', ['receipt_no' => next_receipt_no(), 'application_id' => $a['id'], 'customer_id' => user()['id'], 'amount' => $fee, 'gst' => $gst, 'total' => $fee + $gst, 'mode' => $mode, 'status' => $claim ? 'Pending' : 'Unpaid', 'reference' => $ref ?: null]);
  else update('payments', $pid, $claim ? ['mode' => $mode, 'status' => 'Pending', 'reference' => $ref] : ['mode' => $mode]);
  if ($claim) audit("Customer reported UPI payment for {$a['app_no']} (UTR $ref)", 'payment', $pid);
  $msg = $claim ? 'Thank you! We have received your UPI reference. Our team will verify the payment and your receipt will appear here.'
    : ($mode === 'Pay at office' ? 'Please pay at our office or to your relationship manager. Receipt will appear here once recorded.' : 'Please pay by UPI using our UPI ID / QR code, then enter the UTR / reference number so we can verify it.');
  ok(['payment_id' => $pid, 'total' => num_out($fee + $gst), 'message' => $msg]);
});

// ---- complaints / appointments
get('/api/me/complaints', function () {
  json_out(q('SELECT c.*, a.app_no FROM complaints c LEFT JOIN applications a ON a.id=c.application_id WHERE c.customer_id=? ORDER BY c.id DESC', [user()['id']]));
});
post('/api/me/complaints', function () {
  if (!truthy(b('details'))) fail(400, 'Please describe the issue');
  $appId = null;
  if (truthy(b('application_id'))) { $a = one('SELECT id FROM applications WHERE id=? AND customer_id=?', [b('application_id'), user()['id']]); $appId = $a ? $a['id'] : null; }
  $cmp_no = next_complaint_no();
  insert('complaints', ['cmp_no' => $cmp_no, 'customer_id' => user()['id'], 'application_id' => $appId, 'issue' => cut(or_(b('issue'), b('details')), 160), 'details' => b('details')]);
  ok(['cmp_no' => $cmp_no]);
});

post('/api/me/appointments', function () {
  if (!truthy(b('scheduled_at'))) fail(400, 'Choose a date');
  insert('appointments', ['customer_id' => user()['id'], 'customer_name' => user()['name'], 'type' => cut(or_(b('type'), 'Consultation'), 80), 'scheduled_at' => to_sql_dt(b('scheduled_at')), 'notes' => or_(b('notes'), null)]);
  ok();
});
