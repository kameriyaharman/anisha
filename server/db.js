const mysql = require('mysql2/promise');

function config() {
  const url = process.env.DATABASE_URL || process.env.MYSQL_URL;
  const base = { waitForConnections: true, connectionLimit: 10, dateStrings: true, charset: 'utf8mb4', timezone: '+05:30', supportBigNumbers: true, decimalNumbers: true };
  if (url) return { uri: url, ...base };
  return {
    host: process.env.DB_HOST || process.env.MYSQLHOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || 'anisha',
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || 'anisha',
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || 'anisha',
    ...base,
  };
}

const pool = mysql.createPool(config());

async function q(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}
async function one(sql, params = []) {
  const rows = await q(sql, params);
  return rows[0] || null;
}
async function insert(table, data) {
  const keys = Object.keys(data);
  const vals = keys.map((k) => (data[k] !== null && typeof data[k] === 'object' && !(data[k] instanceof Date) ? JSON.stringify(data[k]) : data[k]));
  const [res] = await pool.query(`INSERT INTO \`${table}\` (${keys.map((k) => '`' + k + '`').join(',')}) VALUES (${keys.map(() => '?').join(',')})`, vals);
  return res.insertId;
}
async function update(table, id, data, idCol = 'id') {
  const keys = Object.keys(data);
  if (!keys.length) return;
  const vals = keys.map((k) => (data[k] !== null && typeof data[k] === 'object' && !(data[k] instanceof Date) ? JSON.stringify(data[k]) : data[k]));
  await pool.query(`UPDATE \`${table}\` SET ${keys.map((k) => '`' + k + '`=?').join(',')} WHERE \`${idCol}\`=?`, [...vals, id]);
}

module.exports = { pool, q, one, insert, update };
