const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { q, one, insert, update } = require('../db');
const { sign } = require('../auth');
const { parseJSON, nextCustomerCode, audit, normMobile, STATUSES } = require('../util');

const r = express.Router();
const formLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again in a few minutes' } });
const loginLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again later' } });


function localName(row, lang) {
  if (lang === 'hi' && row.name_hi) return row.name_hi;
  if ((lang === 'or' || lang === 'od') && row.name_or) return row.name_or;
  return row.name_en;
}

// ---- catalog ----------------------------------------------------------------
r.get('/catalog', async (req, res) => {
  const lang = req.query.lang || 'en';
  const app = req.query.app === '1';
  const cats = await q(`SELECT * FROM service_categories WHERE active=1 ${app ? 'AND show_app=1' : ''} ORDER BY sort`);
  const svcs = await q('SELECT id, category_id, slug, name_en, name_hi, name_or, tagline, rate_text, amount_text, who_can_apply, fee, fee_mrp, processing_time, popular FROM services WHERE active=1 ORDER BY sort');
  res.json(cats.map((c) => ({
    id: c.id, slug: c.slug, name: localName(c, lang), name_en: c.name_en, name_hi: c.name_hi, name_or: c.name_or, icon: c.icon, color: c.color, description: c.description,
    services: svcs.filter((s) => s.category_id === c.id).map((s) => ({ ...s, name: localName(s, lang) })),
  })));
});

r.get('/services/:slug', async (req, res) => {
  const lang = req.query.lang || 'en';
  const s = await one('SELECT s.*, c.slug AS category_slug, c.name_en AS category_name FROM services s JOIN service_categories c ON c.id=s.category_id WHERE (s.slug=? OR s.id=?) AND s.active=1', [req.params.slug, req.params.slug]);
  if (!s) return res.status(404).json({ error: 'Service not found' });
  const fields = await q('SELECT field_key, label, type, options, required, condition_text, sort FROM service_fields WHERE service_id=? ORDER BY sort', [s.id]);
  res.json({ ...s, name: localName(s, lang), documents: parseJSON(s.documents, []), deliverables: parseJSON(s.deliverables, []), faqs: parseJSON(s.faqs, []), process_steps: parseJSON(s.process_steps, []), fields: fields.map((f) => ({ ...f, options: parseJSON(f.options, []) })) });
});

r.get('/content', async (req, res) => {
  const rows = await q('SELECT ckey, content FROM app_content');
  const out = {};
  rows.forEach((x) => { out[x.ckey] = parseJSON(x.content, null); });
  const st = await q("SELECT skey, svalue FROM settings WHERE skey IN ('phone','whatsapp','email','office_address','consent_version')");
  out.contact = Object.fromEntries(st.map((x) => [x.skey, x.svalue]));
  res.json(out);
});

r.get('/translations', async (req, res) => {
  const rows = await q('SELECT tkey, en, hi, od FROM translations');
  const out = { en: {}, hi: {}, or: {} };
  rows.forEach((t) => { out.en[t.tkey] = t.en; out.hi[t.tkey] = t.hi || t.en; out.or[t.tkey] = t.od || t.en; });
  res.json(out);
});

r.get('/statuses', (req, res) => res.json(STATUSES));

// ---- callback lead ----------------------------------------------------------
r.post('/leads/callback', formLimiter, async (req, res) => {
  const { name, mobile, service, city } = req.body || {};
  const m = normMobile(mobile);
  if (!name || m.length !== 10) return res.status(400).json({ error: 'Please enter your name and a valid 10-digit mobile number' });
  await insert('callback_leads', { name: String(name).slice(0, 120), mobile: m, service: String(service || '').slice(0, 120), city: String(city || '').slice(0, 80), source: req.body.source || 'website' });
  res.json({ ok: true, message: 'Thank you! Our expert will call you within 30 minutes (Mon–Sat 9:30 AM – 7 PM).' });
});

// ---- Join Our Staff (career applications) ----------------------------------
r.post('/join', formLimiter, async (req, res) => {
  const b = req.body || {};
  const m = normMobile(b.mobile);
  if (!b.name || m.length !== 10) return res.status(400).json({ error: 'Please enter your name and a valid 10-digit mobile number' });
  const cut = (v, n) => (v ? String(v).slice(0, n) : null);
  await insert('staff_applications', { name: cut(b.name, 120), mobile: m, email: cut(b.email, 160), city: cut(b.city, 80), position: cut(b.position, 80), qualification: cut(b.qualification, 120), experience: cut(b.experience, 60), message: cut(b.message, 2000) });
  res.json({ ok: true, message: 'Thank you for your interest! Our team will review your details and contact you.' });
});

// tells the user which login screen to use when the account exists under another role
async function roleHint(login, wantRoles) {
  const l = String(login || '').trim();
  const u = await one('SELECT role FROM users WHERE deleted_at IS NULL AND (mobile=? OR email=? OR code=?) LIMIT 1', [normMobile(l) || '-', l.toLowerCase(), l.toUpperCase()]);
  if (!u || wantRoles.includes(u.role)) return null;
  if (u.role === 'customer') return 'This number is registered as a customer. Please use Customer Login (website /login or app Login screen).';
  if (u.role === 'staff') return 'This is a staff account. Please use Staff login in the ANISHA ONE app.';
  return 'This is an admin account. Please login at /admin.';
}

// ---- customer: mobile + password ------------------------------------------
function userOut(u) { return { id: u.id, code: u.code, name: u.name, mobile: u.mobile, email: u.email, language: u.language, role: u.role }; }
function setCookie(req, res, token) { res.cookie('afs_token', token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 30 * 864e5 }); }

r.post('/auth/register', loginLimiter, async (req, res) => {
  const b = req.body || {};
  const m = normMobile(b.mobile);
  if (m.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  if (!b.name || !String(b.name).trim()) return res.status(400).json({ error: 'Full name is required' });
  if (!b.password || String(b.password).length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
  if (!b.consent) return res.status(400).json({ error: 'Please agree to the Terms & Privacy Policy' });
  const ex = await one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [m]);
  if (ex && ex.password_hash) return res.status(400).json({ error: 'This mobile number is already registered. Please login.' });
  if (ex) return res.status(400).json({ error: 'This mobile number already has an account created by our office. Please call 8908090002 to get your password.' });
  const id = await insert('users', { role: 'customer', code: await nextCustomerCode(), name: String(b.name).slice(0, 120), mobile: m, email: b.email || null, password_hash: bcrypt.hashSync(String(b.password), 10), language: ['en', 'hi', 'or'].includes(b.language) ? b.language : 'en' });
  await insert('user_profiles', { user_id: id, city: b.city || null, district: b.district || null, state: b.state || null });
  const user = await one('SELECT * FROM users WHERE id=?', [id]);
  const cv = await one("SELECT svalue FROM settings WHERE skey='consent_version'");
  await insert('consent_records', { user_id: user.id, version: cv ? cv.svalue : 'v1.2', purpose: 'Account creation & processing of service requests', ip: req.ip });
  await update('users', user.id, { last_login_at: new Date() });
  const token = sign(user);
  setCookie(req, res, token);
  res.json({ token, user: userOut(user) });
});

r.post('/auth/login', loginLimiter, async (req, res) => {
  const { mobile, password } = req.body || {};
  const m = normMobile(mobile);
  const u = await one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [m]);
  if (!u) { const h = await roleHint(mobile, ['customer']); if (h) return res.status(400).json({ error: h }); }
  if (u && !u.password_hash) return res.status(400).json({ error: 'Password not set for this number yet. Please call 8908090002 — our office will share your password.' });
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) return res.status(401).json({ error: 'Wrong mobile number or password' });
  if (u.status !== 'active') return res.status(403).json({ error: 'Account disabled — please contact support' });
  await update('users', u.id, { last_login_at: new Date() });
  const token = sign(u);
  setCookie(req, res, token);
  res.json({ token, user: userOut(u) });
});

r.post('/auth/logout', (req, res) => { res.clearCookie('afs_token'); res.json({ ok: true }); });

// ---- staff login (Staff ID / mobile + password) ------------------------------
r.post('/auth/staff/login', loginLimiter, async (req, res) => {
  const { login, password } = req.body || {};
  const l = String(login || '').trim();
  const u = await one("SELECT * FROM users WHERE role IN ('staff','teamlead') AND deleted_at IS NULL AND (code=? OR mobile=? OR email=?)", [l.toUpperCase(), normMobile(l), l.toLowerCase()]);
  if (!u) { const h = await roleHint(l, ['staff', 'teamlead']); if (h) return res.status(400).json({ error: h }); }
  if (!u || !u.password_hash || !bcrypt.compareSync(String(password || ''), u.password_hash)) {
    await insert('audit_logs', { actor: l || 'unknown', action: 'Failed staff login', ip: req.ip });
    return res.status(401).json({ error: 'Wrong Staff ID / mobile or password' });
  }
  if (u.status !== 'active') return res.status(403).json({ error: 'Account disabled — contact admin' });
  await update('users', u.id, { last_login_at: new Date() });
  req.user = u;
  await audit(req, 'Staff login', 'user', u.id);
  res.json({ token: sign(u), user: userOut(u) });
});

// ---- admin / team lead login (mobile or email + password) -------------------
r.post('/auth/admin/login', loginLimiter, async (req, res) => {
  const { login, email, password } = req.body || {};
  const l = String(login || email || '').trim();
  const u = await one("SELECT * FROM users WHERE role IN ('admin','teamlead') AND deleted_at IS NULL AND (mobile=? OR email=?)", [normMobile(l) || '-', l.toLowerCase()]);
  if (!u) { const h = await roleHint(l, ['admin', 'teamlead']); if (h) return res.status(400).json({ error: h }); }
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash || '')) {
    await insert('audit_logs', { actor: l || 'unknown', action: 'Failed admin login', ip: req.ip });
    return res.status(401).json({ error: 'Wrong mobile / email or password' });
  }
  if (u.status !== 'active') return res.status(403).json({ error: 'Account disabled' });
  await update('users', u.id, { last_login_at: new Date() });
  req.user = u; await audit(req, 'Admin login', 'user', u.id);
  res.json({ token: sign(u), user: userOut(u) });
});

// ---- public tracking --------------------------------------------------------
r.get('/track', formLimiter, async (req, res) => {
  const appNo = String(req.query.app_no || '').trim().toUpperCase();
  const m = normMobile(req.query.mobile);
  const a = await one(`SELECT a.id, a.app_no, a.status, a.submitted_at, a.customer_remark, a.pending_docs, s.name_en AS service, u.mobile
    FROM applications a JOIN services s ON s.id=a.service_id JOIN users u ON u.id=a.customer_id WHERE a.app_no=? AND a.deleted_at IS NULL`, [appNo]);
  if (!a || a.mobile !== m) return res.status(404).json({ error: 'No application found for this ID and mobile number' });
  const history = await q('SELECT status, remark, created_at FROM application_status_history WHERE application_id=? ORDER BY id', [a.id]);
  delete a.mobile; delete a.id;
  res.json({ ...a, pending_docs: parseJSON(a.pending_docs, []), history });
});

module.exports = r;
module.exports.localName = localName;
