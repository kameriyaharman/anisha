<?php
// Staff app API (/api/staff) — staff see ONLY applications assigned to them; team lead / admin see all.

function staff_scope(): array { $u = user(); return $u['role'] === 'staff' ? [' AND a.assigned_staff_id=? ', [$u['id']]] : ['', []]; }

function staff_can_access($appId) {
  $a = one('SELECT * FROM applications WHERE id=? AND deleted_at IS NULL', [$appId]);
  if (!$a) return null;
  if (user()['role'] === 'staff' && !same($a['assigned_staff_id'], user()['id'])) return null;
  return $a;
}

function lead_summary($staffId): array {
  $r = one("SELECT COUNT(*) AS total, SUM(status='Pending') AS pending, SUM(status='Approved' OR status='Converted') AS approved, SUM(status='Rejected') AS rejected,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') THEN incentive END),0) AS incentive_total,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') AND incentive_status='Paid' THEN incentive END),0) AS incentive_paid
    FROM staff_leads WHERE staff_id=?", [$staffId]);
  return ['total' => $r['total'], 'pending' => num_or0($r['pending']), 'approved' => num_or0($r['approved']), 'rejected' => num_or0($r['rejected']),
    'incentive_total' => num_or0($r['incentive_total']), 'incentive_paid' => num_or0($r['incentive_paid']), 'incentive_due' => num_out(jnum($r['incentive_total']) - jnum($r['incentive_paid']))];
}

get('/api/staff/me', function () {
  json_out(one('SELECT u.id, u.code, u.name, u.mobile, u.email, u.role, s.department, s.services_handled, s.designation FROM users u LEFT JOIN staff_profiles s ON s.user_id=u.id WHERE u.id=?', [user()['id']]));
});

post('/api/staff/me/password', function () {
  $u = one('SELECT * FROM users WHERE id=?', [user()['id']]);
  if (!pw_ok(b('current'), $u['password_hash'] ?? '')) fail(400, 'Current password is wrong');
  if (!truthy(b('next')) || mb_strlen(str(b('next'))) < 4) fail(400, 'New password must be at least 4 characters');
  update('users', $u['id'], ['password_hash' => pw_hash(b('next'))]);
  ok();
});

get('/api/staff/dashboard', function () {
  [$sql, $p] = staff_scope();
  $c = one("SELECT COUNT(*) AS assigned,
      SUM(a.status='Request Received') AS new_apps,
      SUM(a.status='Documents Required') AS pending_docs,
      SUM(a.status='Completed') AS completed,
      SUM(a.status='Completed' AND a.completed_at >= DATE_FORMAT(CURDATE(),'%Y-%m-01')) AS completed_month
    FROM applications a WHERE a.deleted_at IS NULL $sql", $p);
  $fu = q('SELECT f.*, u.name AS customer_name FROM followups f LEFT JOIN users u ON u.id=f.customer_id
    WHERE f.staff_id=? AND f.done=0 AND DATE(f.due_at) <= CURDATE() ORDER BY f.due_at', [user()['id']]);
  json_out([
    'leads' => lead_summary(user()['id']),
    'assigned' => $c['assigned'], 'new_apps' => num_or0($c['new_apps']), 'pending_docs' => num_or0($c['pending_docs']),
    'completed' => num_or0($c['completed']), 'completed_month' => num_or0($c['completed_month']), 'followups_today' => count($fu), 'today' => $fu,
  ]);
});

get('/api/staff/applications', function () {
  [$ssql, $p] = staff_scope();
  $sql = APP_SELECT . " WHERE a.deleted_at IS NULL $ssql";
  if (truthy(qs('q'))) { $sql .= ' AND (a.app_no LIKE ? OR cu.name LIKE ? OR cu.mobile LIKE ?)'; $l = '%' . qs('q') . '%'; array_push($p, $l, $l, $l); }
  if (truthy(qs('status'))) { $sql .= ' AND a.status=?'; $p[] = qs('status'); }
  $sql .= ' ORDER BY a.id DESC LIMIT 200';
  json_out(array_map('shape_app', q($sql, $p)));
});

get('/api/staff/applications/:id', function () {
  if (!staff_can_access(param('id'))) fail(404, 'Not found or not assigned to you');
  json_out(load_application(param('id'), true));
});

post('/api/staff/applications/:id/status', function () {
  $a = staff_can_access(param('id'));
  if (!$a) fail(404, 'Not found or not assigned to you');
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

post('/api/staff/applications/:id/contact', function () {
  $a = staff_can_access(param('id'));
  if (!$a) fail(404, 'Not found');
  audit('Contacted customer via ' . cut(or_(b('channel'), 'call'), 20) . " ({$a['app_no']})", 'application', $a['id']);
  ok();
});

post('/api/staff/documents/:id/verify', function () {
  $d = one('SELECT * FROM documents WHERE id=? AND deleted_at IS NULL', [param('id')]);
  if (!$d || !staff_can_access($d['application_id'])) fail(404, 'Not found');
  $status = b('status') === 'Rejected' ? 'Rejected' : 'Verified';
  update('documents', $d['id'], ['status' => $status, 'remark' => or_(b('remark'), null)]);
  insert('document_access_logs', ['document_id' => $d['id'], 'user_id' => user()['id'], 'action' => strtolower($status), 'ip' => client_ip()]);
  if ($status === 'Rejected') notify($d['customer_id'], ['title' => 'Document reupload needed', 'body' => "{$d['doc_type']}: " . str(or_(b('remark'), 'please upload a clear copy')), 'type' => 'document']);
  audit("Document {$d['doc_type']} $status", 'document', $d['id']);
  ok();
});

post('/api/staff/applications/:id/documents', function () {
  $file = uploaded_file();
  $a = staff_can_access(param('id'));
  if (!$a) fail(404, 'Not found');
  if (!$file) fail(400, 'Choose a file');
  $stored = storage_save($file['buffer']);
  $id = insert('documents', ['application_id' => $a['id'], 'customer_id' => $a['customer_id'], 'doc_type' => cut(or_(b('doc_type'), 'Document'), 80), 'original_name' => $file['originalname'], 'stored_name' => $stored, 'mime' => $file['mimetype'], 'size' => $file['size'], 'status' => truthy(b('final')) ? 'Final' : 'Uploaded', 'uploaded_by' => user()['id']]);
  insert('document_access_logs', ['document_id' => $id, 'user_id' => user()['id'], 'action' => 'uploaded (staff)', 'ip' => client_ip()]);
  if (truthy(b('final'))) notify($a['customer_id'], ['title' => 'Document ready', 'body' => str(b('doc_type')) . " for {$a['app_no']} is available in My Documents", 'type' => 'document']);
  ok(['id' => $id]);
});

// ---- shared leads (staff → admin approval → incentive)
const LEAD_SELECT = 'SELECT l.*, s.name_en AS service_name, a.app_no, a.status AS application_status,
  (SELECT COUNT(*) FROM staff_lead_documents d WHERE d.lead_id=l.id AND d.deleted_at IS NULL) AS doc_count FROM staff_leads l
  LEFT JOIN services s ON s.id=l.service_id LEFT JOIN applications a ON a.id=l.application_id';

get('/api/staff/leads', function () {
  $list = q(LEAD_SELECT . ' WHERE l.staff_id=? ORDER BY l.id DESC LIMIT 300', [user()['id']]);
  json_out(['summary' => lead_summary(user()['id']), 'leads' => $list]);
});

post('/api/staff/leads', function () {
  $m = substr(preg_replace('/\D/', '', str(b('mobile') ?? '')), -10);
  if (!truthy(b('customer_name')) || strlen($m) !== 10) fail(400, 'Customer name and a valid 10-digit mobile are required');
  $last = one("SELECT lead_no FROM staff_leads WHERE lead_no LIKE 'LD-%' ORDER BY id DESC LIMIT 1");
  $n = $last ? ((int) substr($last['lead_no'], 3)) + 1 : 1;
  $lead_no = 'LD-' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
  $id = insert('staff_leads', ['lead_no' => $lead_no, 'staff_id' => user()['id'], 'customer_name' => cut(b('customer_name'), 120), 'mobile' => $m, 'city' => truthy(b('city')) ? cut(b('city'), 80) : null, 'service_id' => or_(b('service_id'), null), 'amount' => num_or_null(b('amount')), 'notes' => truthy(b('notes')) ? cut(b('notes'), 2000) : null]);
  foreach (q("SELECT id FROM users WHERE role IN ('admin','teamlead') AND deleted_at IS NULL") as $a) {
    notify($a['id'], ['title' => 'New lead shared', 'body' => "$lead_no · " . str(b('customer_name')) . ' shared by ' . user()['name'], 'type' => 'lead']);
  }
  audit("Shared lead $lead_no", 'staff_lead', $id);
  ok(['id' => $id, 'lead_no' => $lead_no]);
});

get('/api/staff/leads/monthly', function () {
  json_out(month_rows(q("SELECT DATE_FORMAT(created_at,'%Y-%m') AS month, " . LEAD_MONTH_COLS . " FROM staff_leads WHERE staff_id=? GROUP BY month ORDER BY month DESC LIMIT 24", [user()['id']])));
});

// lead documents: the staff member who shared the lead, team lead and admin
function lead_for_user($id): array {
  $l = one('SELECT * FROM staff_leads WHERE id=?', [$id]);
  if (!$l) fail(404, 'Not found');
  $u = user();
  if ($u['role'] === 'staff' && !same($l['staff_id'], $u['id'])) fail(403, 'You can only see your own leads');
  return $l;
}
function lead_docs($leadId): array {
  return q('SELECT id, lead_id, doc_type, original_name, mime, size, created_at, (stored_name IS NOT NULL) AS has_file FROM staff_lead_documents WHERE lead_id=? AND deleted_at IS NULL ORDER BY id', [$leadId]);
}
get('/api/staff/leads/:id/documents', function () {
  $l = lead_for_user(param('id'));
  json_out(lead_docs($l['id']));
});
post('/api/staff/leads/:id/documents', function () {
  $l = lead_for_user(param('id'));
  $file = uploaded_file();
  if (!$file) fail(400, 'Choose a file to upload');
  $id = insert('staff_lead_documents', ['lead_id' => $l['id'], 'doc_type' => cut(or_(b('doc_type'), 'Document'), 80), 'original_name' => $file['originalname'], 'stored_name' => storage_save($file['buffer']), 'mime' => $file['mimetype'], 'size' => $file['size'], 'uploaded_by' => user()['id']]);
  // already converted → the application gets the document too
  if ($l['application_id']) {
    $a = one('SELECT id, customer_id FROM applications WHERE id=?', [$l['application_id']]);
    if ($a) insert('documents', ['application_id' => $a['id'], 'customer_id' => $a['customer_id'], 'doc_type' => cut(or_(b('doc_type'), 'Document'), 80), 'original_name' => $file['originalname'], 'stored_name' => storage_save($file['buffer']), 'mime' => $file['mimetype'], 'size' => $file['size'], 'uploaded_by' => user()['id']]);
  }
  audit("Uploaded document for lead {$l['lead_no']}", 'staff_lead', $l['id']);
  ok(['id' => $id]);
});
post('/api/staff/lead-documents/:id/delete', function () {
  $d = one('SELECT * FROM staff_lead_documents WHERE id=? AND deleted_at IS NULL', [param('id')]);
  if (!$d) fail(404, 'Not found');
  $l = lead_for_user($d['lead_id']);
  if (user()['role'] === 'staff' && $l['status'] !== 'Pending') fail(400, 'Documents can be removed only while the lead is pending');
  update('staff_lead_documents', $d['id'], ['deleted_at' => now_sql()]);
  ok();
});

get('/api/staff/services-list', function () {
  json_out(q('SELECT s.id, s.name_en, s.documents, c.name_en AS category FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 ORDER BY c.sort, s.sort'));
});

// ---- follow-ups
get('/api/staff/followups', function () {
  json_out(q('SELECT f.*, u.name AS customer_name, a.app_no FROM followups f LEFT JOIN users u ON u.id=f.customer_id LEFT JOIN applications a ON a.id=f.application_id
    WHERE f.staff_id=? AND f.done=0 ORDER BY f.due_at LIMIT 200', [user()['id']]));
});
post('/api/staff/followups', function () {
  if (!truthy(b('due_at'))) fail(400, 'Choose date & time');
  $customerId = or_(b('customer_id'), null);
  if (truthy(b('application_id'))) { $a = staff_can_access(b('application_id')); if (!$a) fail(404, 'Application not found'); $customerId = $a['customer_id']; }
  $id = insert('followups', ['staff_id' => user()['id'], 'customer_id' => $customerId, 'application_id' => or_(b('application_id'), null), 'note' => cut(or_(b('note'), ''), 255), 'kind' => or_(b('kind'), 'call'), 'due_at' => to_sql_dt(b('due_at'))]);
  ok(['id' => $id]);
});
post('/api/staff/followups/:id/done', function () {
  exec_sql('UPDATE followups SET done=1 WHERE id=? AND staff_id=?', [param('id'), user()['id']]);
  ok();
});

// ---- daily report
get('/api/staff/report/today', function () {
  $id = user()['id'];
  $auto = one("SELECT
     (SELECT COUNT(*) FROM audit_logs WHERE user_id=? AND DATE(created_at)=CURDATE() AND action LIKE 'Contacted%') AS calls,
     (SELECT COUNT(*) FROM document_access_logs WHERE user_id=? AND DATE(created_at)=CURDATE() AND action IN ('verified','rejected')) AS docs_verified,
     (SELECT COUNT(*) FROM application_status_history WHERE user_id=? AND DATE(created_at)=CURDATE()) AS status_updates,
     (SELECT COUNT(*) FROM application_status_history WHERE user_id=? AND DATE(created_at)=CURDATE() AND status='Completed') AS completed", [$id, $id, $id, $id]);
  $saved = one('SELECT * FROM daily_reports WHERE staff_id=? AND report_date=CURDATE()', [$id]);
  json_out(['auto' => $auto, 'saved' => $saved]);
});
post('/api/staff/report', function () {
  $n = fn($k) => (int) num_or0(b($k));
  $data = ['calls' => $n('calls'), 'docs_verified' => $n('docs_verified'), 'status_updates' => $n('status_updates'), 'completed' => $n('completed'), 'summary' => or_(b('summary'), null), 'issues' => or_(b('issues'), null)];
  $ex = one('SELECT id FROM daily_reports WHERE staff_id=? AND report_date=CURDATE()', [user()['id']]);
  if ($ex) update('daily_reports', $ex['id'], $data); else insert('daily_reports', ['staff_id' => user()['id'], 'report_date' => date('Y-m-d')] + $data);
  ok();
});
