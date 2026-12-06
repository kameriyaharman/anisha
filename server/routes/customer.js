const bcrypt = require('bcryptjs');
const express = require('express');
const { q, one, insert, update } = require('../db');
const { requireRole } = require('../auth');
const storage = require('../storage');
const { parseJSON, nextAppNo, nextComplaintNo, audit, notify, addHistory } = require('../util');
const { APP_SELECT, shape, loadApplication } = require('../appdata');

const r = express.Router();
r.use(requireRole('customer'));

r.get('/', async (req, res) => {
  const u = await one(`SELECT u.id, u.code, u.name, u.mobile, u.email, u.language, u.created_at, u.delete_requested_at, p.city, p.district, p.state, p.pin, p.address
    FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=?`, [req.user.id]);
  const counts = await one(`SELECT
    SUM(status NOT IN ('Completed','Rejected','Cancelled')) AS active, SUM(status='Completed') AS completed, COUNT(*) AS total
    FROM applications WHERE customer_id=? AND deleted_at IS NULL`, [req.user.id]);
  const docs = await one('SELECT COUNT(*) AS n FROM documents WHERE customer_id=? AND deleted_at IS NULL', [req.user.id]);
  const unread = await one('SELECT COUNT(*) AS n FROM notifications WHERE user_id=? AND read_at IS NULL', [req.user.id]);
  res.json({ ...u, stats: { active: Number(counts.active || 0), completed: Number(counts.completed || 0), total: counts.total, documents: docs.n, unread: unread.n } });
});

r.put('/', async (req, res) => {
  const b = req.body || {};
  const userData = {};
  if (b.name) userData.name = String(b.name).slice(0, 120);
  if (b.email !== undefined) userData.email = b.email || null;
  if (['en', 'hi', 'or'].includes(b.language)) userData.language = b.language;
  await update('users', req.user.id, userData);
  const prof = {};
  for (const k of ['city', 'district', 'state', 'pin', 'address']) if (b[k] !== undefined) prof[k] = b[k];
  if (Object.keys(prof).length) {
    const ex = await one('SELECT user_id FROM user_profiles WHERE user_id=?', [req.user.id]);
    if (ex) await update('user_profiles', req.user.id, prof, 'user_id'); else await insert('user_profiles', { user_id: req.user.id, ...prof });
  }
  res.json({ ok: true });
});

r.post('/password', async (req, res) => {
  const { current, next } = req.body || {};
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!bcrypt.compareSync(String(current || ''), u.password_hash || '')) return res.status(400).json({ error: 'Current password is wrong' });
  if (!next || String(next).length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters' });
  await update('users', u.id, { password_hash: bcrypt.hashSync(String(next), 10) });
  res.json({ ok: true });
});

r.post('/delete-request', async (req, res) => {
  await update('users', req.user.id, { delete_requested_at: new Date() });
  await audit(req, 'Customer requested account deletion', 'user', req.user.id);
  res.json({ ok: true, message: 'Deletion request received. Our team will process it as per retention rules.' });
});

// ---- applications -----------------------------------------------------------
r.get('/applications', async (req, res) => {
  const rows = await q(`${APP_SELECT} WHERE a.customer_id=? AND a.deleted_at IS NULL ORDER BY a.id DESC`, [req.user.id]);
  res.json(rows.map((a) => { const x = shape(a); delete x.internal_note; delete x.dsa_code; return x; }));
});

r.get('/applications/:id', async (req, res) => {
  const a = await loadApplication(req.params.id);
  if (!a || a.customer_id !== req.user.id) return res.status(404).json({ error: 'Not found' });
  res.json(a);
});

r.post('/applications', async (req, res) => {
  const b = req.body || {};
  const s = await one('SELECT * FROM services WHERE (id=? OR slug=?) AND active=1', [b.service_id || 0, b.service_slug || b.service_id || '']);
  if (!s) return res.status(400).json({ error: 'Service not found' });
  const fields = await q('SELECT * FROM service_fields WHERE service_id=?', [s.id]);
  const form = b.form_data || {};
  for (const f of fields) {
    if (f.required && !f.condition_text && (form[f.field_key] === undefined || form[f.field_key] === '' || form[f.field_key] === false)) {
      return res.status(400).json({ error: `${f.label} is required` });
    }
  }
  if (!b.declaration) return res.status(400).json({ error: 'Please accept the declaration' });
  const amount = Number(form.loan_amount || form.amount || 0) || null;
  const app_no = await nextAppNo();
  const id = await insert('applications', { app_no, customer_id: req.user.id, service_id: s.id, form_data: form, status: 'Request Received', amount, fee: s.fee, source: b.source === 'app' ? 'app' : 'web' });
  await addHistory(id, 'Request Received', { remark: `Submitted by customer (${b.source === 'app' ? 'app' : 'web'})`, actor: 'Customer' });
  await addHistory(id, 'Request Received', { remark: 'Application ID generated', actor: 'System' });
  if (b.consent_partner) await insert('consent_records', { user_id: req.user.id, version: 'v1.2', purpose: `Share details with partners for ${app_no}`, ip: req.ip });
  await notify(req.user.id, { title: 'Request submitted', body: `${app_no} · ${s.name_en} received. Our team will call you within 1 working day.`, type: 'application' });
  await audit(req, `Submitted application ${app_no}`, 'application', id);
  res.json({ ok: true, id, app_no, submitted_at: new Date() });
});

r.post('/applications/:id/cancel', async (req, res) => {
  const a = await one('SELECT * FROM applications WHERE id=? AND customer_id=?', [req.params.id, req.user.id]);
  if (!a) return res.status(404).json({ error: 'Not found' });
  if (!['Request Received', 'Under Review', 'Documents Required'].includes(a.status)) return res.status(400).json({ error: 'This application can no longer be cancelled online. Please contact support.' });
  await update('applications', a.id, { status: 'Cancelled' });
  await addHistory(a.id, 'Cancelled', { remark: 'Cancelled by customer', actor: 'Customer' });
  res.json({ ok: true });
});

// ---- documents --------------------------------------------------------------
r.get('/documents', async (req, res) => {
  res.json(await q(`SELECT d.id, d.doc_type, d.original_name, d.mime, d.size, d.status, d.remark, d.created_at, a.app_no, (d.stored_name IS NOT NULL) AS has_file
    FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.customer_id=? AND d.deleted_at IS NULL ORDER BY d.id DESC`, [req.user.id]));
});

r.post('/applications/:id/documents', storage.upload.single('file'), async (req, res) => {
  const a = await one('SELECT * FROM applications WHERE id=? AND customer_id=?', [req.params.id, req.user.id]);
  if (!a) return res.status(404).json({ error: 'Not found' });
  if (!req.file) return res.status(400).json({ error: 'Please choose a file' });
  const docType = String(req.body.doc_type || 'Document').slice(0, 80);
  // replace an existing doc of the same type
  const old = await one('SELECT * FROM documents WHERE application_id=? AND doc_type=? AND deleted_at IS NULL', [a.id, docType]);
  const stored = storage.save(req.file.buffer);
  let id;
  if (old) {
    if (old.stored_name) storage.remove(old.stored_name);
    await update('documents', old.id, { original_name: req.file.originalname, stored_name: stored, mime: req.file.mimetype, size: req.file.size, status: 'Uploaded', remark: null, uploaded_by: req.user.id });
    id = old.id;
    await insert('document_access_logs', { document_id: id, user_id: req.user.id, action: 'replaced', ip: req.ip });
  } else {
    id = await insert('documents', { application_id: a.id, customer_id: req.user.id, doc_type: docType, original_name: req.file.originalname, stored_name: stored, mime: req.file.mimetype, size: req.file.size, uploaded_by: req.user.id });
    await insert('document_access_logs', { document_id: id, user_id: req.user.id, action: 'uploaded', ip: req.ip });
  }
  // remove from pending list if staff requested it
  const pending = parseJSON(a.pending_docs, []);
  const left = pending.filter((p) => p.toLowerCase() !== docType.toLowerCase());
  if (left.length !== pending.length) await update('applications', a.id, { pending_docs: left });
  if (a.assigned_staff_id) await notify(a.assigned_staff_id, { title: 'Document uploaded', body: `${a.app_no}: ${docType} uploaded by customer`, type: 'document' });
  res.json({ ok: true, id });
});

r.delete('/documents/:id', async (req, res) => {
  const d = await one('SELECT * FROM documents WHERE id=? AND customer_id=? AND deleted_at IS NULL', [req.params.id, req.user.id]);
  if (!d) return res.status(404).json({ error: 'Not found' });
  if (d.status === 'Verified' || d.status === 'Final') return res.status(400).json({ error: 'Verified documents cannot be deleted' });
  await update('documents', d.id, { deleted_at: new Date() });
  await insert('document_access_logs', { document_id: d.id, user_id: req.user.id, action: 'deleted', ip: req.ip });
  res.json({ ok: true });
});

// ---- notifications / reminders ---------------------------------------------
r.get('/notifications', async (req, res) => {
  res.json(await q('SELECT id, title, body, type, link, read_at, created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100', [req.user.id]));
});
r.post('/notifications/read', async (req, res) => {
  await q('UPDATE notifications SET read_at=NOW() WHERE user_id=? AND read_at IS NULL', [req.user.id]);
  res.json({ ok: true });
});

r.get('/reminders', async (req, res) => {
  const tax = await q("SELECT return_type, period, due_date, status FROM tax_filings WHERE customer_id=? AND due_date IS NOT NULL AND status<>'Filed' ORDER BY due_date", [req.user.id]);
  const ins = await q('SELECT policy_type, insurer, expiry_date FROM insurance_policies WHERE customer_id=? AND expiry_date >= CURDATE() ORDER BY expiry_date', [req.user.id]);
  const items = [
    ...tax.map((t) => ({ title: `${t.return_type} (${t.period})`, date: t.due_date, kind: 'tax' })),
    ...ins.map((p) => ({ title: `${p.policy_type} insurance renewal`, date: p.expiry_date, kind: 'insurance' })),
  ].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  res.json(items);
});

// ---- payments ---------------------------------------------------------------
r.get('/payments', async (req, res) => {
  res.json(await q(`SELECT p.*, a.app_no, s.name_en AS service_name FROM payments p LEFT JOIN applications a ON a.id=p.application_id LEFT JOIN services s ON s.id=a.service_id
    WHERE p.customer_id=? ORDER BY p.id DESC`, [req.user.id]));
});

r.post('/applications/:id/pay', async (req, res) => {
  const a = await one('SELECT a.*, s.name_en, s.gst_pct FROM applications a JOIN services s ON s.id=a.service_id WHERE a.id=? AND a.customer_id=?', [req.params.id, req.user.id]);
  if (!a) return res.status(404).json({ error: 'Not found' });
  const fee = Number(a.fee || 0);
  if (!fee) return res.status(400).json({ error: 'No service fee is due for this application' });
  const mode = ['UPI', 'Card / Net banking', 'Pay at office'].includes(req.body.mode) ? req.body.mode : 'Pay at office';
  const existing = await one("SELECT * FROM payments WHERE application_id=? AND status IN ('Paid','Pending','Unpaid')", [a.id]);
  if (existing && existing.status === 'Paid') return res.status(400).json({ error: 'Already paid' });
  const gst = Math.round(fee * Number(a.gst_pct || 18)) / 100;
  const { nextReceiptNo } = require('../util');
  let pid = existing && existing.id;
  if (!pid) pid = await insert('payments', { receipt_no: await nextReceiptNo(), application_id: a.id, customer_id: req.user.id, amount: fee, gst, total: fee + gst, mode, status: 'Unpaid' });
  else await update('payments', pid, { mode });
  res.json({ ok: true, payment_id: pid, total: fee + gst, message: mode === 'Pay at office' ? 'Please pay at our office or to your relationship manager. Receipt will appear here once recorded.' : 'Online payment gateway goes live in Phase 2. For now our team will share a UPI / payment link with you.' });
});

// ---- complaints / appointments ---------------------------------------------
r.get('/complaints', async (req, res) => {
  res.json(await q('SELECT c.*, a.app_no FROM complaints c LEFT JOIN applications a ON a.id=c.application_id WHERE c.customer_id=? ORDER BY c.id DESC', [req.user.id]));
});
r.post('/complaints', async (req, res) => {
  const b = req.body || {};
  if (!b.details) return res.status(400).json({ error: 'Please describe the issue' });
  let appId = null;
  if (b.application_id) { const a = await one('SELECT id FROM applications WHERE id=? AND customer_id=?', [b.application_id, req.user.id]); appId = a ? a.id : null; }
  const cmp_no = await nextComplaintNo();
  await insert('complaints', { cmp_no, customer_id: req.user.id, application_id: appId, issue: String(b.issue || b.details).slice(0, 160), details: b.details });
  res.json({ ok: true, cmp_no });
});

r.post('/appointments', async (req, res) => {
  const b = req.body || {};
  if (!b.scheduled_at) return res.status(400).json({ error: 'Choose a date' });
  await insert('appointments', { customer_id: req.user.id, customer_name: req.user.name, type: String(b.type || 'Consultation').slice(0, 80), scheduled_at: new Date(b.scheduled_at), notes: b.notes || null });
  res.json({ ok: true });
});

module.exports = r;
