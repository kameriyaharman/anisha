// Shared loaders used by customer, staff and admin routes.
const { q, one } = require('./db');
const { parseJSON } = require('./util');

const APP_SELECT = `SELECT a.*, s.name_en AS service_name, s.name_hi AS service_name_hi, s.name_or AS service_name_or, s.slug AS service_slug,
  s.documents AS service_documents, c.name_en AS category_name, c.slug AS category_slug,
  cu.name AS customer_name, cu.code AS customer_code, cu.mobile AS customer_mobile, cu.email AS customer_email, cu.language AS customer_language,
  up.district AS customer_district, up.city AS customer_city,
  st.name AS staff_name, st.mobile AS staff_mobile, p.name AS partner_name, l.name AS lender_name, d.code AS dsa_code
  FROM applications a
  JOIN services s ON s.id=a.service_id
  JOIN service_categories c ON c.id=s.category_id
  JOIN users cu ON cu.id=a.customer_id
  LEFT JOIN user_profiles up ON up.user_id=cu.id
  LEFT JOIN users st ON st.id=a.assigned_staff_id
  LEFT JOIN partners p ON p.id=a.partner_id
  LEFT JOIN lenders l ON l.id=a.lender_id
  LEFT JOIN dsa_codes d ON d.id=a.dsa_code_id`;

function shape(a) {
  if (!a) return a;
  return { ...a, form_data: parseJSON(a.form_data, {}), pending_docs: parseJSON(a.pending_docs, []), service_documents: parseJSON(a.service_documents, []) };
}

async function loadApplication(id, { internal = false } = {}) {
  const a = shape(await one(`${APP_SELECT} WHERE a.id=? AND a.deleted_at IS NULL`, [id]));
  if (!a) return null;
  a.documents = await q('SELECT id, doc_type, original_name, mime, size, status, remark, created_at, (stored_name IS NOT NULL) AS has_file FROM documents WHERE application_id=? AND deleted_at IS NULL ORDER BY id', [id]);
  a.history = await q(`SELECT status, remark, ${internal ? 'internal_note,' : ''} actor, created_at FROM application_status_history WHERE application_id=? ORDER BY id`, [id]);
  a.payments = await q('SELECT id, receipt_no, amount, gst, total, paid_amount, mode, status, paid_at, created_at FROM payments WHERE application_id=? ORDER BY id', [id]);
  const fields = await q('SELECT field_key, label FROM service_fields WHERE service_id=? ORDER BY sort', [a.service_id]);
  a.form_labels = Object.fromEntries(fields.map((f) => [f.field_key, f.label]));
  if (!internal) { delete a.internal_note; delete a.dsa_code; }
  return a;
}

module.exports = { APP_SELECT, shape, loadApplication };
