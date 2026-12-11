const bcrypt = require('bcryptjs');
// Staff app API — staff see ONLY applications assigned to them; team lead / admin see all.
const express = require('express');
const { q, one, insert, update } = require('../db');
const { requireRole } = require('../auth');
const storage = require('../storage');
const { STATUSES, audit, notify, addHistory } = require('../util');
const { APP_SELECT, shape, loadApplication } = require('../appdata');

const r = express.Router();
r.use(requireRole('staff', 'teamlead', 'admin'));

const scoped = (req) => (req.user.role === 'staff' ? { sql: ' AND a.assigned_staff_id=? ', p: [req.user.id] } : { sql: '', p: [] });

async function canAccess(req, appId) {
  const a = await one('SELECT * FROM applications WHERE id=? AND deleted_at IS NULL', [appId]);
  if (!a) return null;
  if (req.user.role === 'staff' && a.assigned_staff_id !== req.user.id) return null;
  return a;
}

r.get('/me', async (req, res) => {
  const u = await one('SELECT u.id, u.code, u.name, u.mobile, u.email, u.role, s.department, s.services_handled, s.designation FROM users u LEFT JOIN staff_profiles s ON s.user_id=u.id WHERE u.id=?', [req.user.id]);
  res.json(u);
});

r.post('/me/password', async (req, res) => {
  const { current, next } = req.body || {};
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!bcrypt.compareSync(String(current || ''), u.password_hash || '')) return res.status(400).json({ error: 'Current password is wrong' });
  if (!next || String(next).length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters' });
  await update('users', u.id, { password_hash: bcrypt.hashSync(String(next), 10) });
  res.json({ ok: true });
});

r.get('/dashboard', async (req, res) => {
  const s = scoped(req);
  const c = await one(`SELECT COUNT(*) AS assigned,
      SUM(a.status='Request Received') AS new_apps,
      SUM(a.status='Documents Required') AS pending_docs,
      SUM(a.status='Completed') AS completed,
      SUM(a.status='Completed' AND a.completed_at >= DATE_FORMAT(CURDATE(),'%Y-%m-01')) AS completed_month
    FROM applications a WHERE a.deleted_at IS NULL ${s.sql}`, s.p);
  const fu = await q(`SELECT f.*, u.name AS customer_name FROM followups f LEFT JOIN users u ON u.id=f.customer_id
    WHERE f.staff_id=? AND f.done=0 AND DATE(f.due_at) <= CURDATE() ORDER BY f.due_at`, [req.user.id]);
  const ls = await leadSummary(req.user.id);
  res.json({
    leads: ls,
    assigned: c.assigned, new_apps: Number(c.new_apps || 0), pending_docs: Number(c.pending_docs || 0),
    completed: Number(c.completed || 0), completed_month: Number(c.completed_month || 0), followups_today: fu.length, today: fu,
  });
});

r.get('/applications', async (req, res) => {
  const s = scoped(req);
  let sql = `${APP_SELECT} WHERE a.deleted_at IS NULL ${s.sql}`;
  const p = [...s.p];
  if (req.query.q) { sql += ' AND (a.app_no LIKE ? OR cu.name LIKE ? OR cu.mobile LIKE ?)'; p.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`); }
  if (req.query.status) { sql += ' AND a.status=?'; p.push(req.query.status); }
  sql += ' ORDER BY a.id DESC LIMIT 200';
  res.json((await q(sql, p)).map((a) => shape(a)));
});

r.get('/applications/:id', async (req, res) => {
  if (!(await canAccess(req, req.params.id))) return res.status(404).json({ error: 'Not found or not assigned to you' });
  res.json(await loadApplication(req.params.id, { internal: true }));
});

r.post('/applications/:id/status', async (req, res) => {
  const a = await canAccess(req, req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found or not assigned to you' });
  const b = req.body || {};
  if (!STATUSES.includes(b.status)) return res.status(400).json({ error: 'Invalid status' });
  const data = { status: b.status };
  if (b.remark !== undefined) data.customer_remark = b.remark || null;
  if (b.internal_note) data.internal_note = b.internal_note;
  if (Array.isArray(b.pending_docs)) data.pending_docs = b.pending_docs;
  if (b.status === 'Completed') data.completed_at = new Date();
  await update('applications', a.id, data);
  await addHistory(a.id, b.status, { remark: b.remark || null, internal: b.internal_note || null, user: req.user });
  if (b.notify !== false) await notify(a.customer_id, { title: 'Application update', body: `${a.app_no} moved to ${b.status}${b.remark ? ' — ' + b.remark : ''}`, type: 'application', channel: 'push+sms' });
  await audit(req, `Status → ${b.status} (${a.app_no})`, 'application', a.id);
  res.json({ ok: true });
});

r.post('/applications/:id/contact', async (req, res) => {
  const a = await canAccess(req, req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  await audit(req, `Contacted customer via ${String(req.body.channel || 'call').slice(0, 20)} (${a.app_no})`, 'application', a.id);
  res.json({ ok: true });
});

r.post('/documents/:id/verify', async (req, res) => {
  const d = await one('SELECT * FROM documents WHERE id=? AND deleted_at IS NULL', [req.params.id]);
  if (!d || !(await canAccess(req, d.application_id))) return res.status(404).json({ error: 'Not found' });
  const status = req.body.status === 'Rejected' ? 'Rejected' : 'Verified';
  await update('documents', d.id, { status, remark: req.body.remark || null });
  await insert('document_access_logs', { document_id: d.id, user_id: req.user.id, action: status.toLowerCase(), ip: req.ip });
  if (status === 'Rejected') await notify(d.customer_id, { title: 'Document reupload needed', body: `${d.doc_type}: ${req.body.remark || 'please upload a clear copy'}`, type: 'document' });
  await audit(req, `Document ${d.doc_type} ${status}`, 'document', d.id);
  res.json({ ok: true });
});

r.post('/applications/:id/documents', storage.upload.single('file'), async (req, res) => {
  const a = await canAccess(req, req.params.id);
  if (!a) return res.status(404).json({ error: 'Not found' });
  if (!req.file) return res.status(400).json({ error: 'Choose a file' });
  const stored = storage.save(req.file.buffer);
  const id = await insert('documents', { application_id: a.id, customer_id: a.customer_id, doc_type: String(req.body.doc_type || 'Document').slice(0, 80), original_name: req.file.originalname, stored_name: stored, mime: req.file.mimetype, size: req.file.size, status: req.body.final ? 'Final' : 'Uploaded', uploaded_by: req.user.id });
  await insert('document_access_logs', { document_id: id, user_id: req.user.id, action: 'uploaded (staff)', ip: req.ip });
  if (req.body.final) await notify(a.customer_id, { title: 'Document ready', body: `${req.body.doc_type} for ${a.app_no} is available in My Documents`, type: 'document' });
  res.json({ ok: true, id });
});

// ---- shared leads (staff → admin approval → incentive) ---------------------
const LEAD_SELECT = `SELECT l.*, s.name_en AS service_name, a.app_no, a.status AS application_status FROM staff_leads l
  LEFT JOIN services s ON s.id=l.service_id LEFT JOIN applications a ON a.id=l.application_id`;

async function leadSummary(staffId) {
  const r = await one(`SELECT COUNT(*) AS total, SUM(status='Pending') AS pending, SUM(status='Approved' OR status='Converted') AS approved, SUM(status='Rejected') AS rejected,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') THEN incentive END),0) AS incentive_total,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') AND incentive_status='Paid' THEN incentive END),0) AS incentive_paid
    FROM staff_leads WHERE staff_id=?`, [staffId]);
  return { total: r.total, pending: Number(r.pending || 0), approved: Number(r.approved || 0), rejected: Number(r.rejected || 0), incentive_total: Number(r.incentive_total), incentive_paid: Number(r.incentive_paid), incentive_due: Number(r.incentive_total) - Number(r.incentive_paid) };
}

r.get('/leads', async (req, res) => {
  const list = await q(`${LEAD_SELECT} WHERE l.staff_id=? ORDER BY l.id DESC LIMIT 300`, [req.user.id]);
  res.json({ summary: await leadSummary(req.user.id), leads: list });
});

r.post('/leads', async (req, res) => {
  const b = req.body || {};
  const m = String(b.mobile || '').replace(/\D/g, '').slice(-10);
  if (!b.customer_name || m.length !== 10) return res.status(400).json({ error: 'Customer name and a valid 10-digit mobile are required' });
  const last = await one("SELECT lead_no FROM staff_leads WHERE lead_no LIKE 'LD-%' ORDER BY id DESC LIMIT 1");
  const n = last ? parseInt(last.lead_no.slice(3), 10) + 1 : 1;
  const lead_no = 'LD-' + String(n).padStart(4, '0');
  const id = await insert('staff_leads', { lead_no, staff_id: req.user.id, customer_name: String(b.customer_name).slice(0, 120), mobile: m, city: b.city ? String(b.city).slice(0, 80) : null, service_id: b.service_id || null, amount: Number(b.amount) || null, notes: b.notes ? String(b.notes).slice(0, 2000) : null });
  const admins = await q("SELECT id FROM users WHERE role IN ('admin','teamlead') AND deleted_at IS NULL");
  for (const a of admins) await notify(a.id, { title: 'New lead shared', body: `${lead_no} · ${b.customer_name} shared by ${req.user.name}`, type: 'lead' });
  await audit(req, `Shared lead ${lead_no}`, 'staff_lead', id);
  res.json({ ok: true, id, lead_no });
});

r.get('/services-list', async (req, res) => {
  res.json(await q('SELECT s.id, s.name_en, c.name_en AS category FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 ORDER BY c.sort, s.sort'));
});

// ---- follow-ups -------------------------------------------------------------
r.get('/followups', async (req, res) => {
  res.json(await q(`SELECT f.*, u.name AS customer_name, a.app_no FROM followups f LEFT JOIN users u ON u.id=f.customer_id LEFT JOIN applications a ON a.id=f.application_id
    WHERE f.staff_id=? AND f.done=0 ORDER BY f.due_at LIMIT 200`, [req.user.id]));
});
r.post('/followups', async (req, res) => {
  const b = req.body || {};
  if (!b.due_at) return res.status(400).json({ error: 'Choose date & time' });
  let customerId = b.customer_id || null;
  if (b.application_id) { const a = await canAccess(req, b.application_id); if (!a) return res.status(404).json({ error: 'Application not found' }); customerId = a.customer_id; }
  const id = await insert('followups', { staff_id: req.user.id, customer_id: customerId, application_id: b.application_id || null, note: String(b.note || '').slice(0, 255), kind: b.kind || 'call', due_at: new Date(b.due_at) });
  res.json({ ok: true, id });
});
r.post('/followups/:id/done', async (req, res) => {
  await q('UPDATE followups SET done=1 WHERE id=? AND staff_id=?', [req.params.id, req.user.id]);
  res.json({ ok: true });
});

// ---- daily report -----------------------------------------------------------
r.get('/report/today', async (req, res) => {
  const auto = await one(`SELECT
     (SELECT COUNT(*) FROM audit_logs WHERE user_id=? AND DATE(created_at)=CURDATE() AND action LIKE 'Contacted%') AS calls,
     (SELECT COUNT(*) FROM document_access_logs WHERE user_id=? AND DATE(created_at)=CURDATE() AND action IN ('verified','rejected')) AS docs_verified,
     (SELECT COUNT(*) FROM application_status_history WHERE user_id=? AND DATE(created_at)=CURDATE()) AS status_updates,
     (SELECT COUNT(*) FROM application_status_history WHERE user_id=? AND DATE(created_at)=CURDATE() AND status='Completed') AS completed`, [req.user.id, req.user.id, req.user.id, req.user.id]);
  const saved = await one('SELECT * FROM daily_reports WHERE staff_id=? AND report_date=CURDATE()', [req.user.id]);
  res.json({ auto, saved });
});
r.post('/report', async (req, res) => {
  const b = req.body || {};
  const data = { calls: +b.calls || 0, docs_verified: +b.docs_verified || 0, status_updates: +b.status_updates || 0, completed: +b.completed || 0, summary: b.summary || null, issues: b.issues || null };
  const ex = await one('SELECT id FROM daily_reports WHERE staff_id=? AND report_date=CURDATE()', [req.user.id]);
  if (ex) await update('daily_reports', ex.id, data); else await insert('daily_reports', { staff_id: req.user.id, report_date: new Date().toISOString().slice(0, 10), ...data });
  res.json({ ok: true });
});

module.exports = r;
