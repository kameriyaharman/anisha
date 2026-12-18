// One-time data transfer between hostings (Railway -> cPanel).
// Export side: mounted at /_migrate only when MIGRATION_TOKEN (32+ chars) is set.
// Every request must send the same token in the x-migration-token header.
// Remove MIGRATION_TOKEN once the move is done and these routes disappear.
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const { pool } = require('./db');
const storage = require('./storage');

const TOKEN = process.env.MIGRATION_TOKEN || '';
const enabled = () => TOKEN.length >= 32;

function auth(req, res, next) {
  const got = Buffer.from(String(req.get('x-migration-token') || ''));
  const want = Buffer.from(TOKEN);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return res.status(404).end();
  next();
}

// JSON columns stay as text; binary columns travel as base64.
const typeCast = (field, next) => {
  if (field.type === 'JSON') { const b = field.buffer(); return b === null ? null : b.toString('utf8'); } // MySQL 8 sends JSON as binary charset
  if (['BLOB', 'TINY_BLOB', 'MEDIUM_BLOB', 'LONG_BLOB', 'VAR_STRING', 'STRING'].includes(field.type) && field.charset === 63) {
    const b = field.buffer();
    return b === null ? null : { __b64: b.toString('base64') };
  }
  return next();
};

const router = express.Router();
router.use(auth);

router.get('/tables', async (req, res) => {
  const [list] = await pool.query('SHOW FULL TABLES WHERE Table_type = "BASE TABLE"');
  const out = {};
  for (const r of list) {
    const name = Object.values(r)[0];
    const [rows] = await pool.query({ sql: `SELECT * FROM \`${name}\``, typeCast });
    out[name] = rows;
  }
  res.json({ tables: out });
});

router.get('/files', (req, res) => {
  const names = fs.existsSync(storage.DIR) ? fs.readdirSync(storage.DIR).filter((n) => n.endsWith('.bin')) : [];
  res.json({ files: names });
});

router.get('/file/:name', (req, res) => {
  const buf = storage.read(req.params.name);
  if (!buf) return res.status(404).end();
  res.type('application/octet-stream').send(buf);
});

module.exports = { router, enabled };
