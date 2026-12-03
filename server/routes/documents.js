// Secure document download: access checked per role, every view logged.
const express = require('express');
const { one, insert } = require('../db');
const { requireRole } = require('../auth');
const storage = require('../storage');

const r = express.Router();

r.get('/:id/file', requireRole('customer', 'staff', 'teamlead', 'admin'), async (req, res) => {
  const d = await one('SELECT d.*, a.assigned_staff_id FROM documents d LEFT JOIN applications a ON a.id=d.application_id WHERE d.id=? AND d.deleted_at IS NULL', [req.params.id]);
  if (!d) return res.status(404).json({ error: 'Not found' });
  const u = req.user;
  const ok = u.role === 'admin' || u.role === 'teamlead' || (u.role === 'customer' && d.customer_id === u.id) || (u.role === 'staff' && d.assigned_staff_id === u.id);
  if (!ok) return res.status(403).json({ error: 'You can only open documents of customers assigned to you' });
  if (!d.stored_name) return res.status(404).json({ error: 'File not available (sample record)' });
  const buf = storage.read(d.stored_name);
  if (!buf) return res.status(404).json({ error: 'File missing' });
  const download = req.query.download === '1';
  await insert('document_access_logs', { document_id: d.id, user_id: u.id, action: download ? 'downloaded' : 'viewed', ip: req.ip });
  res.setHeader('Content-Type', d.mime || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${encodeURIComponent(d.original_name || 'document')}"`);
  res.send(buf);
});

module.exports = r;
