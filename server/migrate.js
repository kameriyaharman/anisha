// Creates tables and seeds the catalog + sample data on first run.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool, q, one, insert } = require('./db');
const cat = require('./catalog');

const PERMS = {
  admin: { view_customers: 'all', assign_applications: 'all', update_applications: 'all', verify_documents: 'all', payments: 'all', commission: 'all', export_data: 'all', settings: 'all' },
  teamlead: { view_customers: 'all', assign_applications: 'all', update_applications: 'all', verify_documents: 'all', payments: 'view' },
  staff: { view_customers: 'assigned', update_applications: 'assigned', verify_documents: 'all' },
  customer: { view_customers: 'own', payments: 'own' },
};

async function runSchema() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const stmts = sql.split(/;\s*\n/).map((s) => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean);
  for (const s of stmts) await pool.query(s);
}

const daysAgo = (d, h = 11, m = 0) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, m, 0, 0); return t; };
const daysAhead = (d) => { const t = new Date(); t.setDate(t.getDate() + d); return t.toISOString().slice(0, 10); };

async function insertService(cid, catSlug, s, sort) {
  const sid = await insert('services', {
    category_id: cid, slug: s.slug, name_en: s.name_en, name_hi: s.name_hi, name_or: s.name_or,
    tagline: s.tagline || null,
    about: s.about || `Get expert help with ${s.name_en} — we tell you exactly what is needed, prepare and file it, and keep you updated until completion.`,
    eligibility: s.eligibility || null, rate_text: s.rate_text || null, amount_text: s.amount_text || null, who_can_apply: s.who_can_apply || null,
    fee: s.fee, fee_mrp: s.fee_mrp, gst_pct: 18, govt_fee_text: s.govt_fee_text || null,
    processing_time: s.processing_time || (catSlug === 'loans' ? 'Lender-dependent' : catSlug === 'insurance' ? 'Same day quote' : '3–7 working days'),
    documents: s.documents || cat.docSets[catSlug] || [], deliverables: s.deliverables || null, faqs: s.faqs || null, process_steps: s.process_steps || null,
    compliance_note: cat.compliance[catSlug] || null, tags: s.tags || null, popular: s.popular || 0, sort,
  });
  let fsort = 0;
  for (const f of s.fields || cat.fieldSets[catSlug] || []) {
    await insert('service_fields', { service_id: sid, field_key: f.field_key, label: f.label, type: f.type, options: f.options || null, required: f.required || 0, condition_text: f.condition_text || null, sort: ++fsort });
  }
  return sid;
}

// Adds services that were added to catalog.js after the first seed (existing ones are never touched).
async function addNewCatalogServices() {
  for (const c of cat.categories) {
    const cr = await one('SELECT id FROM service_categories WHERE slug=?', [c.slug]);
    if (!cr) continue;
    const list = cat.services[c.slug] || [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (await one('SELECT id FROM services WHERE slug=?', [s.slug])) continue;
      // place it right after the catalog item before it
      let sort = 1;
      if (i > 0) { const prev = await one('SELECT sort FROM services WHERE slug=?', [list[i - 1].slug]); if (prev) sort = prev.sort + 1; }
      await q('UPDATE services SET sort=sort+1 WHERE category_id=? AND sort>=?', [cr.id, sort]);
      await insertService(cr.id, c.slug, s, sort);
      console.log(`[migrate] added new service ${s.slug}`);
    }
  }
}

async function seed() {
  const has = await one('SELECT COUNT(*) AS n FROM roles');
  if (has.n > 0) return false;
  console.log('[seed] seeding catalog and sample data…');

  // roles & permissions
  for (const [name, label] of [['admin', 'Admin'], ['teamlead', 'Team lead'], ['staff', 'Staff'], ['customer', 'Customer']]) {
    const rid = await insert('roles', { name, label });
    for (const [k, scope] of Object.entries(PERMS[name])) await insert('permissions', { role_id: rid, perm_key: k, scope });
  }

  // categories / services / fields
  let csort = 0;
  const serviceIds = {};
  for (const c of cat.categories) {
    const cid = await insert('service_categories', { ...c, sort: ++csort, show_app: ['banking', 'accounting'].includes(c.slug) ? 0 : 1 });
    let ssort = 0;
    for (const s of cat.services[c.slug] || []) {
      serviceIds[s.slug] = await insertService(cid, c.slug, s, ++ssort);
    }
  }

  for (const [tkey, en, hi, od] of cat.translations) await insert('translations', { tkey, en, hi, od });

  // users
  const adminPass = process.env.ADMIN_PASSWORD || crypto.randomBytes(6).toString('base64url');
  const staffPass = process.env.STAFF_DEMO_PASSWORD || crypto.randomBytes(6).toString('base64url');
  const adminId = await insert('users', { role: 'admin', code: 'ADM-001', name: 'Admin', email: (process.env.ADMIN_EMAIL || 'admin@anishaone.in'), mobile: '8908090002', password_hash: bcrypt.hashSync(adminPass, 10) });
  if (!process.env.ADMIN_PASSWORD) console.log(`[seed] ADMIN login: ${process.env.ADMIN_EMAIL || 'admin@anishaone.in'} / ${adminPass}`);
  if (!process.env.STAFF_DEMO_PASSWORD) console.log(`[seed] STAFF demo password: ${staffPass}`);

  const staff = {};
  const staffDefs = [
    ['STF-009', 'Kavita', '9876500009', 'staff', 'Tax/GST', 'ITR, GST, Biz reg'],
    ['STF-011', 'Meena', '9876500011', 'staff', 'Insurance', 'Insurance'],
    ['STF-014', 'Ravi', '9876500014', 'staff', 'Loans', 'Loans'],
    ['STF-016', 'Arjun', '9876500016', 'staff', 'Property', 'Property, Docs'],
    ['STF-020', 'Manager', '9876500020', 'teamlead', 'All', 'All'],
  ];
  for (const [code, name, mobile, role, dept, svc] of staffDefs) {
    const id = await insert('users', { role, code, name, mobile, email: `${name.toLowerCase()}@anishaone.in`, password_hash: bcrypt.hashSync(staffPass, 10) });
    await insert('staff_profiles', { user_id: id, department: dept, services_handled: svc, designation: role === 'teamlead' ? 'Team lead' : 'Executive' });
    staff[name] = id;
  }

  const cust = {};
  const custDefs = [
    ['AN1-C-001820', 'Kiran M.', '9988776655', 'en', 'Bhubaneswar', 'Khordha', 200],
    ['AN1-C-001836', 'ସୁଭାଷ ପଣ୍ଡା', '9658123456', 'or', 'Puri', 'Puri', 30],
    ['AN1-C-001840', 'सुनीता देवी', '9776512345', 'hi', 'Cuttack', 'Cuttack', 25],
    ['AN1-C-001842', 'Suresh Kumar', '9861012345', 'en', 'Bhubaneswar', 'Khordha', 600],
    ['AN1-C-001843', 'Priya D.', '9437012345', 'en', 'Bhubaneswar', 'Khordha', 60],
    ['AN1-C-001844', 'Rao Traders', '9338012345', 'en', 'Cuttack', 'Cuttack', 90],
    ['AN1-C-001845', 'Meera S.', '9040012345', 'en', 'Bhubaneswar', 'Khordha', 40],
    ['AN1-C-001846', 'Arun T.', '9124012345', 'en', 'Puri', 'Puri', 120],
    ['AN1-C-001847', 'Lakshmi Textiles', '9178012345', 'en', 'Berhampur', 'Ganjam', 150],
  ];
  for (const [code, name, mobile, language, city, district, ago] of custDefs) {
    const id = await insert('users', { role: 'customer', code, name, mobile, language, created_at: daysAgo(ago) });
    await insert('user_profiles', { user_id: id, city, district, state: 'Odisha' });
    await insert('consent_records', { user_id: id, version: 'v1.2', purpose: 'Account creation, processing applications, sharing with partners on consent' });
    cust[name] = id;
  }

  // partners / lenders / dsa
  const P = {};
  for (const [name, type, services, registration] of [
    ['Lender A', 'Bank', 'Loans', 'DSA agreement'], ['NBFC B', 'NBFC', 'PL, BL', 'DSA agreement'], ['Lender C', 'Bank', 'MSME', 'DSA agreement'],
    ['Insurer X', 'Insurer', 'Health, Motor', 'POSP / corporate agent'], ['Insurer Y', 'Insurer', 'Motor', 'POSP / corporate agent'],
    ['CA firm', 'Tax professional', 'ITR, GST', 'ICAI no.'], ['Advocate', 'Legal', 'Documentation', 'Bar Council no.'], ['MF distributor', 'AMFI ARN', 'Investments', 'ARN-XXXXX'],
  ]) P[name] = await insert('partners', { name, type, services, registration });
  const L = {};
  L['Lender A'] = await insert('lenders', { partner_id: P['Lender A'], name: 'Lender A', type: 'Bank', products: 'HL, LAP, PL', eligibility_rules: 'Min income ₹25k' });
  L['NBFC B'] = await insert('lenders', { partner_id: P['NBFC B'], name: 'NBFC B', type: 'NBFC', products: 'PL, BL', eligibility_rules: 'CIBIL 700+' });
  L['Lender C'] = await insert('lenders', { partner_id: P['Lender C'], name: 'Lender C', type: 'Bank', products: 'MSME', eligibility_rules: 'Udyam + 2 yr vintage' });
  const D = {};
  D['Lender A'] = await insert('dsa_codes', { lender_id: L['Lender A'], code: 'DSA-LA-0042', products: 'HL, LAP, PL' });
  D['NBFC B'] = await insert('dsa_codes', { lender_id: L['NBFC B'], code: 'DSA-NB-1180', products: 'PL, BL' });
  D['Lender C'] = await insert('dsa_codes', { lender_id: L['Lender C'], code: 'DSA-LC-0307', products: 'MSME' });

  // applications
  const year = new Date().getFullYear();
  const apps = [
    [201, 'Suresh Kumar', 'itr-filing', 'Completed', 'Kavita', 'CA firm', 140, {}, null],
    [377, 'Kiran M.', 'personal-loan', 'Completed', 'Ravi', 'NBFC B', 30, { loan_amount: 400000 }, 400000],
    [390, 'Arun T.', 'two-wheeler-insurance', 'Completed', 'Meena', 'Insurer Y', 21, { vehicle_no: 'OD-02-AB-1234' }, null],
    [420, 'Meera S.', 'health-insurance', 'Processing', 'Meena', 'Insurer X', 13, {}, null],
    [431, 'Suresh Kumar', 'gst-registration', 'Documents Required', 'Kavita', 'CA firm', 12, { business_name: 'Suresh General Store', constitution: 'Proprietorship' }, null],
    [440, 'Rao Traders', 'msme-loan', 'Processing', 'Ravi', 'Lender C', 10, { loan_amount: 1500000 }, 1500000],
    [451, 'Priya D.', 'home-loan', 'Partner Assigned', 'Ravi', 'Lender A', 9, { loan_amount: 2500000, monthly_income: 85000 }, 2500000],
    [466, 'Kiran M.', 'business-loan', 'Documents Required', 'Ravi', 'NBFC B', 7, { loan_amount: 800000 }, 800000],
    [475, 'सुनीता देवी', 'udyam-registration', 'Under Review', 'Kavita', null, 3, {}, null],
    [478, 'ସୁଭାଷ ପଣ୍ଡା', 'rent-agreement', 'Under Review', 'Arjun', 'Advocate', 2, {}, null],
    [482, 'Suresh Kumar', 'personal-loan', 'Request Received', null, null, 0, { employment_type: 'Salaried', monthly_income: 45000, loan_amount: 300000, existing_emi: 0, pin: '751001' }, 300000],
    [483, 'Lakshmi Textiles', 'gst-return-filing', 'Request Received', null, null, 0, { business_name: 'Lakshmi Textiles' }, null],
  ];
  const svcRows = await q('SELECT id, slug, fee FROM services');
  const svcBy = Object.fromEntries(svcRows.map((r) => [r.slug, r]));
  const appIds = {};
  for (const [n, cname, slug, status, sname, pname, ago, form, amount] of apps) {
    const app_no = `AN1-${year}-${String(n).padStart(6, '0')}`;
    const lenderName = pname && L[pname] ? pname : null;
    const id = await insert('applications', {
      app_no, customer_id: cust[cname], service_id: svcBy[slug].id, form_data: form, status,
      assigned_staff_id: sname ? staff[sname] : null, partner_id: pname ? P[pname] : null,
      lender_id: lenderName ? L[lenderName] : null, dsa_code_id: lenderName ? D[lenderName] : null,
      amount, fee: svcBy[slug].fee, source: n % 2 ? 'app' : 'web', submitted_at: daysAgo(ago, 14, 10), created_at: daysAgo(ago, 14, 10),
      customer_remark: status === 'Documents Required' ? 'Please upload clear copies of pending documents.' : null,
      pending_docs: n === 431 ? ['Rent agreement of shop', 'Electricity bill (business address)'] : n === 466 ? ['Bank statement (6 months)', 'GST returns'] : null,
      completed_at: status === 'Completed' ? daysAgo(ago - 3) : null,
    });
    appIds[n] = id;
    const flow = ['Request Received', 'Under Review', 'Documents Required', 'Partner Assigned', 'Processing', 'Completed'];
    const upto = flow.indexOf(status);
    await insert('application_status_history', { application_id: id, status: 'Request Received', remark: `Submitted by customer (${n % 2 ? 'app' : 'web'})`, actor: 'Customer', created_at: daysAgo(ago, 14, 10) });
    for (let i = 1; i <= upto; i++) {
      await insert('application_status_history', { application_id: id, status: flow[i], remark: null, actor: sname || 'Admin', user_id: sname ? staff[sname] : adminId, created_at: daysAgo(Math.max(ago - i, 0), 12 + i) });
    }
    if (sname) await insert('application_assignments', { application_id: id, staff_id: staff[sname], assigned_by: adminId, created_at: daysAgo(ago, 15) });
  }

  // documents (metadata only for demo — no files)
  const demoDocs = [[482, 'PAN card', 'pan.jpg', 'Verified'], [482, 'Address proof', 'aadhaar_front.pdf', 'Uploaded'], [482, 'Income proof', 'salary_slips.pdf', 'Uploaded'], [482, 'Bank statement (6 months)', 'bank_stmt.pdf', 'Uploaded'],
    [466, 'PAN card', 'pan.jpg', 'Verified'], [466, 'ITR 2 years', 'itr.pdf', 'Verified'], [466, 'Bank statement (6 months)', 'bank_stmt.pdf', 'Rejected'], [390, 'Policy', 'policy.pdf', 'Final']];
  for (const [n, doc_type, original_name, status] of demoDocs) {
    const a = await one('SELECT customer_id FROM applications WHERE id=?', [appIds[n]]);
    await insert('documents', { application_id: appIds[n], customer_id: a.customer_id, doc_type, original_name, stored_name: null, mime: original_name.endsWith('pdf') ? 'application/pdf' : 'image/jpeg', size: 0, status, remark: status === 'Rejected' ? 'unclear' : null });
  }

  // payments / invoices / commissions
  await insert('payments', { receipt_no: 'RC-0832', application_id: appIds[377], customer_id: cust['Kiran M.'], amount: 1000, gst: 180, total: 1180, paid_amount: 0, mode: null, status: 'Unpaid' });
  await insert('payments', { receipt_no: 'RC-0838', application_id: appIds[440], customer_id: cust['Rao Traders'], amount: 15000, gst: 2700, total: 17700, paid_amount: 8850, mode: 'Bank', status: 'Part paid', paid_at: daysAgo(5) });
  const p1 = await insert('payments', { receipt_no: 'RC-0841', application_id: appIds[431], customer_id: cust['Suresh Kumar'], amount: 1499, gst: 269.82, total: 1768.82, paid_amount: 1768.82, mode: 'UPI', status: 'Paid', paid_at: daysAgo(11) });
  await insert('invoices', { invoice_no: 'INV-0841', payment_id: p1, application_id: appIds[431], customer_id: cust['Suresh Kumar'], items: [{ name: 'GST Registration — service fee', amount: 1499 }, { name: 'GST @18%', amount: 269.82 }], total: 1768.82 });
  await insert('commissions', { application_id: appIds[451], partner_id: P['Lender A'], base_amount: 2500000, commission: 11250, status: 'Receivable' });
  await insert('commissions', { application_id: appIds[390], partner_id: P['Insurer Y'], base_amount: 2840, commission: 426, status: 'Received', received_on: daysAgo(10) });
  await insert('commissions', { application_id: appIds[377], partner_id: P['NBFC B'], base_amount: 400000, commission: 6000, status: 'Received', received_on: daysAgo(20) });

  // trackers
  await insert('insurance_policies', { customer_id: cust['Arun T.'], application_id: appIds[390], policy_type: 'Two-wheeler', insurer: 'Insurer Y', policy_no: 'TW-77314821', premium: 2840, expiry_date: daysAhead(11), renewal_status: 'Reminder sent' });
  await insert('insurance_policies', { customer_id: cust['Meera S.'], policy_type: 'Health', insurer: 'Insurer X', policy_no: 'HL-55021190', premium: 18500, expiry_date: daysAhead(67), renewal_status: 'Scheduled' });
  await insert('insurance_policies', { customer_id: cust['Rao Traders'], policy_type: 'Commercial vehicle', insurer: 'Insurer Z', policy_no: 'CV-90227731', premium: 32400, expiry_date: daysAhead(27), renewal_status: 'Due' });
  await insert('insurance_policies', { customer_id: cust['Suresh Kumar'], policy_type: 'Health', insurer: 'Insurer X', policy_no: 'HL-55029911', premium: 12400, expiry_date: daysAhead(42), renewal_status: 'Scheduled' });
  await insert('tax_filings', { customer_id: cust['Suresh Kumar'], application_id: appIds[201], return_type: 'ITR-1', period: 'AY 2026-27', status: 'Filed', ack_no: 'XXXX1234' });
  await insert('tax_filings', { customer_id: cust['Suresh Kumar'], return_type: 'GSTR-3B', period: 'Nov', due_date: daysAhead(17), status: 'Due' });
  await insert('tax_filings', { customer_id: cust['Rao Traders'], return_type: 'GSTR-3B', period: 'Nov', due_date: daysAhead(17), status: 'Due' });
  await insert('tax_filings', { customer_id: cust['Lakshmi Textiles'], return_type: 'GSTR-1', period: 'Nov', status: 'Filed', ack_no: 'AA21112600091' });
  await insert('tax_filings', { customer_id: cust['Kiran M.'], return_type: 'ITR-3', period: 'AY 2026-27', status: 'Docs pending' });
  await insert('property_listings', { code: 'P-104', title: 'Plot 1,200 sq ft', type: 'Plot', location: 'Patia, Bhubaneswar', area_text: '1,200 sq ft', leads: 6, owner_name: 'Owner (on file)' });
  await insert('property_listings', { code: 'P-098', title: '2BHK house', type: 'House', location: 'Cuttack', area_text: '1,050 sq ft', leads: 3 });
  await insert('property_listings', { code: 'P-091', title: 'Commercial shop', type: 'Commercial', location: 'Puri', area_text: '400 sq ft', leads: 2 });
  await insert('appointments', { customer_id: cust['Rao Traders'], customer_name: 'Rao Traders', type: 'MSME consultancy', scheduled_at: daysAgo(-1, 11), status: 'Confirmed' });
  await insert('appointments', { customer_id: cust['Priya D.'], customer_name: 'Priya D.', type: 'Site visit P-104', scheduled_at: daysAgo(-1, 15), staff_id: staff.Arjun, status: 'Confirmed' });
  await insert('appointments', { customer_id: cust['Kiran M.'], customer_name: 'Kiran M.', type: 'Loan consultancy', scheduled_at: daysAgo(-2, 12), staff_id: staff.Ravi, status: 'Requested' });

  // complaints / notifications / followups / content
  await insert('complaints', { cmp_no: 'CMP-028', customer_id: cust['Meera S.'], application_id: appIds[420], issue: 'Policy copy delay', details: 'Policy copy not received', assigned_to: staff.Meena, status: 'Resolved', resolution: 'Policy copy shared' });
  await insert('complaints', { cmp_no: 'CMP-031', customer_id: cust['Suresh Kumar'], application_id: appIds[431], issue: 'Upload failing', details: 'Document upload failing from phone', status: 'Open' });
  for (const [t, b, type] of [['Application update', `AN1-${year}-000482 moved to Request Received`, 'application'], ['Document reminder', '2 documents pending for GST Reg.', 'document'], ['Insurance renewal', 'Health policy renews soon', 'insurance'], ['GSTR-3B due 20 Dec', 'Send sales & purchase bills', 'due_date'], ['ITR due-date reminder', 'AY 2027-28 starts 1 Apr', 'due_date'], ['Announcement', 'New: FSSAI registration in app', 'announcement']]) {
    await insert('notifications', { user_id: cust['Suresh Kumar'], title: t, body: b, type, channel: 'push', sent_at: new Date() });
  }
  await insert('followups', { staff_id: staff.Ravi, customer_id: cust['Suresh Kumar'], application_id: appIds[482], note: 'PL — call after review', kind: 'call', due_at: daysAgo(0, 10, 30) });
  await insert('followups', { staff_id: staff.Ravi, customer_id: cust['Kiran M.'], application_id: appIds[466], note: 'Collect bank statement', kind: 'document', due_at: daysAgo(0, 12) });
  await insert('followups', { staff_id: staff.Ravi, customer_id: cust['Priya D.'], application_id: appIds[451], note: 'Lender update', kind: 'lender', due_at: daysAgo(0, 16) });
  await insert('followups', { staff_id: staff.Ravi, customer_id: cust['Rao Traders'], application_id: appIds[440], note: 'MSME — site visit', kind: 'visit', due_at: daysAgo(-1, 11) });
  await insert('callback_leads', { name: 'Rahul Sharma', mobile: '9812345678', service: 'Home Loan', city: 'Bhubaneswar', status: 'New' });

  await insert('app_content', { ckey: 'onboarding', title: 'Onboarding slides (3)', screen: 'Welcome', content: [
    { title: 'Loans & Finance', body: 'Personal, business, home and vehicle loans from 30+ partner banks & NBFCs.' },
    { title: 'Insurance, Taxation & Business Services', body: 'Motor, health & life insurance, ITR, GST and business registration — apply from your phone.' },
    { title: 'Property, Documents & Consultancy', body: 'Property help, agreements, document verification and expert consultation.' }] });
  await insert('app_content', { ckey: 'offer_banner', title: 'Special offer banner', screen: 'Home', content: { label: 'SPECIAL OFFER', text: 'ITR filing for salaried — book now', service: 'itr-filing' } });
  await insert('app_content', { ckey: 'faqs', title: 'FAQs', screen: 'Support', content: [
    { q: 'What documents are needed for ITR filing?', a: 'PAN, Aadhaar, Form 16 (salaried), bank interest certificate and investment proofs. We share an exact checklist after you apply.' },
    { q: 'How long does GST registration take?', a: 'Usually 3–7 working days after documents are complete.' },
    { q: 'Do you charge any fee for loan assistance?', a: 'Loan assistance is free for most products. Any service fee is shown before you pay. Loan approval and rate are decided by the lender.' },
    { q: 'Can I upload documents from my phone?', a: 'Yes — a clear photo from your phone is enough. You can upload on the website or in the ANISHA ONE app.' },
    { q: 'How will I know the status of my application?', a: 'Track live on the website, in the app, and get updates on WhatsApp / SMS at every step.' },
    { q: 'Do you help with low CIBIL score?', a: 'Yes. Get a free CIBIL check and an improvement plan before you apply, to avoid rejections.' },
    { q: 'Is my data safe?', a: 'Documents are stored privately and only your assigned staff can view them. Every access is logged.' },
    { q: 'Can I change my language?', a: 'Yes — Profile → Language. Hindi, English and Odia are available.' }] });
  await insert('app_content', { ckey: 'terms', title: 'Terms & Privacy (v1.2)', screen: 'Registration', content: { version: 'v1.2', text: 'By creating an account you agree that Anisha Financial Services may process your details to provide the services you request and share them with authorized partners only with your consent.' } });
  await insert('app_content', { ckey: 'testimonials', title: 'Testimonials', screen: 'Website home', content: [
    { text: 'Got my GST registration in 2 days and they file my returns every month on time.', by: 'Suresh K., Kirana store · GST' },
    { text: 'Home loan sanctioned from the best bank offer. Very transparent, no hidden charges.', by: 'Priya M., Teacher · Home Loan' },
    { text: 'ITR, project report and Udyam — all done by one team. Saves me a lot of time.', by: 'Arun T., Manufacturer · Tax & Business' }] });

  for (const [k, v] of Object.entries({ session_expiry_min: '15', rate_limiting: 'ON', encryption: 'ON', contacts_access: 'Enforced (no access)', consent_version: 'v1.2', office_address: 'Office address (to add)', phone: '8908090002', whatsapp: '918908090002', email: 'info.anishafinancial@gmail.com', last_backup: '' })) {
    await insert('settings', { skey: k, svalue: v });
  }
  await insert('audit_logs', { user_id: null, actor: 'System', action: 'Database initialised with seed data' });
  console.log('[seed] done');
  return true;
}

async function migrate() {
  await runSchema();
  await seed();
  await addNewCatalogServices();
  await q("DELETE FROM settings WHERE skey IN ('otp_login','admin_2fa')");
  await q("UPDATE settings SET svalue='info.anishafinancial@gmail.com' WHERE skey='email' AND svalue='servicesanishafinancial@gmail.com'");
  // Testing helper: TEST_PASSWORD_ALL=<pw> sets every user's password once (re-applies only if the value changes).
  const tp = process.env.TEST_PASSWORD_ALL;
  if (tp) {
    const done = await one("SELECT svalue FROM settings WHERE skey='test_pw_applied'");
    const tag = require('crypto').createHash('sha256').update(tp + '|' + (process.env.TEST_PASSWORD_VERSION || '')).digest('hex').slice(0, 16);
    if (!done || done.svalue !== tag) {
      await q('UPDATE users SET password_hash=? WHERE deleted_at IS NULL', [bcrypt.hashSync(tp, 10)]);
      await q("INSERT INTO settings (skey, svalue) VALUES ('test_pw_applied', ?) ON DUPLICATE KEY UPDATE svalue=VALUES(svalue)", [tag]);
      console.log('[migrate] test password applied to all users');
    }
    // log a quick check of the demo logins so problems show up in the deploy logs
    const recent = await q("SELECT actor, action, created_at FROM audit_logs WHERE action LIKE '%password%' OR action LIKE 'Failed%' ORDER BY id DESC LIMIT 15");
    recent.forEach((r) => console.log(`[login-check] audit: ${r.created_at} | ${r.actor} | ${r.action}`));
    const users = await q("SELECT id, role, code, name, mobile, email, status, password_hash FROM users WHERE deleted_at IS NULL ORDER BY FIELD(role,'admin','teamlead','staff','customer'), id LIMIT 40");
    users.forEach((u) => console.log(`[login-check] ${u.role} ${u.code || ''} ${u.mobile || ''} ${u.email || ''} status=${u.status} pw1234=${u.password_hash ? bcrypt.compareSync(tp, u.password_hash) : 'NO-PASSWORD'}`));
  }
}

module.exports = { migrate };

if (require.main === module) {
  migrate().then(() => { console.log('migrate ok'); process.exit(0); }).catch((e) => { console.error(e); process.exit(1); });
}
