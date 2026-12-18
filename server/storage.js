// Private document storage: files are encrypted (AES-256-GCM) before being written
// to UPLOAD_DIR and are only ever served through the authenticated /api/documents/:id/file
// endpoint, which checks access and writes document_access_logs.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
fs.mkdirSync(DIR, { recursive: true });

const KEY = crypto.createHash('sha256').update(process.env.FILE_KEY || process.env.JWT_SECRET || 'anisha-dev-key').digest();
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(ALLOWED.includes(file.mimetype) ? null : new Error('Only JPG, PNG or PDF up to 10 MB'), ALLOWED.includes(file.mimetype)),
});

function save(buffer) {
  return saveAs(crypto.randomBytes(16).toString('hex') + '.bin', buffer);
}

// Writes an encrypted file under a given name (used when moving documents between hostings).
function saveAs(name, buffer) {
  name = path.basename(name);
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(buffer), c.final()]);
  fs.writeFileSync(path.join(DIR, name), Buffer.concat([iv, c.getAuthTag(), enc]));
  return name;
}

function read(name) {
  const p = path.join(DIR, path.basename(name));
  if (!fs.existsSync(p)) return null;
  const data = fs.readFileSync(p);
  const iv = data.subarray(0, 12), tag = data.subarray(12, 28), enc = data.subarray(28);
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]);
}

function remove(name) {
  try { fs.unlinkSync(path.join(DIR, path.basename(name))); } catch { /* ignore */ }
}

module.exports = { upload, save, saveAs, read, remove, DIR };
