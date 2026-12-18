// One-time import on the new hosting: copies every table and every uploaded document
// from the old deployment's /_migrate export.
// Needs SOURCE_URL (e.g. https://anisha-web-production.up.railway.app) and MIGRATION_TOKEN.
// Run with: npm run import-railway
const { migrate } = require('./migrate');
const { pool } = require('./db');
const storage = require('./storage');

const SRC = (process.env.SOURCE_URL || '').replace(/\/+$/, '');
const TOKEN = process.env.MIGRATION_TOKEN || '';

async function get(path, as = 'json') {
  const r = await fetch(SRC + '/_migrate' + path, { headers: { 'x-migration-token': TOKEN } });
  if (!r.ok) throw new Error(`GET ${path} -> HTTP ${r.status}`);
  return as === 'json' ? r.json() : Buffer.from(await r.arrayBuffer());
}

const val = (v) => {
  if (v === null || typeof v !== 'object') return v;
  if (typeof v.__b64 === 'string') return Buffer.from(v.__b64, 'base64');
  return JSON.stringify(v); // JSON columns
};

async function main() {
  if (!SRC || TOKEN.length < 32) throw new Error('Set SOURCE_URL and MIGRATION_TOKEN first');
  console.log('[import] preparing tables…');
  if (require.main === module) await migrate();

  const { tables } = await get('/tables');
  const conn = await pool.getConnection();
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS=0');
    for (const [name, rows] of Object.entries(tables)) {
      const [cols] = await conn.query('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [name]);
      if (!cols.length) { console.log(`[import] skip ${name} (not in schema here)`); continue; }
      const local = new Set(cols.map((c) => c.COLUMN_NAME));
      await conn.query(`DELETE FROM \`${name}\``);
      if (!rows.length) { console.log(`[import] ${name}: 0`); continue; }
      const keys = Object.keys(rows[0]).filter((k) => local.has(k));
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        const sql = `INSERT INTO \`${name}\` (${keys.map((k) => '`' + k + '`').join(',')}) VALUES ${chunk.map(() => '(' + keys.map(() => '?').join(',') + ')').join(',')}`;
        await conn.query(sql, chunk.flatMap((r) => keys.map((k) => val(r[k]))));
      }
      const [[mx]] = await conn.query(`SELECT MAX(id) AS m FROM \`${name}\``).catch(() => [[{ m: null }]]);
      if (mx && mx.m) await conn.query(`ALTER TABLE \`${name}\` AUTO_INCREMENT = ${Number(mx.m) + 1}`);
      console.log(`[import] ${name}: ${rows.length}`);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS=1');
  } finally {
    conn.release();
  }

  const { files } = await get('/files');
  let n = 0;
  for (const f of files) {
    storage.saveAs(f, await get('/file/' + encodeURIComponent(f), 'buffer'));
    n++;
  }
  console.log(`[import] documents copied: ${n}/${files.length}`);
  console.log('[import] done');
}

module.exports = { runImport: main };

if (require.main === module) {
  main().then(() => process.exit(0)).catch((e) => { console.error('[import] failed:', e.message); process.exit(1); });
}
