<?php
// Secure document download: access checked per role, every view logged.

get('/api/documents/:id/file', function () {
  require_role('customer', 'staff', 'teamlead', 'admin');
  $d = one('SELECT d.*, a.assigned_staff_id FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.id=? AND d.deleted_at IS NULL', [param('id')]);
  if (!$d) fail(404, 'Not found');
  $u = user();
  $ok = $u['role'] === 'admin' || $u['role'] === 'teamlead' || ($u['role'] === 'customer' && same($d['customer_id'], $u['id'])) || ($u['role'] === 'staff' && same($d['assigned_staff_id'], $u['id']));
  if (!$ok) fail(403, 'You can only open documents of customers assigned to you');
  if (!$d['stored_name']) fail(404, 'File not available (sample record)');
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
