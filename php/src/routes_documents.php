<?php
// Secure document download: access checked per role, every view logged.
// The app opens files in the phone browser through a short-lived signed link (/link → /file?t=…).

function doc_for_user(array $u, $id): array {
  $d = one('SELECT d.*, a.assigned_staff_id FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.id=? AND d.deleted_at IS NULL', [$id]);
  if (!$d) fail(404, 'Not found');
  $ok = $u['role'] === 'admin' || $u['role'] === 'teamlead' || ($u['role'] === 'customer' && same($d['customer_id'], $u['id'])) || ($u['role'] === 'staff' && same($d['assigned_staff_id'], $u['id']));
  if (!$ok) fail(403, 'You can only open documents of customers assigned to you');
  if (!$d['stored_name']) fail(404, 'File not available (sample record)');
  return $d;
}

get('/api/documents/:id/link', function () {
  require_role('customer', 'staff', 'teamlead', 'admin');
  $u = user();
  $d = doc_for_user($u, param('id'));
  // 'tmp' + 'uid' (not 'id') so this can never be used as a login token
  $t = jwt_sign(['tmp' => true, 'purpose' => 'doc', 'doc' => (int) $d['id'], 'uid' => (int) $u['id']], 300);
  json_out(['url' => '/api/documents/' . (int) $d['id'] . '/file?t=' . rawurlencode($t), 'expires_in' => 300]);
});

get('/api/documents/:id/file', function () {
  global $REQ;
  $t = qs('t');
  if ($t) {
    $p = jwt_verify((string) $t);
    if (!$p || ($p['purpose'] ?? '') !== 'doc' || (int) ($p['doc'] ?? 0) !== (int) param('id')) fail(403, 'This link has expired. Please open the document again from the app.');
    $tu = one("SELECT id, role, code, name, mobile, email, language, status FROM users WHERE id=? AND deleted_at IS NULL AND status='active'", [$p['uid'] ?? 0]);
    if (!$tu) fail(403, 'Not allowed');
    $REQ['user'] = $tu;
  }
  require_role('customer', 'staff', 'teamlead', 'admin');
  $u = user();
  $d = doc_for_user($u, param('id'));
  $buf = storage_read($d['stored_name']);
  if ($buf === null) fail(404, 'File missing');
  $download = qs('download') === '1';
  insert('document_access_logs', ['document_id' => $d['id'], 'user_id' => $u['id'], 'action' => $download ? 'downloaded' : 'viewed', 'ip' => client_ip()]);
  header('Content-Type: ' . ($d['mime'] ?: 'application/octet-stream'));
  header('Cache-Control: private, no-store');
  header('Content-Disposition: ' . ($download ? 'attachment' : 'inline') . '; filename="' . rawurlencode($d['original_name'] ?: 'document') . '"');
  header('Content-Length: ' . strlen($buf));
  echo $buf;
  throw new Halt();
});

// ---- documents attached to a staff-shared lead
function lead_doc_for_user(array $u, $id): array {
  $d = one('SELECT d.*, l.staff_id FROM staff_lead_documents d JOIN staff_leads l ON l.id=d.lead_id WHERE d.id=? AND d.deleted_at IS NULL', [$id]);
  if (!$d) fail(404, 'Not found');
  $ok = $u['role'] === 'admin' || $u['role'] === 'teamlead' || ($u['role'] === 'staff' && same($d['staff_id'], $u['id']));
  if (!$ok) fail(403, 'Not allowed');
  if (!$d['stored_name']) fail(404, 'File not available');
  return $d;
}
get('/api/documents/lead/:id/link', function () {
  require_role('staff', 'teamlead', 'admin');
  $u = user();
  $d = lead_doc_for_user($u, param('id'));
  $t = jwt_sign(['tmp' => true, 'purpose' => 'leaddoc', 'doc' => (int) $d['id'], 'uid' => (int) $u['id']], 300);
  json_out(['url' => '/api/documents/lead/' . (int) $d['id'] . '/file?t=' . rawurlencode($t), 'expires_in' => 300]);
});
get('/api/documents/lead/:id/file', function () {
  global $REQ;
  $t = qs('t');
  if ($t) {
    $p = jwt_verify((string) $t);
    if (!$p || ($p['purpose'] ?? '') !== 'leaddoc' || (int) ($p['doc'] ?? 0) !== (int) param('id')) fail(403, 'This link has expired. Please open the document again from the app.');
    $tu = one("SELECT id, role, code, name, mobile, email, language, status FROM users WHERE id=? AND deleted_at IS NULL AND status='active'", [$p['uid'] ?? 0]);
    if (!$tu) fail(403, 'Not allowed');
    $REQ['user'] = $tu;
  }
  require_role('staff', 'teamlead', 'admin');
  $d = lead_doc_for_user(user(), param('id'));
  $buf = storage_read($d['stored_name']);
  if ($buf === null) fail(404, 'File missing');
  header('Content-Type: ' . ($d['mime'] ?: 'application/octet-stream'));
  header('Cache-Control: private, no-store');
  header('Content-Disposition: inline; filename="' . rawurlencode($d['original_name'] ?: 'document') . '"');
  header('Content-Length: ' . strlen($buf));
  echo $buf;
  throw new Halt();
});
