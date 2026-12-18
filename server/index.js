const path = require('path');
const fs = require('fs');
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { migrate } = require('./migrate');
const { one } = require('./db');
const { loadUser, setSessionMinutes } = require('./auth');

const app = express();
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", 'blob:'],
      objectSrc: ["'self'", 'blob:'],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// CORS for the mobile app (token auth, no cookies)
app.use('/api', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'X-Refresh-Token');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use('/api', rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));
app.use(loadUser);

app.get('/healthz', async (req, res) => {
  try { await one('SELECT 1 AS ok'); res.json({ ok: true }); } catch (e) { res.status(500).json({ ok: false }); }
});

const wrap = (router) => {
  // make async handler errors reach the error middleware
  router.stack.forEach((layer) => {
    if (layer.route) layer.route.stack.forEach((s) => {
      const fn = s.handle;
      if (fn.length <= 3) s.handle = (req, res, next) => { try { const p = fn(req, res, next); if (p && p.catch) p.catch(next); } catch (e) { next(e); } };
    });
  });
  return router;
};

// one-time hosting transfer (only active while MIGRATION_TOKEN is set)
const transfer = require('./transfer');
if (transfer.enabled()) app.use('/_migrate', wrap(transfer.router));

app.use('/api', wrap(require('./routes/public')));
app.use('/api/me', wrap(require('./routes/customer')));
app.use('/api/staff', wrap(require('./routes/staff')));
app.use('/api/admin', wrap(require('./routes/admin')));
app.use('/api/documents', wrap(require('./routes/documents')));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// static assets
app.use('/static', express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
app.use('/admin', express.static(path.join(__dirname, '..', 'admin'), { index: 'index.html' }));
const appBuild = path.join(__dirname, '..', 'mobile', 'dist');
if (fs.existsSync(appBuild)) {
  app.use('/app', express.static(appBuild));
  app.get('/app/*', (req, res) => res.sendFile(path.join(appBuild, 'index.html')));
}

// website
app.use(wrap(require('./routes/web')));

app.use((err, req, res, next) => {
  console.error(err);
  const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File too large (max 10 MB)' : err.message && err.message.startsWith('Only JPG') ? err.message : 'Something went wrong';
  if (req.path.startsWith('/api')) return res.status(err.status || 400).json({ error: msg });
  res.status(500).send(msg);
});

const PORT = process.env.PORT || 3000;
(async () => {
  for (let i = 1; i <= 10; i++) {
    try { await migrate(); break; } catch (e) {
      console.error(`[db] migrate attempt ${i} failed: ${e.message}`);
      if (i === 10) process.exit(1);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  // one-time copy from the old hosting: runs once when SOURCE_URL + MIGRATION_TOKEN are set
  if (process.env.SOURCE_URL && process.env.MIGRATION_TOKEN) {
    const marker = path.join(require('./storage').DIR, '..', '.imported');
    if (!fs.existsSync(marker)) {
      try {
        await require('./import-from-railway').runImport();
        fs.writeFileSync(marker, new Date().toISOString());
      } catch (e) { console.error('[import] failed:', e.message); }
    }
  }
  const s = await one("SELECT svalue FROM settings WHERE skey='session_expiry_min'");
  if (s) setSessionMinutes(s.svalue);
  app.listen(PORT, () => {
    console.log(`ANISHA ONE running on :${PORT}`);
    if (process.env.TEST_PASSWORD_ALL) setTimeout(() => selfTestLogins(PORT, process.env.TEST_PASSWORD_ALL), 1500);
  });
})();

// Testing helper: logs in through the real HTTP API with each demo account and logs the result.
async function selfTestLogins(port, pw) {
  const post = async (path, body) => {
    try { const r = await fetch(`http://127.0.0.1:${port}/api${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); return `${r.status}${j.error ? ' ' + j.error : ''}`; } catch (e) { return 'ERR ' + e.message; }
  };
  const checks = [
    ['admin (mobile)', '/auth/admin/login', { login: '8908090002', password: pw }],
    ['admin (email)', '/auth/admin/login', { login: 'admin@anishaone.in', password: pw }],
    ['teamlead /admin', '/auth/admin/login', { login: '9876500020', password: pw }],
    ['staff STF-014', '/auth/staff/login', { login: 'STF-014', password: pw }],
    ['staff mobile', '/auth/staff/login', { login: '9876500009', password: pw }],
    ['customer', '/auth/login', { mobile: '9861012345', password: pw }],
  ];
  for (const [name, path, body] of checks) console.log(`[login-selftest] ${name}: ${await post(path, body)}`);
}
