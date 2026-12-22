import fs from 'node:fs';
import path from 'node:path';

const envFile = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

export const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR || 'data');
export const HTTP_PORT = Number(process.env.PORT || 3000);
export const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);

/**
 * Diisi = mode VPS: hanya mendengarkan di 127.0.0.1, di belakang reverse proxy HTTPS.
 * Kosong = mode lokal/LAN seperti semula.
 */
export const PUBLIC_URL = (process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');

export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
export const STAFF_PASSWORD = process.env.STAFF_PASSWORD || '';

const MIN_PASSWORD = 12;

function fail(message: string): never {
  console.error(`\nServer tidak dijalankan: ${message}`);
  console.error('Salin .env.example menjadi .env lalu isi nilainya.\n');
  process.exit(1);
}

if (ADMIN_PASSWORD.length < MIN_PASSWORD || STAFF_PASSWORD.length < MIN_PASSWORD) {
  fail(`ADMIN_PASSWORD dan STAFF_PASSWORD wajib diisi, minimal ${MIN_PASSWORD} karakter.`);
}
if (ADMIN_PASSWORD === STAFF_PASSWORD) {
  fail('ADMIN_PASSWORD dan STAFF_PASSWORD harus berbeda.');
}
if (PUBLIC_URL && !PUBLIC_URL.startsWith('https://')) {
  fail('PUBLIC_URL harus diawali https://');
}
