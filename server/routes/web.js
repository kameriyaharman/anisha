// Public website (anishafinancial.in) — server-rendered EJS pages.
const express = require('express');
const { q, one } = require('../db');
const { parseJSON } = require('../util');

const r = express.Router();

let cache = { t: 0 };
function clearSiteCache() { cache = { t: 0 }; }
async function site() {
  if (Date.now() - cache.t < 60 * 1000) return cache.data;
  const cats = await q('SELECT * FROM service_categories WHERE active=1 AND show_web=1 ORDER BY sort');
  const svcs = await q('SELECT id, category_id, slug, name_en, tagline, rate_text, amount_text, who_can_apply, fee, fee_mrp, tags, popular, processing_time FROM services WHERE active=1 ORDER BY sort');
  cats.forEach((c) => { c.services = svcs.filter((s) => s.category_id === c.id); });
  const settings = Object.fromEntries((await q('SELECT skey, svalue FROM settings')).map((s) => [s.skey, s.svalue]));
  const content = Object.fromEntries((await q('SELECT ckey, content FROM app_content')).map((c) => [c.ckey, parseJSON(c.content, null)]));
  const count = svcs.length;
  cache = { t: Date.now(), data: { cats, svcs, settings, content, count } };
  return cache.data;
}

const NAV = [
  ['/', 'Home'], ['/loans', 'Loans'], ['/tax-gst', 'Tax & GST'], ['/business', 'Business'], ['/insurance', 'Insurance'],
  ['/accounting', 'Accounting'], ['/property', 'Property'], ['/tools', 'Tools'], ['/about', 'About'], ['/contact', 'Contact'],
];

async function render(res, view, data = {}) {
  const s = await site();
  res.render(view, { site: s, nav: NAV, user: res.req.user && res.req.user.role === 'customer' ? res.req.user : null, path: res.req.path, title: null, ...data });
}

r.get('/', async (req, res) => render(res, 'home'));

r.get('/tax-gst', async (req, res) => {
  const s = await site();
  const cats = s.cats.filter((c) => ['tax', 'gst'].includes(c.slug));
  render(res, 'category', { title: 'Tax & GST Services', cats, crumb: 'Tax & GST', heading: 'Tax & GST Services', sub: 'ITR, PAN, TAN, TDS and every GST service — filed by eligible professionals with due-date reminders.' });
});

r.get('/services', async (req, res) => {
  const s = await site();
  render(res, 'category', { title: 'All Services', cats: s.cats, crumb: 'All services', heading: 'All Services', sub: `${s.count} services under one roof — apply online and track every step.` });
});

r.get('/tools', async (req, res) => render(res, 'tools', { title: 'EMI Calculator & Tools' }));
r.get('/about', async (req, res) => render(res, 'page', { title: 'About us', page: 'about' }));
r.get('/contact', async (req, res) => render(res, 'page', { title: 'Contact us', page: 'contact' }));
r.get('/privacy-policy', async (req, res) => render(res, 'page', { title: 'Privacy policy', page: 'privacy' }));
r.get('/terms', async (req, res) => render(res, 'page', { title: 'Terms of service', page: 'terms' }));
r.get('/faqs', async (req, res) => render(res, 'page', { title: 'FAQs', page: 'faqs' }));
r.get('/documents-required', async (req, res) => {
  const cats = await q('SELECT c.name_en, c.slug, s.name_en AS service, s.slug AS sslug, s.documents FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.active=1 AND c.active=1 ORDER BY c.sort, s.sort');
  render(res, 'page', { title: 'Documents required', page: 'documents', rows: cats.map((x) => ({ ...x, documents: parseJSON(x.documents, []) })) });
});
r.get('/track', async (req, res) => render(res, 'track', { title: 'Track application', appNo: req.query.app_no || '' }));
r.get('/login', async (req, res) => render(res, 'login', { title: req.query.mode === 'reg' ? 'Customer registration' : 'Customer login', next: req.query.next || '/my-account', mode: req.query.mode === 'reg' ? 'reg' : 'login' }));
r.get('/register', (req, res) => res.redirect('/login?mode=reg'));
r.get('/join-our-staff', async (req, res) => render(res, 'join', { title: 'Join Our Staff' }));
r.get('/logout', (req, res) => { res.clearCookie('afs_token'); res.redirect('/'); });
r.get('/my-account', async (req, res) => {
  if (!req.user || req.user.role !== 'customer') return res.redirect('/login?next=/my-account');
  render(res, 'account', { title: 'My account' });
});

r.get('/apply/:slug', async (req, res, next) => {
  const s = await one('SELECT s.*, c.name_en AS category_name, c.slug AS category_slug FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.slug=? AND s.active=1', [req.params.slug]);
  if (!s) return next();
  const fields = await q('SELECT field_key, label, type, options, required, condition_text FROM service_fields WHERE service_id=? ORDER BY sort', [s.id]);
  render(res, 'apply', { title: `Apply — ${s.name_en}`, svc: { ...s, documents: parseJSON(s.documents, []) }, fields: fields.map((f) => ({ ...f, options: parseJSON(f.options, []) })) });
});

// category or service by slug
r.get('/:slug', async (req, res, next) => {
  const s = await site();
  const cat = s.cats.find((c) => c.slug === req.params.slug);
  if (cat) {
    return render(res, 'category', { title: cat.name_en, cats: [cat], crumb: cat.name_en, heading: cat.name_en, sub: cat.description, single: true });
  }
  const svc = await one('SELECT s.*, c.name_en AS category_name, c.slug AS category_slug FROM services s JOIN service_categories c ON c.id=s.category_id WHERE s.slug=? AND s.active=1', [req.params.slug]);
  if (!svc) return next();
  ['documents', 'deliverables', 'faqs', 'process_steps'].forEach((k) => { svc[k] = parseJSON(svc[k], []); });
  const related = s.svcs.filter((x) => x.category_id === svc.category_id && x.id !== svc.id).slice(0, 4);
  render(res, 'service', { title: svc.name_en, svc, related });
});

r.use(async (req, res) => { res.status(404); render(res, 'page', { title: 'Page not found', page: '404' }); });

module.exports = r;
module.exports.clearSiteCache = clearSiteCache;
