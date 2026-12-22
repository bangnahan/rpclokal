// Backup database selagi server berjalan. Pakai: node deploy/backup.mjs
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const KEEP_DAYS = 3;
process.umask(0o077);

const root = path.resolve(import.meta.dirname, '..');
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const dataDir = path.resolve(root, process.env.DATA_DIR || 'data');
const dir = path.join(dataDir, 'backups');
fs.mkdirSync(dir, { recursive: true });

const file = path.join(dir, `auto-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
const db = new DatabaseSync(path.join(dataDir, 'rpc.db'), { readOnly: true });
db.exec('PRAGMA busy_timeout = 5000');
db.prepare('VACUUM INTO ?').run(file);
db.close();
console.log(file);

// Hanya backup otomatis yang dibersihkan; backup sebelum impor tetap disimpan.
const oldest = Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000;
for (const name of fs.readdirSync(dir)) {
  const full = path.join(dir, name);
  if (/^auto-.*\.db$/.test(name) && fs.statSync(full).mtimeMs < oldest) fs.unlinkSync(full);
}
