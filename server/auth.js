const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { one } = require('./db');

const SECRET = process.env.JWT_SECRET || (() => {
  const s = crypto.randomBytes(32).toString('hex');
  console.warn('[auth] JWT_SECRET not set — using a random secret (sessions reset on restart)');
  return s;
})();

let sessionMinutes = 15;
function setSessionMinutes(m) { sessionMinutes = Math.max(5, Number(m) || 15); }

function ttlFor(role) {
  return role === 'customer' ? '30d' : `${sessionMinutes}m`;
}

function sign(user, extra = {}) {
  return jwt.sign({ id: user.id, role: user.role, ...extra }, SECRET, { expiresIn: ttlFor(user.role) });
}

function signTemp(payload, ttl = '10m') { return jwt.sign({ ...payload, tmp: true }, SECRET, { expiresIn: ttl }); }
function verifyTemp(token) { const p = jwt.verify(token, SECRET); if (!p.tmp) throw new Error('bad token'); return p; }

function readToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7);
  if (req.cookies) return req.cookies.afs_token || null;
  return null;
}

// Loads req.user if a valid token is present. Staff/admin sessions slide: every
// authenticated request returns a fresh token in the X-Refresh-Token header.
async function loadUser(req, res, next) {
  const token = readToken(req);
  if (!token) return next();
  try {
    const p = jwt.verify(token, SECRET);
    if (p.tmp) return next();
    const u = await one('SELECT id, role, code, name, mobile, email, language, status FROM users WHERE id=? AND deleted_at IS NULL', [p.id]);
    if (u && u.status === 'active') {
      req.user = u;
      if (u.role !== 'customer') res.setHeader('X-Refresh-Token', sign(u));
    }
  } catch (e) { /* expired / invalid */ }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Please login again' });
    if (roles.length && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Not allowed' });
    next();
  };
}

module.exports = { sign, signTemp, verifyTemp, loadUser, requireRole, setSessionMinutes, readToken };
