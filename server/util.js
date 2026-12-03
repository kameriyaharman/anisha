const { q, one, insert } = require('./db');

const STATUSES = ['Request Received', 'Under Review', 'Documents Required', 'Partner Assigned', 'Processing', 'Completed', 'Rejected', 'Cancelled'];

function parseJSON(v, fallback) {
  if (v === null || v === undefined || v === '') return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}

async function nextCode(prefix, table, col, pad = 6) {
  const row = await one(`SELECT ${col} AS c FROM ${table} WHERE ${col} LIKE ? ORDER BY id DESC LIMIT 1`, [prefix + '%']);
  let n = 0;
  if (row && row.c) n = parseInt(String(row.c).slice(prefix.length), 10) || 0;
  return prefix + String(n + 1).padStart(pad, '0');
}

const nextAppNo = () => nextCode(`AN1-${new Date().getFullYear()}-`, 'applications', 'app_no');
const nextCustomerCode = () => nextCode('AN1-C-', 'users', 'code');
const nextStaffCode = () => nextCode('STF-', 'users', 'code', 3);
const nextReceiptNo = () => nextCode('RC-', 'payments', 'receipt_no', 4);
const nextInvoiceNo = () => nextCode('INV-', 'invoices', 'invoice_no', 4);
const nextComplaintNo = () => nextCode('CMP-', 'complaints', 'cmp_no', 3);

async function audit(req, action, entity = null, entityId = null) {
  const u = req && req.user;
  try {
    await insert('audit_logs', {
      user_id: u ? u.id : null,
      actor: u ? `${u.name} (${u.role})` : 'System',
      action, entity, entity_id: entityId == null ? null : String(entityId),
      ip: req ? (req.headers['x-forwarded-for'] || req.ip || '').toString().split(',')[0] : null,
    });
  } catch (e) { console.error('audit failed', e.message); }
}

// Notification "send": stored in DB (shown in app/web). SMS / WhatsApp / FCM providers
// are plugged in here once keys are available (SMS_API_KEY, FCM_SERVER_KEY ...).
async function notify(userId, { title, body, type = 'application', channel = 'push', link = null }) {
  if (!userId) return;
  await insert('notifications', { user_id: userId, title, body, type, channel, link, sent_at: new Date(), status: 'sent' });
  if (process.env.SMS_PROVIDER_URL && channel.includes('sms')) {
    // placeholder for SMS gateway integration
  }
}

async function addHistory(applicationId, status, { remark = null, internal = null, user = null, actor = null } = {}) {
  await insert('application_status_history', {
    application_id: applicationId, status, remark, internal_note: internal,
    user_id: user ? user.id : null, actor: actor || (user ? `${user.name}` : 'System'),
  });
}

function money(n) {
  const v = Number(n || 0);
  return '₹' + v.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(v) ? 0 : 2 });
}

function maskMobile(m) {
  if (!m) return '';
  const s = String(m);
  return s.length >= 10 ? s.slice(0, 2) + 'XXX XXXXX' : s;
}

function normMobile(m) {
  const d = String(m || '').replace(/\D/g, '');
  return d.length > 10 ? d.slice(-10) : d;
}

module.exports = { STATUSES, parseJSON, nextAppNo, nextCustomerCode, nextStaffCode, nextReceiptNo, nextInvoiceNo, nextComplaintNo, audit, notify, addHistory, money, maskMobile, normMobile, q };
