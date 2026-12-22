import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { ADMIN_PASSWORD, PUBLIC_URL, STAFF_PASSWORD } from './config.js';
import { db, getSetting, setSetting } from './db.js';

export type Role = 'admin' | 'staff';

const COOKIE = 'rpc_session';
const SESSION_MS = 16 * 60 * 60 * 1000; // cukup untuk satu hari event
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 20; // satu venue biasanya berbagi satu IP publik

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest();
const same = (a: string, b: string) => crypto.timingSafeEqual(sha256(a), sha256(b));

db.exec(`CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  expires_at INTEGER NOT NULL
)`);

// Bila kata sandi di .env diganti, semua sesi lama otomatis dicabut.
{
  const [salt, stored] = (getSetting('credential_check') ?? '').split(':');
  const useSalt = salt || crypto.randomBytes(16).toString('hex');
  const current = crypto
    .scryptSync(JSON.stringify([ADMIN_PASSWORD, STAFF_PASSWORD]), useSalt, 32)
    .toString('hex');
  if (stored !== current) {
    db.prepare('DELETE FROM sessions').run();
    setSetting('credential_check', `${useSalt}:${current}`);
  }
}

const failures = new Map<string, { count: number; resetAt: number }>();

/** Memeriksa kata sandi sekaligus membatasi percobaan gagal per IP. */
export function checkPassword(req: Request, password: unknown): Role | 'limited' | null {
  const now = Date.now();
  for (const [ip, f] of failures) if (f.resetAt <= now) failures.delete(ip);

  const ip = req.ip ?? 'unknown';
  const entry = failures.get(ip) ?? { count: 0, resetAt: now + WINDOW_MS };
  if (entry.count >= MAX_FAILURES) return 'limited';

  const value = typeof password === 'string' ? password : '';
  if (same(value, ADMIN_PASSWORD)) return 'admin';
  if (same(value, STAFF_PASSWORD)) return 'staff';

  entry.count++;
  failures.set(ip, entry);
  return null;
}

function readToken(req: Request): string | null {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE && value) return value;
  }
  return null;
}

export function getRole(req: Request): Role | null {
  const token = readToken(req);
  if (!token) return null;
  const row = db
    .prepare('SELECT role FROM sessions WHERE token_hash = ? AND expires_at > ?')
    .get(sha256(token).toString('hex'), Date.now()) as { role: Role } | undefined;
  return row?.role ?? null;
}

const cookieOptions = (req: Request) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: Boolean(PUBLIC_URL) || req.secure,
  path: '/',
});

export function startSession(req: Request, res: Response, role: Role): void {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO sessions (token_hash, role, expires_at) VALUES (?, ?, ?)').run(
    sha256(token).toString('hex'),
    role,
    Date.now() + SESSION_MS
  );
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
}

export function endSession(req: Request, res: Response): void {
  const token = readToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token).toString('hex'));
  }
  res.clearCookie(COOKIE, cookieOptions(req));
}

export function requireLogin(req: Request, res: Response, next: NextFunction): void {
  if (getRole(req)) return next();
  res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (getRole(req) === 'admin') return next();
  res.status(403).json({ error: 'Hanya admin yang boleh melakukan ini.' });
}
