const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const rateLimit = require('express-rate-limit');
const { q, one, insert, update } = require('../db');
const { sign, signTemp, verifyTemp } = require('../auth');
const { parseJSON, nextCustomerCode, audit, normMobile, STATUSES } = require('../util');

const r = express.Router();
const otpLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again in a few minutes' } });
const loginLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts, try again later' } });

const OTP_DEV = process.env.OTP_DEV_MODE !== 'false'; // until an SMS gateway is configured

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
r.post('/leads/callback', otpLimiter, async (req, res) => {
  const { name, mobile, service, city } = req.body || {};
  const m = normMobile(mobile);
  if (!name || m.length !== 10) return res.status(400).json({ error: 'Please enter your name and a valid 10-digit mobile number' });
  await insert('callback_leads', { name: String(name).slice(0, 120), mobile: m, service: String(service || '').slice(0, 120), city: String(city || '').slice(0, 80), source: req.body.source || 'website' });
  res.json({ ok: true, message: 'Thank you! Our expert will call you within 30 minutes (Mon–Sat 9:30 AM – 7 PM).' });
});

// ---- customer OTP login / registration --------------------------------------
r.post('/auth/otp/request', otpLimiter, async (req, res) => {
  const m = normMobile(req.body && req.body.mobile);
  if (m.length !== 10) return res.status(400).json({ error: 'Enter a valid 10-digit mobile number' });
  const code = String(crypto.randomInt(1000, 10000));
  await insert('otp_codes', { mobile: m, code_hash: bcrypt.hashSync(code, 8), expires_at: new Date(Date.now() + 5 * 60 * 1000) });
  const existing = await one("SELECT id FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [m]);
  // TODO: send via SMS gateway when SMS keys are configured.
  res.json({ ok: true, registered: !!existing, ...(OTP_DEV ? { dev_otp: code, note: 'Test mode: SMS gateway not connected yet, OTP shown here.' } : {}) });
});

r.post('/auth/otp/verify', otpLimiter, async (req, res) => {
  const b = req.body || {};
  const m = normMobile(b.mobile);
  const row = await one('SELECT * FROM otp_codes WHERE mobile=? AND used=0 AND expires_at > NOW() ORDER BY id DESC LIMIT 1', [m]);
  if (!row) return res.status(400).json({ error: 'OTP expired. Please request a new one.' });
  if (row.attempts >= 5) return res.status(400).json({ error: 'Too many wrong attempts. Request a new OTP.' });
  if (!bcrypt.compareSync(String(b.otp || ''), row.code_hash)) {
    await update('otp_codes', row.id, { attempts: row.attempts + 1 });
    return res.status(400).json({ error: 'Wrong OTP' });
  }
  let user = await one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [m]);
  if (!user) {
    if (!b.name) {
      // OTP correct but new user: keep OTP valid so the registration form can finish.
      return res.json({ needs_registration: true, reg_token: signTemp({ mobile: m }, '15m') });
    }
    if (!b.consent) return res.status(400).json({ error: 'Please agree to the Terms & Privacy Policy' });
    const id = await insert('users', { role: 'customer', code: await nextCustomerCode(), name: String(b.name).slice(0, 120), mobile: m, email: b.email || null, language: ['en', 'hi', 'or'].includes(b.language) ? b.language : 'en' });
    await insert('user_profiles', { user_id: id, city: b.city || null, district: b.district || null, state: b.state || null });
    const cv = await one("SELECT svalue FROM settings WHERE skey='consent_version'");
    await insert('consent_records', { user_id: id, version: cv ? cv.svalue : 'v1.2', purpose: 'Account creation & processing of service requests', ip: req.ip });
    user = await one('SELECT * FROM users WHERE id=?', [id]);
  }
  await update('otp_codes', row.id, { used: 1 });
  await update('users', user.id, { last_login_at: new Date() });
  const token = sign(user);
  res.cookie('afs_token', token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 30 * 864e5 });
  res.json({ token, user: { id: user.id, code: user.code, name: user.name, mobile: user.mobile, email: user.email, language: user.language, role: 'customer' } });
});

// finish registration after OTP verified (used by app/web when needs_registration)
r.post('/auth/register', otpLimiter, async (req, res) => {
  const b = req.body || {};
  let p;
  try { p = verifyTemp(b.reg_token); } catch { return res.status(400).json({ error: 'Session expired, verify OTP again' }); }
  if (!b.name) return res.status(400).json({ error: 'Full name is required' });
  if (!b.consent) return res.status(400).json({ error: 'Please agree to the Terms & Privacy Policy' });
  let user = await one("SELECT * FROM users WHERE mobile=? AND role='customer' AND deleted_at IS NULL", [p.mobile]);
  if (!user) {
    const id = await insert('users', { role: 'customer', code: await nextCustomerCode(), name: String(b.name).slice(0, 120), mobile: p.mobile, email: b.email || null, language: ['en', 'hi', 'or'].includes(b.language) ? b.language : 'en' });
    await insert('user_profiles', { user_id: id, city: b.city || null, district: b.district || null, state: b.state || null });
    const cv = await one("SELECT svalue FROM settings WHERE skey='consent_version'");
    await insert('consent_records', { user_id: id, version: cv ? cv.svalue : 'v1.2', purpose: 'Account creation & processing of service requests', ip: req.ip });
    user = await one('SELECT * FROM users WHERE id=?', [id]);
  }
  const token = sign(user);
  res.cookie('afs_token', token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 30 * 864e5 });
  res.json({ token, user: { id: user.id, code: user.code, name: user.name, mobile: user.mobile, email: user.email, language: user.language, role: 'customer' } });
});

r.post('/auth/logout', (req, res) => { res.clearCookie('afs_token'); res.json({ ok: true }); });

// ---- staff login (ID / mobile + password) ------------------------------------
r.post('/auth/staff/login', loginLimiter, async (req, res) => {
  const { login, password } = req.body || {};
  const l = String(login || '').trim();
  const u = await one("SELECT * FROM users WHERE role IN ('staff','teamlead') AND deleted_at IS NULL AND (code=? OR mobile=? OR email=?)", [l.toUpperCase(), normMobile(l), l.toLowerCase()]);
  if (!u || !u.password_hash || !bcrypt.compareSync(String(password || ''), u.password_hash)) {
    await insert('audit_logs', { actor: l || 'unknown', action: 'Failed staff login', ip: req.ip });
    return res.status(401).json({ error: 'Wrong Staff ID or password' });
  }
  if (u.status !== 'active') return res.status(403).json({ error: 'Account disabled — contact admin' });
  await update('users', u.id, { last_login_at: new Date() });
  req.user = u;
  await audit(req, 'Staff login', 'user', u.id);
  res.json({ token: sign(u), user: { id: u.id, code: u.code, name: u.name, role: u.role, mobile: u.mobile } });
});

// ---- admin login (email + password + mandatory 2FA) --------------------------
r.post('/auth/admin/login', loginLimiter, async (req, res) => {
  const { email, password, code, setup_token } = req.body || {};
  // step 2b: confirm first-time 2FA setup
  if (setup_token) {
    let p; try { p = verifyTemp(setup_token); } catch { return res.status(400).json({ error: 'Setup expired, login again' }); }
    const u = await one('SELECT * FROM users WHERE id=?', [p.uid]);
    if (!authenticator.check(String(code || ''), p.secret)) return res.status(400).json({ error: 'Wrong 6-digit code' });
    await update('users', u.id, { totp_secret: p.secret, totp_enabled: 1, last_login_at: new Date() });
    req.user = u; await audit(req, 'Admin 2FA enabled & login', 'user', u.id);
    return res.json({ token: sign(u), user: { id: u.id, name: u.name, role: u.role, email: u.email } });
  }
  const u = await one("SELECT * FROM users WHERE role IN ('admin','teamlead') AND deleted_at IS NULL AND email=?", [String(email || '').toLowerCase().trim()]);
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash || '')) {
    await insert('audit_logs', { actor: String(email || 'unknown'), action: 'Failed admin login', ip: req.ip });
    return res.status(401).json({ error: 'Wrong email or password' });
  }
  if (!u.totp_enabled) {
    const secret = authenticator.generateSecret();
    const uri = authenticator.keyuri(u.email, 'ANISHA ONE Admin', secret);
    return res.json({ setup_2fa: true, setup_token: signTemp({ uid: u.id, secret }), secret, qr: await QRCode.toDataURL(uri) });
  }
  if (!code) return res.json({ need_code: true });
  if (!authenticator.check(String(code), u.totp_secret)) return res.status(401).json({ error: 'Wrong 2FA code' });
  await update('users', u.id, { last_login_at: new Date() });
  req.user = u; await audit(req, 'Admin login (2FA ✓)', 'user', u.id);
  res.json({ token: sign(u), user: { id: u.id, name: u.name, role: u.role, email: u.email } });
});

// ---- public tracking --------------------------------------------------------
r.get('/track', otpLimiter, async (req, res) => {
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
