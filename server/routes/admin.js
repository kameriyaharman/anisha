const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { pool, q, one, insert, update } = require('../db');
const { requireRole, setSessionMinutes } = require('../auth');
const { STATUSES, parseJSON, nextAppNo, nextCustomerCode, nextStaffCode, nextReceiptNo, nextInvoiceNo, audit, notify, addHistory, normMobile } = require('../util');
const { APP_SELECT, shape, loadApplication } = require('../appdata');

const r = express.Router();
const ADMIN = requireRole('admin');
const LEAD = requireRole('admin', 'teamlead');
r.use(LEAD);

const like = (s) => `%${s}%`;
const ok = (res, extra = {}) => res.json({ ok: true, ...extra });

// =============================================================== dashboard
r.get('/dashboard', async (req, res) => {
  const m1 = "DATE_FORMAT(CURDATE(),'%Y-%m-01')";
  const k = await one(`SELECT
    (SELECT COUNT(*) FROM users WHERE role='customer' AND deleted_at IS NULL) AS customers,
    (SELECT COUNT(*) FROM users WHERE role='customer' AND deleted_at IS NULL AND created_at >= ${m1}) AS customers_month,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND submitted_at >= ${m1}) + (SELECT COUNT(*) FROM callback_leads WHERE created_at >= ${m1}) AS leads_month,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status='Request Received') AS new_apps,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND DATE(submitted_at)=CURDATE()) AS new_today,
    (SELECT COUNT(*) FROM staff_applications WHERE status='New') AS join_new,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status IN ('Request Received','Under Review','Documents Required','Partner Assigned','Processing')) AS pending,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status='Documents Required') AS docs_required,
    (SELECT COUNT(*) FROM applications WHERE deleted_at IS NULL AND status='Completed' AND completed_at >= ${m1}) AS completed_month,
    (SELECT COALESCE(SUM(paid_amount),0) FROM payments WHERE paid_at >= ${m1}) AS fees_month,
    (SELECT COALESCE(SUM(commission),0) FROM commissions WHERE created_at >= ${m1}) AS commission_month`);
  const revenue = await q(`SELECT c.name_en AS category, c.slug,
      COALESCE((SELECT SUM(p.paid_amount) FROM payments p JOIN applications a ON a.id=p.application_id JOIN services s ON s.id=a.service_id WHERE s.category_id=c.id AND p.paid_at >= ${m1}),0)
    + COALESCE((SELECT SUM(cm.commission) FROM commissions cm JOIN applications a ON a.id=cm.application_id JOIN services s ON s.id=a.service_id WHERE s.category_id=c.id AND cm.created_at >= ${m1}),0) AS amount
    FROM service_categories c ORDER BY c.sort`);
  const staff = await q(`SELECT u.id, u.name, sp.department,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.deleted_at IS NULL) AS assigned,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.status='Completed') AS completed,
      (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.status NOT IN ('Completed','Rejected','Cancelled')) AS pending
    FROM users u LEFT JOIN staff_profiles sp ON sp.user_id=u.id WHERE u.role='staff' AND u.deleted_at IS NULL ORDER BY u.name`);
  const partners = await q(`SELECT p.id, p.name, COUNT(a.id) AS cases, SUM(a.status='Completed') AS done,
      (SELECT COALESCE(SUM(c.commission),0) FROM commissions c WHERE c.partner_id=p.id) AS commission
    FROM partners p LEFT JOIN applications a ON a.partner_id=p.id AND a.deleted_at IS NULL GROUP BY p.id HAVING cases > 0 ORDER BY cases DESC`);
  const pending = await q(`SELECT status, COUNT(*) AS count, DATEDIFF(NOW(), MIN(updated_at)) AS oldest_days FROM applications
    WHERE deleted_at IS NULL AND status IN ('Request Received','Under Review','Documents Required','Partner Assigned','Processing') GROUP BY status
    ORDER BY FIELD(status,'Request Received','Under Review','Documents Required','Partner Assigned','Processing')`);
  res.json({ kpi: k, revenue, staff, partners, pending });
});

// =============================================================== applications / leads
r.get('/applications', async (req, res) => {
  let sql = `${APP_SELECT} WHERE a.deleted_at IS NULL`;
  const p = [];
  const tab = req.query.tab || 'all';
  if (tab === 'unassigned') sql += ' AND a.assigned_staff_id IS NULL';
  else if (tab === 'others') sql += " AND c.slug NOT IN ('loans','insurance','tax','gst','business','property')";
  else if (tab !== 'all') { sql += ' AND c.slug=?'; p.push(tab); }
  if (req.query.status) { sql += ' AND a.status=?'; p.push(req.query.status); }
  if (req.query.staff) { sql += ' AND a.assigned_staff_id=?'; p.push(req.query.staff); }
  if (req.query.customer) { sql += ' AND a.customer_id=?'; p.push(req.query.customer); }
  if (req.query.q) { sql += ' AND (a.app_no LIKE ? OR cu.name LIKE ? OR cu.mobile LIKE ? OR cu.code LIKE ?)'; p.push(like(req.query.q), like(req.query.q), like(req.query.q), like(req.query.q)); }
  sql += ' ORDER BY a.id DESC LIMIT 500';
  const rows = (await q(sql, p)).map(shape);
  const counts = await q(`SELECT c.slug, COUNT(*) AS n FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id
    WHERE a.deleted_at IS NULL AND a.status NOT IN ('Completed','Rejected','Cancelled') GROUP BY c.slug`);
  const un = await one("SELECT COUNT(*) AS n FROM applications WHERE deleted_at IS NULL AND assigned_staff_id IS NULL AND status NOT IN ('Completed','Rejected','Cancelled')");
  const all = await one("SELECT COUNT(*) AS n FROM applications WHERE deleted_at IS NULL AND status NOT IN ('Completed','Rejected','Cancelled')");
  res.json({ rows, counts: Object.fromEntries(counts.map((c) => [c.slug, c.n])), unassigned: un.n, open: all.n });
});

r.get('/applications/:id', async (req, res) => {
  const a = await loadApplication(req.params.id, { internal: true });
  if (!a) return res.status(404).json({ error: 'Not found' });
  a.assignments = await q('SELECT aa.*, u.name AS staff_name, b.name AS by_name FROM application_assignments aa JOIN users u ON u.id=aa.staff_id LEFT JOIN users b ON b.id=aa.assigned_by WHERE aa.application_id=? ORDER BY aa.id DESC', [a.id]);
  res.json(a);
});

r.post('/applications', async (req, res) => {
  const b = req.body || {};
  const m = normMobile(b.mobile);
  if (m.length !== 10 || !b.name || !b.service_id) return res.status(400).json({ error: 'Customer name, 10-digit mobile and service are required' });
  let cu = await one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [m]);
  if (!cu) {
    const id = await insert('users', { role: 'customer', code: await nextCustomerCode(), name: b.name, mobile: m, language: b.language || 'en' });
    await insert('user_profiles', { user_id: id, city: b.city || null, district: b.district || null });
    cu = { id };
  }
  const s = await one('SELECT * FROM services WHERE id=?', [b.service_id]);
  const app_no = await nextAppNo();
  const id = await insert('applications', { app_no, customer_id: cu.id, service_id: s.id, form_data: b.form_data || {}, amount: Number(b.amount) || null, fee: s.fee, source: b.source || 'office', priority: b.priority || 'Normal' });
  await addHistory(id, 'Request Received', { remark: `Created by ${req.user.name} (${b.source || 'office'})`, user: req.user });
  await audit(req, `Created application ${app_no}`, 'application', id);
  ok(res, { id, app_no });
});

r.post('/applications/:id/assign', async (req, res) => {
  const a = await one('SELECT * FROM applications WHERE id=?', [req.params.id]);
  if (!a) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const data = {};
  for (const k of ['assigned_staff_id', 'partner_id', 'lender_id', 'dsa_code_id']) if (b[k] !== undefined) data[k] = b[k] || null;
  if (b.priority) data.priority = b.priority;
  if (b.amount !== undefined) data.amount = b.amount || null;
  if (b.fee !== undefined) data.fee = b.fee || 0;
  if (data.lender_id && !data.dsa_code_id) {
    const d = await one('SELECT id FROM dsa_codes WHERE lender_id=? AND active=1 ORDER BY id LIMIT 1', [data.lender_id]);
    if (d) data.dsa_code_id = d.id;
  }
  let newStatus = null;
  if (data.partner_id && ['Request Received', 'Under Review'].includes(a.status)) newStatus = 'Partner Assigned';
  else if (data.assigned_staff_id && a.status === 'Request Received') newStatus = 'Under Review';
  if (newStatus) data.status = newStatus;
  await update('applications', a.id, data);
  if (data.assigned_staff_id && data.assigned_staff_id !== a.assigned_staff_id) {
    await q('UPDATE application_assignments SET active=0 WHERE application_id=?', [a.id]);
    await insert('application_assignments', { application_id: a.id, staff_id: data.assigned_staff_id, assigned_by: req.user.id });
    const st = await one('SELECT name FROM users WHERE id=?', [data.assigned_staff_id]);
    await notify(data.assigned_staff_id, { title: 'New application assigned', body: `${a.app_no} assigned to you`, type: 'assignment' });
    await audit(req, `Assigned ${a.app_no} → ${st ? st.name : data.assigned_staff_id}`, 'application', a.id);
  }
  if (newStatus) {
    await addHistory(a.id, newStatus, { remark: newStatus === 'Under Review' ? 'Assigned to our expert' : 'Authorized partner assigned', user: req.user });
    if (b.notify !== false) await notify(a.customer_id, { title: 'Application update', body: `${a.app_no} moved to ${newStatus}`, type: 'application', channel: 'push+sms' });
  }
  await audit(req, `Updated assignment ${a.app_no}`, 'application', a.id);
  ok(res);
});

r.post('/applications/bulk-assign', async (req, res) => {
  const { ids = [], staff_id } = req.body || {};
  if (!staff_id || !ids.length) return res.status(400).json({ error: 'Select applications and a staff member' });
  for (const id of ids) {
    const a = await one('SELECT * FROM applications WHERE id=?', [id]);
    if (!a) continue;
    const data = { assigned_staff_id: staff_id };
    if (a.status === 'Request Received') data.status = 'Under Review';
    await update('applications', id, data);
    await q('UPDATE application_assignments SET active=0 WHERE application_id=?', [id]);
    await insert('application_assignments', { application_id: id, staff_id, assigned_by: req.user.id });
    if (data.status) { await addHistory(id, data.status, { remark: 'Assigned to our expert', user: req.user }); await notify(a.customer_id, { title: 'Application update', body: `${a.app_no} moved to Under Review`, type: 'application' }); }
  }
  await notify(staff_id, { title: 'Applications assigned', body: `${ids.length} application(s) assigned to you`, type: 'assignment' });
  await audit(req, `Bulk assigned ${ids.length} applications → staff ${staff_id}`, 'application', null);
  ok(res);
});

r.post('/applications/:id/status', async (req, res) => {
  const a = await one('SELECT * FROM applications WHERE id=?', [req.params.id]);
  if (!a) return res.status(404).json({ error: 'Not found' });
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
  ok(res);
});

r.delete('/applications/:id', ADMIN, async (req, res) => {
  await update('applications', req.params.id, { deleted_at: new Date() });
  await audit(req, 'Deleted (soft) application', 'application', req.params.id);
  ok(res);
});

// =============================================================== customers
r.get('/customers', async (req, res) => {
  let sql = `SELECT u.id, u.code, u.name, u.mobile, u.email, u.language, u.status, u.created_at, u.delete_requested_at, p.district, p.city,
    (SELECT COUNT(*) FROM applications a WHERE a.customer_id=u.id AND a.deleted_at IS NULL) AS apps,
    (SELECT GROUP_CONCAT(DISTINCT s.name_en SEPARATOR ', ') FROM applications a JOIN services s ON s.id=a.service_id WHERE a.customer_id=u.id AND a.deleted_at IS NULL) AS services,
    (SELECT GROUP_CONCAT(DISTINCT st.name SEPARATOR ', ') FROM applications a JOIN users st ON st.id=a.assigned_staff_id WHERE a.customer_id=u.id AND a.deleted_at IS NULL) AS staff_names
    FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.role='customer' AND u.deleted_at IS NULL`;
  const p = [];
  if (req.query.q) { sql += ' AND (u.name LIKE ? OR u.mobile LIKE ? OR u.code LIKE ? OR p.district LIKE ?)'; p.push(like(req.query.q), like(req.query.q), like(req.query.q), like(req.query.q)); }
  if (req.query.deletion) sql += ' AND u.delete_requested_at IS NOT NULL';
  if (req.query.service_id) { sql += ' AND u.id IN (SELECT customer_id FROM applications WHERE service_id=? AND deleted_at IS NULL)'; p.push(req.query.service_id); }
  if (req.query.category_id) { sql += ' AND u.id IN (SELECT a.customer_id FROM applications a JOIN services s ON s.id=a.service_id WHERE s.category_id=? AND a.deleted_at IS NULL)'; p.push(req.query.category_id); }
  if (req.query.staff_id) { sql += ' AND u.id IN (SELECT customer_id FROM applications WHERE assigned_staff_id=? AND deleted_at IS NULL)'; p.push(req.query.staff_id); }
  sql += ' ORDER BY u.id DESC LIMIT 500';
  res.json(await q(sql, p));
});

// customers filtered / grouped by service or staff
r.get('/customers-by-service', async (req, res) => {
  res.json(await q(`SELECT s.id, s.name_en AS service, c.name_en AS category, COUNT(DISTINCT a.customer_id) AS customers, COUNT(a.id) AS applications
    FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id WHERE a.deleted_at IS NULL GROUP BY s.id ORDER BY c.sort, s.sort`));
});
r.get('/customers-by-staff', async (req, res) => {
  res.json(await q(`SELECT u.id, u.code, u.name, sp.department, COUNT(DISTINCT a.customer_id) AS customers, COUNT(a.id) AS applications,
      (SELECT COUNT(*) FROM staff_leads l WHERE l.staff_id=u.id) AS leads
    FROM users u LEFT JOIN staff_profiles sp ON sp.user_id=u.id LEFT JOIN applications a ON a.assigned_staff_id=u.id AND a.deleted_at IS NULL
    WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL GROUP BY u.id ORDER BY u.name`));
});

r.get('/customers/:id', async (req, res) => {
  const u = await one(`SELECT u.*, p.city, p.district, p.state, p.pin, p.address FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=? AND u.role='customer'`, [req.params.id]);
  if (!u) return res.status(404).json({ error: 'Not found' });
  delete u.password_hash; delete u.totp_secret;
  u.applications = (await q(`${APP_SELECT} WHERE a.customer_id=? AND a.deleted_at IS NULL ORDER BY a.id DESC`, [u.id])).map(shape);
  u.documents = await q('SELECT d.*, a.app_no FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.customer_id=? AND d.deleted_at IS NULL ORDER BY d.id DESC', [u.id]);
  u.consents = await q('SELECT * FROM consent_records WHERE user_id=? ORDER BY id DESC', [u.id]);
  u.payments = await q('SELECT * FROM payments WHERE customer_id=? ORDER BY id DESC', [u.id]);
  await audit(req, `Viewed customer ${u.code}`, 'user', u.id);
  res.json(u);
});

r.put('/customers/:id', async (req, res) => {
  const b = req.body || {};
  const ud = {};
  for (const k of ['name', 'email', 'language', 'status']) if (b[k] !== undefined) ud[k] = b[k];
  if (b.mobile) ud.mobile = normMobile(b.mobile);
  await update('users', req.params.id, ud);
  const pd = {};
  for (const k of ['city', 'district', 'state', 'pin', 'address']) if (b[k] !== undefined) pd[k] = b[k];
  if (Object.keys(pd).length) {
    const ex = await one('SELECT user_id FROM user_profiles WHERE user_id=?', [req.params.id]);
    if (ex) await update('user_profiles', req.params.id, pd, 'user_id'); else await insert('user_profiles', { user_id: req.params.id, ...pd });
  }
  await audit(req, 'Updated customer', 'user', req.params.id);
  ok(res);
});

r.post('/customers/:id/reset-password', async (req, res) => {
  const u = await one("SELECT id, code FROM users WHERE id=? AND role='customer'", [req.params.id]);
  if (!u) return res.status(404).json({ error: 'Not found' });
  const password = crypto.randomBytes(4).toString('hex');
  await update('users', u.id, { password_hash: bcrypt.hashSync(password, 10) });
  await audit(req, `Reset customer password ${u.code}`, 'user', u.id);
  ok(res, { password });
});

// Admin sets any user's password (customer, staff, team lead, admin)
r.post('/users/:id/password', ADMIN, async (req, res) => {
  const u = await one('SELECT id, code, name, role FROM users WHERE id=? AND deleted_at IS NULL', [req.params.id]);
  if (!u) return res.status(404).json({ error: 'User not found' });
  const pw = String((req.body && req.body.password) || '');
  if (pw.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
  await update('users', u.id, { password_hash: bcrypt.hashSync(pw, 10) });
  await audit(req, `Changed password of ${u.role} ${u.code || u.name}`, 'user', u.id);
  ok(res);
});

r.get('/admins', ADMIN, async (req, res) => {
  res.json(await q("SELECT id, code, name, mobile, email, role, status, last_login_at FROM users WHERE role='admin' AND deleted_at IS NULL ORDER BY id"));
});

r.post('/customers/:id/approve-deletion', ADMIN, async (req, res) => {
  const u = await one("SELECT * FROM users WHERE id=? AND role='customer'", [req.params.id]);
  if (!u) return res.status(404).json({ error: 'Not found' });
  // soft delete + anonymise personal data; financial records retained as per rules
  await update('users', u.id, { deleted_at: new Date(), status: 'deleted', name: 'Deleted customer', email: null, mobile: null });
  await q('UPDATE user_profiles SET address=NULL, pin=NULL, dob=NULL WHERE user_id=?', [u.id]);
  await audit(req, `Approved deletion of ${u.code}`, 'user', u.id);
  ok(res);
});

// =============================================================== documents
r.get('/documents', async (req, res) => {
  let sql = `SELECT d.id, d.doc_type, d.original_name, d.status, d.mime, d.size, d.created_at, (d.stored_name IS NOT NULL) AS has_file, a.app_no, u.name AS customer_name, u.code AS customer_code
    FROM documents d LEFT JOIN applications a ON a.id=d.application_id JOIN users u ON u.id=d.customer_id WHERE d.deleted_at IS NULL`;
  const p = [];
  if (req.query.q) { sql += ' AND (a.app_no LIKE ? OR u.name LIKE ? OR d.doc_type LIKE ? OR d.original_name LIKE ?)'; p.push(like(req.query.q), like(req.query.q), like(req.query.q), like(req.query.q)); }
  if (req.query.status) { sql += ' AND d.status=?'; p.push(req.query.status); }
  sql += ' ORDER BY d.id DESC LIMIT 500';
  res.json(await q(sql, p));
});
r.get('/document-access-logs', async (req, res) => {
  res.json(await q(`SELECT l.*, u.name AS user_name, u.role AS user_role, d.original_name, d.doc_type, a.app_no FROM document_access_logs l
    LEFT JOIN users u ON u.id=l.user_id JOIN documents d ON d.id=l.document_id LEFT JOIN applications a ON a.id=d.application_id ORDER BY l.id DESC LIMIT 300`));
});
r.post('/documents/:id/verify', async (req, res) => {
  const status = ['Verified', 'Rejected', 'Final', 'Uploaded'].includes(req.body.status) ? req.body.status : 'Verified';
  const d = await one('SELECT * FROM documents WHERE id=?', [req.params.id]);
  if (!d) return res.status(404).json({ error: 'Not found' });
  await update('documents', d.id, { status, remark: req.body.remark || null });
  await insert('document_access_logs', { document_id: d.id, user_id: req.user.id, action: status.toLowerCase(), ip: req.ip });
  if (status === 'Rejected') await notify(d.customer_id, { title: 'Document reupload needed', body: `${d.doc_type}: ${req.body.remark || 'please upload a clear copy'}`, type: 'document' });
  ok(res);
});
const storage = require('../storage');
r.post('/applications/:id/documents', storage.upload.single('file'), async (req, res) => {
  const a = await one('SELECT * FROM applications WHERE id=?', [req.params.id]);
  if (!a || !req.file) return res.status(400).json({ error: 'Choose a file' });
  const id = await insert('documents', { application_id: a.id, customer_id: a.customer_id, doc_type: String(req.body.doc_type || 'Document').slice(0, 80), original_name: req.file.originalname, stored_name: storage.save(req.file.buffer), mime: req.file.mimetype, size: req.file.size, status: req.body.final ? 'Final' : 'Uploaded', uploaded_by: req.user.id });
  await insert('document_access_logs', { document_id: id, user_id: req.user.id, action: 'uploaded (admin)', ip: req.ip });
  if (req.body.final) await notify(a.customer_id, { title: 'Document ready', body: `${req.body.doc_type} for ${a.app_no} is ready in My Documents`, type: 'document' });
  ok(res, { id });
});

// =============================================================== staff & roles
r.get('/staff', async (req, res) => {
  res.json(await q(`SELECT u.id, u.code, u.name, u.mobile, u.email, u.role, u.status, u.last_login_at, s.department, s.services_handled, s.designation,
     (SELECT COUNT(*) FROM applications a WHERE a.assigned_staff_id=u.id AND a.status NOT IN ('Completed','Rejected','Cancelled')) AS open_cases
    FROM users u LEFT JOIN staff_profiles s ON s.user_id=u.id WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL ORDER BY u.code`));
});
r.post('/staff', ADMIN, async (req, res) => {
  const b = req.body || {};
  if (!b.name || !b.mobile) return res.status(400).json({ error: 'Name and mobile are required' });
  const password = b.password || crypto.randomBytes(5).toString('base64url');
  const code = await nextStaffCode();
  const id = await insert('users', { role: b.role === 'teamlead' ? 'teamlead' : 'staff', code, name: b.name, mobile: normMobile(b.mobile), email: b.email || null, password_hash: bcrypt.hashSync(password, 10) });
  await insert('staff_profiles', { user_id: id, department: b.department || null, services_handled: b.services_handled || null, designation: b.designation || null });
  await audit(req, `Created staff login ${code} (${b.name})`, 'user', id);
  ok(res, { id, code, password });
});
r.put('/staff/:id', ADMIN, async (req, res) => {
  const b = req.body || {};
  const ud = {};
  for (const k of ['name', 'email', 'status']) if (b[k] !== undefined) ud[k] = b[k];
  if (b.role) ud.role = b.role === 'teamlead' ? 'teamlead' : 'staff';
  if (b.mobile) ud.mobile = normMobile(b.mobile);
  await update('users', req.params.id, ud);
  const sd = {};
  for (const k of ['department', 'services_handled', 'designation']) if (b[k] !== undefined) sd[k] = b[k];
  if (Object.keys(sd).length) {
    const ex = await one('SELECT user_id FROM staff_profiles WHERE user_id=?', [req.params.id]);
    if (ex) await update('staff_profiles', req.params.id, sd, 'user_id'); else await insert('staff_profiles', { user_id: req.params.id, ...sd });
  }
  await audit(req, 'Updated staff', 'user', req.params.id);
  ok(res);
});
r.post('/staff/:id/reset-password', ADMIN, async (req, res) => {
  const password = crypto.randomBytes(5).toString('base64url');
  await update('users', req.params.id, { password_hash: bcrypt.hashSync(password, 10) });
  await audit(req, 'Reset staff password', 'user', req.params.id);
  ok(res, { password });
});

r.get('/roles', async (req, res) => {
  const roles = await q('SELECT * FROM roles ORDER BY id');
  const perms = await q('SELECT p.*, r.name AS role FROM permissions p JOIN roles r ON r.id=p.role_id');
  res.json({ roles, perms });
});
r.put('/roles', ADMIN, async (req, res) => {
  const { role, perm_key, scope } = req.body || {};
  const ro = await one('SELECT id FROM roles WHERE name=?', [role]);
  if (!ro || role === 'admin') return res.status(400).json({ error: 'Admin permissions are fixed' });
  if (!scope || scope === 'none') await q('DELETE FROM permissions WHERE role_id=? AND perm_key=?', [ro.id, perm_key]);
  else await q('INSERT INTO permissions (role_id, perm_key, scope) VALUES (?,?,?) ON DUPLICATE KEY UPDATE scope=VALUES(scope)', [ro.id, perm_key, scope]);
  await audit(req, `Permission ${role}.${perm_key} → ${scope || 'none'}`, 'role', ro.id);
  ok(res);
});

// =============================================================== categories / services / forms
r.get('/categories', async (req, res) => {
  res.json(await q('SELECT c.*, (SELECT COUNT(*) FROM services s WHERE s.category_id=c.id) AS services FROM service_categories c ORDER BY c.sort'));
});
r.post('/categories', ADMIN, async (req, res) => {
  const b = req.body || {};
  if (!b.name_en || !b.slug) return res.status(400).json({ error: 'Name and slug required' });
  const id = await insert('service_categories', pick(b, ['slug', 'name_en', 'name_hi', 'name_or', 'icon', 'color', 'description', 'show_web', 'show_app', 'sort', 'active']));
  await audit(req, `Created category ${b.name_en}`, 'category', id);
  ok(res, { id });
});
r.put('/categories/:id', ADMIN, async (req, res) => {
  await update('service_categories', req.params.id, pick(req.body || {}, ['slug', 'name_en', 'name_hi', 'name_or', 'icon', 'color', 'description', 'show_web', 'show_app', 'sort', 'active']));
  await audit(req, 'Updated category', 'category', req.params.id);
  ok(res);
});

const SVC_FIELDS = ['category_id', 'slug', 'name_en', 'name_hi', 'name_or', 'tagline', 'about', 'eligibility', 'rate_text', 'amount_text', 'who_can_apply', 'fee', 'fee_mrp', 'gst_pct', 'govt_fee_text', 'processing_time', 'documents', 'deliverables', 'faqs', 'process_steps', 'compliance_note', 'tags', 'popular', 'active', 'sort'];
r.get('/services', async (req, res) => {
  const p = [];
  let sql = 'SELECT s.*, c.name_en AS category_name, (SELECT COUNT(*) FROM service_fields f WHERE f.service_id=s.id) AS field_count FROM services s JOIN service_categories c ON c.id=s.category_id';
  if (req.query.category) { sql += ' WHERE s.category_id=?'; p.push(req.query.category); }
  sql += ' ORDER BY c.sort, s.sort';
  res.json((await q(sql, p)).map((s) => ({ ...s, documents: parseJSON(s.documents, []), deliverables: parseJSON(s.deliverables, []), faqs: parseJSON(s.faqs, []), process_steps: parseJSON(s.process_steps, []) })));
});
r.get('/services/:id', async (req, res) => {
  const s = await one('SELECT * FROM services WHERE id=?', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Not found' });
  const fields = await q('SELECT * FROM service_fields WHERE service_id=? ORDER BY sort', [s.id]);
  res.json({ ...s, documents: parseJSON(s.documents, []), deliverables: parseJSON(s.deliverables, []), faqs: parseJSON(s.faqs, []), process_steps: parseJSON(s.process_steps, []), fields: fields.map((f) => ({ ...f, options: parseJSON(f.options, []) })) });
});
async function saveFields(serviceId, fields) {
  if (!Array.isArray(fields)) return;
  await q('DELETE FROM service_fields WHERE service_id=?', [serviceId]);
  let i = 0;
  for (const f of fields) {
    if (!f.label) continue;
    await insert('service_fields', { service_id: serviceId, field_key: f.field_key || f.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60), label: f.label, type: f.type || 'text', options: Array.isArray(f.options) ? f.options : String(f.options || '').split(',').map((x) => x.trim()).filter(Boolean), required: f.required ? 1 : 0, condition_text: f.condition_text || null, sort: ++i });
  }
}
r.post('/services', ADMIN, async (req, res) => {
  const b = req.body || {};
  if (!b.name_en || !b.category_id) return res.status(400).json({ error: 'Name and category required' });
  b.slug = b.slug || b.name_en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const id = await insert('services', pick(b, SVC_FIELDS));
  await saveFields(id, b.fields);
  await audit(req, `Created service ${b.name_en}`, 'service', id);
  ok(res, { id });
});
r.put('/services/:id', ADMIN, async (req, res) => {
  const b = req.body || {};
  await update('services', req.params.id, pick(b, SVC_FIELDS));
  await saveFields(req.params.id, b.fields);
  await audit(req, `Updated service ${b.name_en || req.params.id}`, 'service', req.params.id);
  ok(res);
});

function pick(o, keys) { const x = {}; keys.forEach((k) => { if (o[k] !== undefined) x[k] = o[k] === '' ? null : o[k]; }); return x; }

// =============================================================== generic CRUD modules
function crud(path, table, fields, { list, search = [], roleWrite = ADMIN, order = 'id DESC', afterSave } = {}) {
  r.get(`/${path}`, async (req, res) => {
    let sql = list || `SELECT * FROM ${table} t`;
    const p = [];
    const where = [];
    if (req.query.q && search.length) { where.push('(' + search.map((c) => `${c} LIKE ?`).join(' OR ') + ')'); search.forEach(() => p.push(like(req.query.q))); }
    if (req.query.status) { where.push('t.status=?'); p.push(req.query.status); }
    if (where.length) sql += (/\bWHERE\b/i.test(sql) ? ' AND ' : ' WHERE ') + where.join(' AND ');
    sql += ` ORDER BY ${order} LIMIT 500`;
    res.json(await q(sql, p));
  });
  r.post(`/${path}`, roleWrite, async (req, res) => {
    const id = await insert(table, pick(req.body || {}, fields));
    if (afterSave) await afterSave(id, req);
    await audit(req, `Created ${table} #${id}`, table, id);
    ok(res, { id });
  });
  r.put(`/${path}/:id`, roleWrite, async (req, res) => {
    await update(table, req.params.id, pick(req.body || {}, fields));
    if (afterSave) await afterSave(req.params.id, req);
    await audit(req, `Updated ${table} #${req.params.id}`, table, req.params.id);
    ok(res);
  });
  r.delete(`/${path}/:id`, ADMIN, async (req, res) => {
    await q(`DELETE FROM ${table} WHERE id=?`, [req.params.id]);
    await audit(req, `Deleted ${table} #${req.params.id}`, table, req.params.id);
    ok(res);
  });
}

crud('partners', 'partners', ['name', 'type', 'services', 'registration', 'contact_person', 'phone', 'email', 'active'], {
  list: `SELECT t.*, (SELECT COUNT(*) FROM applications a WHERE a.partner_id=t.id) AS cases FROM partners t`, search: ['t.name', 't.type', 't.services'], order: 't.id' });
crud('lenders', 'lenders', ['partner_id', 'name', 'type', 'products', 'eligibility_rules', 'active'], {
  list: `SELECT t.*, (SELECT GROUP_CONCAT(code) FROM dsa_codes d WHERE d.lender_id=t.id AND d.active=1) AS dsa_codes FROM lenders t`, search: ['t.name', 't.products'], order: 't.id' });
crud('dsa-codes', 'dsa_codes', ['lender_id', 'code', 'products', 'valid_till', 'active'], {
  list: 'SELECT t.*, l.name AS lender_name, l.eligibility_rules FROM dsa_codes t JOIN lenders l ON l.id=t.lender_id', search: ['t.code', 'l.name'], order: 't.id' });
crud('commissions', 'commissions', ['application_id', 'partner_id', 'base_amount', 'commission', 'status', 'received_on', 'notes'], {
  list: 'SELECT t.*, a.app_no, p.name AS partner_name, u.name AS customer_name FROM commissions t LEFT JOIN applications a ON a.id=t.application_id LEFT JOIN partners p ON p.id=t.partner_id LEFT JOIN users u ON u.id=a.customer_id',
  search: ['a.app_no', 'p.name'], order: 't.id DESC' });
crud('insurance-policies', 'insurance_policies', ['customer_id', 'application_id', 'policy_type', 'insurer', 'policy_no', 'premium', 'start_date', 'expiry_date', 'renewal_status'], {
  list: 'SELECT t.*, u.name AS customer_name, u.code AS customer_code FROM insurance_policies t JOIN users u ON u.id=t.customer_id', search: ['u.name', 't.policy_no', 't.insurer'], roleWrite: LEAD, order: 't.expiry_date' });
crud('tax-filings', 'tax_filings', ['customer_id', 'application_id', 'return_type', 'period', 'due_date', 'status', 'ack_no'], {
  list: 'SELECT t.*, u.name AS customer_name, u.code AS customer_code FROM tax_filings t JOIN users u ON u.id=t.customer_id', search: ['u.name', 't.return_type', 't.ack_no'], roleWrite: LEAD, order: 't.id DESC' });
crud('property-listings', 'property_listings', ['code', 'title', 'type', 'location', 'area_text', 'price_text', 'rera_no', 'owner_name', 'owner_phone', 'photos', 'map_url', 'description', 'leads', 'status'], {
  list: 'SELECT * FROM property_listings t', search: ['t.code', 't.title', 't.location'], roleWrite: LEAD, order: 't.id DESC' });
crud('appointments', 'appointments', ['customer_id', 'customer_name', 'application_id', 'type', 'scheduled_at', 'staff_id', 'status', 'notes'], {
  list: 'SELECT t.*, s.name AS staff_name, u.mobile AS customer_mobile FROM appointments t LEFT JOIN users s ON s.id=t.staff_id LEFT JOIN users u ON u.id=t.customer_id', search: ['t.customer_name', 't.type'], roleWrite: LEAD, order: 't.scheduled_at' });
crud('complaints', 'complaints', ['issue', 'details', 'assigned_to', 'status', 'resolution'], {
  list: 'SELECT t.*, u.name AS customer_name, u.mobile AS customer_mobile, a.app_no, s.name AS assigned_name FROM complaints t JOIN users u ON u.id=t.customer_id LEFT JOIN applications a ON a.id=t.application_id LEFT JOIN users s ON s.id=t.assigned_to',
  search: ['t.cmp_no', 'u.name', 't.issue'], roleWrite: LEAD, order: 't.id DESC' });
crud('callback-leads', 'callback_leads', ['name', 'mobile', 'service', 'city', 'status', 'assigned_to', 'notes'], {
  list: 'SELECT t.*, s.name AS assigned_name FROM callback_leads t LEFT JOIN users s ON s.id=t.assigned_to', search: ['t.name', 't.mobile', 't.service'], roleWrite: LEAD, order: 't.id DESC' });
crud('join-requests', 'staff_applications', ['name', 'mobile', 'email', 'city', 'position', 'qualification', 'experience', 'message', 'status', 'notes'], {
  list: 'SELECT * FROM staff_applications t', search: ['t.name', 't.mobile', 't.position', 't.city'], roleWrite: LEAD, order: 't.id DESC' });
crud('translations', 'translations', ['tkey', 'en', 'hi', 'od'], { list: 'SELECT * FROM translations t', search: ['t.tkey', 't.en'], order: 't.tkey' });

// =============================================================== staff shared leads
r.get('/staff-leads', async (req, res) => {
  let sql = `SELECT l.*, u.name AS staff_name, u.code AS staff_code, s.name_en AS service_name, a.app_no FROM staff_leads l JOIN users u ON u.id=l.staff_id
    LEFT JOIN services s ON s.id=l.service_id LEFT JOIN applications a ON a.id=l.application_id WHERE 1=1`;
  const p = [];
  if (req.query.status) { sql += ' AND l.status=?'; p.push(req.query.status); }
  if (req.query.staff_id) { sql += ' AND l.staff_id=?'; p.push(req.query.staff_id); }
  if (req.query.q) { sql += ' AND (l.lead_no LIKE ? OR l.customer_name LIKE ? OR l.mobile LIKE ?)'; p.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  const rows = await q(sql + ' ORDER BY l.id DESC LIMIT 500', p);
  const sum = await one(`SELECT SUM(status='Pending') AS pending, SUM(status IN ('Approved','Converted')) AS approved, SUM(status='Rejected') AS rejected,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') THEN incentive END),0) AS incentive_total,
    COALESCE(SUM(CASE WHEN status IN ('Approved','Converted') AND incentive_status<>'Paid' THEN incentive END),0) AS incentive_due FROM staff_leads`);
  res.json({ rows, summary: sum });
});
r.post('/staff-leads/:id/decision', async (req, res) => {
  const l = await one('SELECT * FROM staff_leads WHERE id=?', [req.params.id]);
  if (!l) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const status = b.status === 'Rejected' ? 'Rejected' : 'Approved';
  const incentive = status === 'Approved' ? Number(b.incentive || 0) : 0;
  await update('staff_leads', l.id, { status: l.status === 'Converted' && status === 'Approved' ? 'Converted' : status, incentive, incentive_status: status === 'Approved' ? (b.incentive_status || (incentive > 0 ? 'Pending' : 'Not set')) : 'Not set', admin_remark: b.admin_remark || null, approved_by: req.user.id, approved_at: new Date() });
  await notify(l.staff_id, { title: `Lead ${status.toLowerCase()}`, body: `${l.lead_no} · ${l.customer_name}${status === 'Approved' && incentive ? ` · Incentive ₹${incentive}` : ''}${b.admin_remark ? ' — ' + b.admin_remark : ''}`, type: 'lead' });
  await audit(req, `Lead ${l.lead_no} ${status}${incentive ? ' (incentive ₹' + incentive + ')' : ''}`, 'staff_lead', l.id);
  ok(res);
});
r.post('/staff-leads/:id/incentive', async (req, res) => {
  const l = await one('SELECT * FROM staff_leads WHERE id=?', [req.params.id]);
  if (!l) return res.status(404).json({ error: 'Not found' });
  const st = ['Pending', 'Paid'].includes(req.body.incentive_status) ? req.body.incentive_status : 'Paid';
  await update('staff_leads', l.id, { incentive_status: st, incentive: req.body.incentive !== undefined ? Number(req.body.incentive) : l.incentive });
  if (st === 'Paid') await notify(l.staff_id, { title: 'Incentive paid', body: `₹${req.body.incentive !== undefined ? req.body.incentive : l.incentive} for lead ${l.lead_no}`, type: 'lead' });
  await audit(req, `Incentive ${st} for ${l.lead_no}`, 'staff_lead', l.id);
  ok(res);
});
r.post('/staff-leads/:id/convert', async (req, res) => {
  const l = await one('SELECT * FROM staff_leads WHERE id=?', [req.params.id]);
  if (!l) return res.status(404).json({ error: 'Not found' });
  if (l.application_id) return res.status(400).json({ error: 'Already converted' });
  const serviceId = req.body.service_id || l.service_id;
  if (!serviceId) return res.status(400).json({ error: 'Choose a service for this lead first' });
  let cu = await one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [l.mobile]);
  if (!cu) {
    const id = await insert('users', { role: 'customer', code: await nextCustomerCode(), name: l.customer_name, mobile: l.mobile });
    await insert('user_profiles', { user_id: id, city: l.city || null });
    cu = { id };
  }
  const s = await one('SELECT * FROM services WHERE id=?', [serviceId]);
  const app_no = await nextAppNo();
  const appId = await insert('applications', { app_no, customer_id: cu.id, service_id: s.id, form_data: { lead_no: l.lead_no, notes: l.notes || '' }, amount: l.amount, fee: s.fee, source: 'staff lead', assigned_staff_id: l.staff_id, status: 'Under Review' });
  await insert('application_assignments', { application_id: appId, staff_id: l.staff_id, assigned_by: req.user.id });
  await addHistory(appId, 'Request Received', { remark: `From staff lead ${l.lead_no}`, user: req.user });
  await addHistory(appId, 'Under Review', { remark: 'Assigned to our expert', user: req.user });
  await update('staff_leads', l.id, { application_id: appId, service_id: s.id, status: 'Converted', approved_by: l.approved_by || req.user.id, approved_at: l.approved_at || new Date() });
  await notify(l.staff_id, { title: 'Lead converted', body: `${l.lead_no} is now application ${app_no} (assigned to you)`, type: 'lead' });
  await audit(req, `Converted lead ${l.lead_no} → ${app_no}`, 'staff_lead', l.id);
  ok(res, { app_no, application_id: appId });
});

// =============================================================== payments & invoices
r.get('/payments', async (req, res) => {
  const p = [];
  let sql = `SELECT t.*, u.name AS customer_name, u.code AS customer_code, a.app_no, s.name_en AS service_name, i.invoice_no FROM payments t JOIN users u ON u.id=t.customer_id
    LEFT JOIN applications a ON a.id=t.application_id LEFT JOIN services s ON s.id=a.service_id LEFT JOIN invoices i ON i.payment_id=t.id`;
  if (req.query.q) { sql += ' WHERE (t.receipt_no LIKE ? OR u.name LIKE ? OR a.app_no LIKE ?)'; p.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  res.json(await q(sql + ' ORDER BY t.id DESC LIMIT 500', p));
});
r.post('/payments', async (req, res) => {
  const b = req.body || {};
  const a = await one('SELECT a.*, s.name_en, s.gst_pct FROM applications a JOIN services s ON s.id=a.service_id WHERE a.id=? OR a.app_no=?', [b.application_id || 0, b.app_no || '']);
  if (!a) return res.status(400).json({ error: 'Application not found' });
  const amount = Number(b.amount || a.fee || 0);
  if (!amount) return res.status(400).json({ error: 'Enter fee amount' });
  const gst = b.gst !== undefined && b.gst !== '' ? Number(b.gst) : Math.round(amount * Number(a.gst_pct || 18)) / 100;
  const total = Math.round((amount + gst) * 100) / 100;
  const paid = Number(b.paid_amount || 0);
  const status = paid >= total ? 'Paid' : paid > 0 ? 'Part paid' : 'Unpaid';
  const receipt_no = await nextReceiptNo();
  const id = await insert('payments', { receipt_no, application_id: a.id, customer_id: a.customer_id, amount, gst, total, paid_amount: paid, mode: b.mode || null, status, reference: b.reference || null, paid_at: paid ? new Date() : null });
  if (status === 'Paid') await makeInvoice(id);
  if (paid) await notify(a.customer_id, { title: 'Payment received', body: `₹${paid} received for ${a.app_no}. Receipt ${receipt_no}`, type: 'payment' });
  await audit(req, `Recorded payment ${receipt_no}`, 'payment', id);
  ok(res, { id, receipt_no });
});
r.put('/payments/:id', async (req, res) => {
  const p = await one('SELECT * FROM payments WHERE id=?', [req.params.id]);
  if (!p) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const paid = b.paid_amount !== undefined ? Number(b.paid_amount) : Number(p.paid_amount);
  const status = paid >= Number(p.total) ? 'Paid' : paid > 0 ? 'Part paid' : 'Unpaid';
  await update('payments', p.id, { paid_amount: paid, status, mode: b.mode || p.mode, reference: b.reference || p.reference, paid_at: paid ? (p.paid_at || new Date()) : null });
  if (status === 'Paid') await makeInvoice(p.id);
  if (paid > Number(p.paid_amount)) await notify(p.customer_id, { title: 'Payment received', body: `Payment updated for receipt ${p.receipt_no}`, type: 'payment' });
  await audit(req, `Updated payment ${p.receipt_no} → ${status}`, 'payment', p.id);
  ok(res);
});
async function makeInvoice(paymentId) {
  const ex = await one('SELECT id FROM invoices WHERE payment_id=?', [paymentId]);
  if (ex) return;
  const p = await one('SELECT p.*, s.name_en FROM payments p LEFT JOIN applications a ON a.id=p.application_id LEFT JOIN services s ON s.id=a.service_id WHERE p.id=?', [paymentId]);
  await insert('invoices', { invoice_no: await nextInvoiceNo(), payment_id: p.id, application_id: p.application_id, customer_id: p.customer_id, items: [{ name: `${p.name_en || 'Service'} — service fee`, amount: Number(p.amount) }, { name: 'GST @18%', amount: Number(p.gst) }], total: p.total });
}
r.get('/invoices', async (req, res) => {
  res.json(await q('SELECT i.*, u.name AS customer_name, a.app_no FROM invoices i JOIN users u ON u.id=i.customer_id LEFT JOIN applications a ON a.id=i.application_id ORDER BY i.id DESC LIMIT 500'));
});

// =============================================================== notifications
r.get('/notifications', async (req, res) => {
  res.json(await q(`SELECT audience, language, channel, type, title, body, MIN(created_at) AS created_at, MAX(scheduled_at) AS scheduled_at, COUNT(*) AS recipients
    FROM notifications WHERE audience IS NOT NULL GROUP BY audience, language, channel, type, title, body ORDER BY MIN(id) DESC LIMIT 100`));
});
r.post('/notifications', ADMIN, async (req, res) => {
  const b = req.body || {};
  if (!b.title) return res.status(400).json({ error: 'Title required' });
  let sql = "SELECT id FROM users WHERE role='customer' AND deleted_at IS NULL";
  const p = [];
  if (b.language && b.language !== 'all') { sql += ' AND language=?'; p.push(b.language); }
  if (b.audience === 'active') sql += " AND id IN (SELECT customer_id FROM applications WHERE status NOT IN ('Completed','Rejected','Cancelled'))";
  if (b.audience === 'gst') sql += " AND id IN (SELECT customer_id FROM tax_filings WHERE return_type LIKE 'GSTR%')";
  const users = await q(sql, p);
  const sched = b.scheduled_at ? new Date(b.scheduled_at) : null;
  for (const u of users) {
    await insert('notifications', { user_id: u.id, audience: b.audience || 'all', language: b.language || 'all', channel: b.channel || 'push', type: 'announcement', title: b.title, body: b.body || '', scheduled_at: sched, sent_at: sched && sched > new Date() ? null : new Date(), status: sched && sched > new Date() ? 'scheduled' : 'sent' });
  }
  await audit(req, `Sent notification "${b.title}" to ${users.length} customers`, 'notification', null);
  ok(res, { recipients: users.length });
});

// =============================================================== reports & export
async function reportData(type, from, to) {
  const p = [from, to];
  const range = 'a.submitted_at BETWEEN ? AND ?';
  switch (type) {
    case 'leads_service': return q(`SELECT s.name_en AS service, c.name_en AS category, COUNT(*) AS leads FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id WHERE ${range} AND a.deleted_at IS NULL GROUP BY s.id ORDER BY leads DESC`, p);
    case 'leads_district': return q(`SELECT COALESCE(up.district,'—') AS district, COUNT(*) AS leads FROM applications a LEFT JOIN user_profiles up ON up.user_id=a.customer_id WHERE ${range} AND a.deleted_at IS NULL GROUP BY up.district ORDER BY leads DESC`, p);
    case 'leads_month': return q(`SELECT DATE_FORMAT(a.submitted_at,'%Y-%m') AS month, COUNT(*) AS leads, SUM(a.status='Completed') AS completed FROM applications a WHERE ${range} AND a.deleted_at IS NULL GROUP BY month ORDER BY month`, p);
    case 'conversion': return q(`SELECT c.name_en AS category, COUNT(*) AS leads, SUM(a.status='Completed') AS completed, ROUND(100*SUM(a.status='Completed')/COUNT(*),1) AS conversion_pct FROM applications a JOIN services s ON s.id=a.service_id JOIN service_categories c ON c.id=s.category_id WHERE ${range} AND a.deleted_at IS NULL GROUP BY c.id ORDER BY c.sort`, p);
    case 'revenue': return q(`SELECT c.name_en AS category,
        COALESCE(SUM(pay.paid_amount),0) AS fees, COALESCE((SELECT SUM(cm.commission) FROM commissions cm JOIN applications a2 ON a2.id=cm.application_id JOIN services s2 ON s2.id=a2.service_id WHERE s2.category_id=c.id AND cm.created_at BETWEEN ? AND ?),0) AS commission
        FROM service_categories c LEFT JOIN services s ON s.category_id=c.id LEFT JOIN applications a ON a.service_id=s.id LEFT JOIN payments pay ON pay.application_id=a.id AND pay.paid_at BETWEEN ? AND ? GROUP BY c.id ORDER BY c.sort`, [from, to, from, to]);
    case 'staff': return q(`SELECT u.code, u.name, COUNT(a.id) AS assigned, SUM(a.status='Completed') AS completed, SUM(a.status NOT IN ('Completed','Rejected','Cancelled')) AS pending FROM users u LEFT JOIN applications a ON a.assigned_staff_id=u.id AND a.submitted_at BETWEEN ? AND ? WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL GROUP BY u.id ORDER BY u.code`, p);
    case 'partners': return q(`SELECT pt.name AS partner, pt.type, COUNT(a.id) AS cases, SUM(a.status='Completed') AS done, (SELECT COALESCE(SUM(commission),0) FROM commissions WHERE partner_id=pt.id) AS commission FROM partners pt LEFT JOIN applications a ON a.partner_id=pt.id AND a.submitted_at BETWEEN ? AND ? GROUP BY pt.id ORDER BY cases DESC`, p);
    case 'ageing': return q(`SELECT a.status, COUNT(*) AS count, ROUND(AVG(DATEDIFF(NOW(), a.updated_at)),1) AS avg_days, MAX(DATEDIFF(NOW(), a.updated_at)) AS oldest_days FROM applications a WHERE a.deleted_at IS NULL AND a.status NOT IN ('Completed','Rejected','Cancelled') GROUP BY a.status`, []);
    case 'customers': return q(`SELECT u.code, u.name, u.mobile, u.email, u.language, up.district, u.created_at FROM users u LEFT JOIN user_profiles up ON up.user_id=u.id WHERE u.role='customer' AND u.deleted_at IS NULL ORDER BY u.id`, []);
    case 'applications': return q(`SELECT a.app_no, u.name AS customer, u.mobile, s.name_en AS service, a.status, a.amount, st.name AS staff, pt.name AS partner, a.submitted_at FROM applications a JOIN users u ON u.id=a.customer_id JOIN services s ON s.id=a.service_id LEFT JOIN users st ON st.id=a.assigned_staff_id LEFT JOIN partners pt ON pt.id=a.partner_id WHERE ${range} AND a.deleted_at IS NULL ORDER BY a.id`, p);
    default: return [];
  }
}
function range(req) {
  const to = req.query.to ? `${req.query.to} 23:59:59` : '2100-01-01';
  const from = req.query.from ? `${req.query.from} 00:00:00` : '2000-01-01';
  return [from, to];
}
r.get('/reports/:type', async (req, res) => { const [f, t] = range(req); res.json(await reportData(req.params.type, f, t)); });
r.get('/export/:type', ADMIN, async (req, res) => {
  const [f, t] = range(req);
  const rows = await reportData(req.params.type, f, t);
  await audit(req, `Exported ${req.params.type} report`, 'report', null);
  const cols = rows.length ? Object.keys(rows[0]) : ['no_data'];
  const esc = (v) => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = '﻿' + [cols.join(','), ...rows.map((r0) => cols.map((c) => esc(r0[c])).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="anisha-${req.params.type}-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

// =============================================================== content / settings / audit / backup
r.get('/content', async (req, res) => res.json((await q('SELECT * FROM app_content ORDER BY id')).map((c) => ({ ...c, content: parseJSON(c.content, null) }))));
r.put('/content/:ckey', ADMIN, async (req, res) => {
  const ex = await one('SELECT id FROM app_content WHERE ckey=?', [req.params.ckey]);
  if (ex) await update('app_content', ex.id, { content: req.body.content, title: req.body.title || undefined });
  else await insert('app_content', { ckey: req.params.ckey, title: req.body.title || req.params.ckey, screen: req.body.screen || null, content: req.body.content });
  await audit(req, `Updated app content: ${req.params.ckey}`, 'content', req.params.ckey);
  ok(res);
});

r.get('/settings', async (req, res) => res.json(Object.fromEntries((await q('SELECT * FROM settings')).map((s) => [s.skey, s.svalue]))));
r.put('/settings', ADMIN, async (req, res) => {
  for (const [k, v] of Object.entries(req.body || {})) {
    await q('INSERT INTO settings (skey, svalue) VALUES (?,?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)', [k, String(v)]);
    if (k === 'session_expiry_min') setSessionMinutes(v);
  }
  try { require('./web').clearSiteCache(); } catch (e) { /* ignore */ }
  await audit(req, `Updated settings: ${Object.keys(req.body || {}).join(', ')}`, 'settings', null);
  ok(res);
});

r.get('/audit-logs', async (req, res) => {
  const p = [];
  let sql = 'SELECT * FROM audit_logs';
  if (req.query.q) { sql += ' WHERE actor LIKE ? OR action LIKE ?'; p.push(like(req.query.q), like(req.query.q)); }
  res.json(await q(sql + ' ORDER BY id DESC LIMIT 500', p));
});

r.get('/backup', ADMIN, async (req, res) => {
  const tables = (await q('SHOW TABLES')).map((t) => Object.values(t)[0]);
  const dump = { created_at: new Date().toISOString(), tables: {} };
  for (const t of tables) {
    const rows = await q(`SELECT * FROM \`${t}\``);
    if (t === 'users') rows.forEach((u) => { delete u.password_hash; delete u.totp_secret; });
    dump.tables[t] = rows;
  }
  await q("INSERT INTO settings (skey, svalue) VALUES ('last_backup', ?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)", [new Date().toISOString()]);
  await audit(req, 'Downloaded backup', 'backup', null);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="anisha-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(dump));
});

r.get('/lookups', async (req, res) => {
  res.json({
    staff: await q("SELECT u.id, u.name, u.code, s.department FROM users u LEFT JOIN staff_profiles s ON s.user_id=u.id WHERE u.role IN ('staff','teamlead') AND u.deleted_at IS NULL AND u.status='active' ORDER BY u.name"),
    partners: await q('SELECT id, name, type FROM partners WHERE active=1 ORDER BY name'),
    lenders: await q('SELECT id, name, partner_id FROM lenders WHERE active=1 ORDER BY name'),
    dsa: await q('SELECT id, code, lender_id FROM dsa_codes WHERE active=1'),
    services: await q('SELECT s.id, s.name_en, s.fee, c.name_en AS category FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 ORDER BY c.sort, s.sort'),
    categories: await q('SELECT id, slug, name_en FROM service_categories ORDER BY sort'),
    statuses: STATUSES,
    me: req.user,
  });
});

r.get('/customers-search', async (req, res) => {
  res.json(await q("SELECT id, code, name, mobile FROM users WHERE role='customer' AND deleted_at IS NULL AND (name LIKE ? OR mobile LIKE ? OR code LIKE ?) LIMIT 20", [like(req.query.q || ''), like(req.query.q || ''), like(req.query.q || '')]));
});

// own password
r.post('/me/password', async (req, res) => {
  const { current, next } = req.body || {};
  const u = await one('SELECT * FROM users WHERE id=?', [req.user.id]);
  if (!bcrypt.compareSync(String(current || ''), u.password_hash || '')) return res.status(400).json({ error: 'Current password is wrong' });
  if (!next || String(next).length < 4) return res.status(400).json({ error: 'New password must be at least 4 characters' });
  await update('users', u.id, { password_hash: bcrypt.hashSync(String(next), 10) });
  await audit(req, 'Changed own password', 'user', u.id);
  ok(res);
});

module.exports = r;
