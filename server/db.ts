import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import type { AuditLog, ImportParticipantRow, Participant } from './types.js';

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}

const DB_PATH = path.join(DATA_DIR, 'rpc.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

function runInTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback error
    }
    throw err;
  }
}

db.exec(`
  CREATE TABLE IF NOT EXISTS participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_code TEXT NOT NULL UNIQUE,
    bib_number TEXT NOT NULL,
    full_name TEXT NOT NULL,
    nik_ktp TEXT NOT NULL,
    category TEXT NOT NULL,
    jersey_size TEXT NOT NULL,
    gender TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    email TEXT DEFAULT '',
    community TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'PENDING',
    collected_at TEXT,
    desk_name TEXT,
    officer_name TEXT,
    proxy_name TEXT,
    proxy_nik TEXT,
    proxy_notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_participants_ticket_code ON participants(ticket_code);
  CREATE INDEX IF NOT EXISTS idx_participants_bib ON participants(bib_number);
  CREATE INDEX IF NOT EXISTS idx_participants_nik ON participants(nik_ktp);
  CREATE INDEX IF NOT EXISTS idx_participants_name ON participants(full_name);
  CREATE INDEX IF NOT EXISTS idx_participants_status ON participants(status);

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    participant_id INTEGER NOT NULL,
    ticket_code TEXT NOT NULL,
    bib_number TEXT NOT NULL,
    full_name TEXT NOT NULL,
    action TEXT NOT NULL,
    desk_name TEXT NOT NULL,
    officer_name TEXT NOT NULL,
    details TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// Migrasi: kolom checkout untuk database yang dibuat sebelum fitur ini ada.
{
  const columns = new Set(
    (db.prepare('PRAGMA table_info(participants)').all() as Array<{ name: string }>).map((c) => c.name)
  );
  for (const col of ['checked_out_at', 'checkout_desk', 'checkout_officer']) {
    if (!columns.has(col)) db.exec(`ALTER TABLE participants ADD COLUMN ${col} TEXT`);
  }
}

const insertDefaultSetting = db.prepare(
  'INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)'
);
insertDefaultSetting.run('event_name', 'Running Event 2026');
db.prepare("DELETE FROM settings WHERE key = 'admin_pin'").run(); // diganti ADMIN_PASSWORD

function nowLocalISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

export function findParticipantByTicketCode(ticketCode: string): Participant | undefined {
  return db
    .prepare('SELECT * FROM participants WHERE LOWER(TRIM(ticket_code)) = LOWER(TRIM(?))')
    .get(ticketCode) as Participant | undefined;
}

export function findParticipantById(id: number): Participant | undefined {
  return db.prepare('SELECT * FROM participants WHERE id = ?').get(id) as Participant | undefined;
}

export function searchParticipants(query: string, limit = 30): Participant[] {
  const q = query.trim();
  if (!q) {
    return db
      .prepare('SELECT * FROM participants ORDER BY updated_at DESC, id DESC LIMIT ?')
      .all(limit) as unknown as Participant[];
  }
  const like = `%${q}%`;
  return db
    .prepare(
      `SELECT * FROM participants
       WHERE ticket_code LIKE ?
          OR bib_number LIKE ?
          OR full_name LIKE ?
          OR nik_ktp LIKE ?
          OR phone LIKE ?
       ORDER BY
         CASE WHEN LOWER(ticket_code) = LOWER(?) THEN 0
              WHEN LOWER(bib_number) = LOWER(?) THEN 1
              ELSE 2 END,
         full_name ASC
       LIMIT ?`
    )
    .all(like, like, like, like, like, q, q, limit) as unknown as Participant[];
}

export type CollectResult =
  | { ok: true; participant: Participant }
  | { ok: false; code: 'NOT_FOUND' }
  | { ok: false; code: 'ALREADY_COLLECTED'; participant: Participant };

export function collectRacepack(params: {
  participantId: number;
  deskName: string;
  officerName: string;
  isProxy: boolean;
  proxyName?: string;
  proxyNik?: string;
  proxyNotes?: string;
}): CollectResult {
  return runInTransaction(() => {
    const participant = findParticipantById(params.participantId);
    if (!participant) {
      return { ok: false, code: 'NOT_FOUND' };
    }
    if (participant.status !== 'PENDING') {
      return { ok: false, code: 'ALREADY_COLLECTED', participant };
    }

    const now = nowLocalISO();
    const newStatus = params.isProxy ? 'COLLECTED_PROXY' : 'COLLECTED';

    db.prepare(
      `UPDATE participants
       SET status = ?,
           collected_at = ?,
           desk_name = ?,
           officer_name = ?,
           proxy_name = ?,
           proxy_nik = ?,
           proxy_notes = ?,
           updated_at = ?
       WHERE id = ? AND status = 'PENDING'`
    ).run(
      newStatus,
      now,
      params.deskName,
      params.officerName,
      params.isProxy ? (params.proxyName ?? '').trim() : null,
      params.isProxy ? (params.proxyNik ?? '').trim() : null,
      params.isProxy ? (params.proxyNotes ?? '').trim() : null,
      now,
      participant.id
    );

    const details = params.isProxy
      ? `Diwakilkan oleh: ${params.proxyName ?? '-'} (${params.proxyNik ?? '-'})${params.proxyNotes ? ` | ${params.proxyNotes}` : ''}`
      : 'Diambil langsung oleh peserta';

    db.prepare(
      `INSERT INTO audit_logs (participant_id, ticket_code, bib_number, full_name, action, desk_name, officer_name, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      participant.id,
      participant.ticket_code,
      participant.bib_number,
      participant.full_name,
      params.isProxy ? 'COLLECT_PROXY' : 'COLLECT',
      params.deskName,
      params.officerName,
      details,
      now
    );

    const updated = findParticipantById(participant.id)!;
    return { ok: true, participant: updated };
  });
}

export type CheckoutResult =
  | { ok: true; participant: Participant }
  | { ok: false; code: 'NOT_FOUND' }
  | { ok: false; code: 'NOT_COLLECTED' | 'ALREADY_CHECKED_OUT'; participant: Participant };

/** Scan kedua, setelah racepack diserahkan. Kode boleh kode tiket atau nomor BIB. */
export function checkoutRacepack(params: {
  code: string;
  deskName: string;
  officerName: string;
}): CheckoutResult {
  return runInTransaction(() => {
    let participant = findParticipantByTicketCode(params.code);
    if (!participant) {
      const byBib = db
        .prepare('SELECT * FROM participants WHERE LOWER(TRIM(bib_number)) = LOWER(TRIM(?)) LIMIT 2')
        .all(params.code) as unknown as Participant[];
      if (byBib.length === 1) participant = byBib[0]; // BIB ganda tidak boleh ditebak
    }
    if (!participant) return { ok: false, code: 'NOT_FOUND' };
    if (participant.status === 'PENDING') return { ok: false, code: 'NOT_COLLECTED', participant };
    if (participant.checked_out_at) return { ok: false, code: 'ALREADY_CHECKED_OUT', participant };

    const now = nowLocalISO();
    db.prepare(
      `UPDATE participants
       SET checked_out_at = ?, checkout_desk = ?, checkout_officer = ?, updated_at = ?
       WHERE id = ?`
    ).run(now, params.deskName, params.officerName, now, participant.id);
    db.prepare(
      `INSERT INTO audit_logs (participant_id, ticket_code, bib_number, full_name, action, desk_name, officer_name, details, created_at)
       VALUES (?, ?, ?, ?, 'CHECKOUT', ?, ?, ?, ?)`
    ).run(
      participant.id,
      participant.ticket_code,
      participant.bib_number,
      participant.full_name,
      params.deskName,
      params.officerName,
      `Checkout setelah diserahkan di ${participant.desk_name ?? '-'}`,
      now
    );
    return { ok: true, participant: findParticipantById(participant.id)! };
  });
}

/** Salinan utuh database, dibuat sebelum data lama dihapus. */
export function backupDatabase(): string {
  const dir = path.join(DATA_DIR, 'backups');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, `rpc-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  db.prepare('VACUUM INTO ?').run(file);
  return file;
}

export function undoCollection(params: {
  participantId: number;
  deskName: string;
  officerName: string;
  reason: string;
}): { ok: true; participant: Participant } | { ok: false; error: string } {
  return runInTransaction(() => {
    const participant = findParticipantById(params.participantId);
    if (!participant) {
      return { ok: false, error: 'Peserta tidak ditemukan.' };
    }
    if (participant.status === 'PENDING') {
      return { ok: false, error: 'Status peserta memang belum diambil.' };
    }

    const now = nowLocalISO();
    db.prepare(
      `UPDATE participants
       SET status = 'PENDING',
           collected_at = NULL,
           desk_name = NULL,
           officer_name = NULL,
           proxy_name = NULL,
           proxy_nik = NULL,
           proxy_notes = NULL,
           checked_out_at = NULL,
           checkout_desk = NULL,
           checkout_officer = NULL,
           updated_at = ?
       WHERE id = ?`
    ).run(now, participant.id);

    db.prepare(
      `INSERT INTO audit_logs (participant_id, ticket_code, bib_number, full_name, action, desk_name, officer_name, details, created_at)
       VALUES (?, ?, ?, ?, 'UNDO', ?, ?, ?, ?)`
    ).run(
      participant.id,
      participant.ticket_code,
      participant.bib_number,
      participant.full_name,
      params.deskName,
      params.officerName,
      `Pembatalan status pengambilan. Alasan: ${params.reason}`,
      now
    );

    const updated = findParticipantById(participant.id)!;
    return { ok: true, participant: updated };
  });
}

export function importParticipants(
  rows: ImportParticipantRow[],
  mode: 'upsert' | 'replace'
): { inserted: number; updated: number } {
  return runInTransaction(() => {
    if (mode === 'replace') {
      db.prepare('DELETE FROM audit_logs').run();
      db.prepare('DELETE FROM participants').run();
    }

    const findExisting = db.prepare('SELECT id FROM participants WHERE ticket_code = ?');
    const insertStmt = db.prepare(
      `INSERT INTO participants (
        ticket_code, bib_number, full_name, nik_ktp, category, jersey_size,
        gender, phone, email, community, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updateStmt = db.prepare(
      `UPDATE participants
       SET bib_number = ?, full_name = ?, nik_ktp = ?, category = ?, jersey_size = ?,
           gender = ?, phone = ?, email = ?, community = ?, notes = ?,
           updated_at = datetime('now', 'localtime')
       WHERE ticket_code = ?`
    );

    let inserted = 0;
    let updated = 0;

    for (const r of rows) {
      const existing = findExisting.get(r.ticket_code) as { id: number } | undefined;
      if (existing) {
        updateStmt.run(
          r.bib_number,
          r.full_name,
          r.nik_ktp,
          r.category,
          r.jersey_size,
          r.gender ?? '',
          r.phone ?? '',
          r.email ?? '',
          r.community ?? '',
          r.notes ?? '',
          r.ticket_code
        );
        updated++;
      } else {
        insertStmt.run(
          r.ticket_code,
          r.bib_number,
          r.full_name,
          r.nik_ktp,
          r.category,
          r.jersey_size,
          r.gender ?? '',
          r.phone ?? '',
          r.email ?? '',
          r.community ?? '',
          r.notes ?? ''
        );
        inserted++;
      }
    }

    return { inserted, updated };
  });
}

export function getDashboardStats() {
  const summary = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN status = 'COLLECTED' THEN 1 ELSE 0 END) AS collected_self,
        SUM(CASE WHEN status = 'COLLECTED_PROXY' THEN 1 ELSE 0 END) AS collected_proxy,
        SUM(CASE WHEN status != 'PENDING' THEN 1 ELSE 0 END) AS collected_total,
        SUM(CASE WHEN checked_out_at IS NOT NULL THEN 1 ELSE 0 END) AS checked_out
       FROM participants`
    )
    .get() as {
    total: number;
    pending: number;
    collected_self: number;
    collected_proxy: number;
    collected_total: number;
    checked_out: number;
  };

  const byCategory = db
    .prepare(
      `SELECT
        category,
        COUNT(*) AS total,
        SUM(CASE WHEN status != 'PENDING' THEN 1 ELSE 0 END) AS collected,
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending
       FROM participants
       GROUP BY category
       ORDER BY category ASC`
    )
    .all() as Array<{ category: string; total: number; collected: number; pending: number }>;

  const byJersey = db
    .prepare(
      `SELECT
        jersey_size,
        COUNT(*) AS total,
        SUM(CASE WHEN status != 'PENDING' THEN 1 ELSE 0 END) AS collected,
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS remaining
       FROM participants
       GROUP BY jersey_size
       ORDER BY
         CASE UPPER(jersey_size)
           WHEN 'XXS' THEN 1 WHEN 'XS' THEN 2 WHEN 'S' THEN 3 WHEN 'M' THEN 4
           WHEN 'L' THEN 5 WHEN 'XL' THEN 6 WHEN 'XXL' THEN 7 WHEN '2XL' THEN 7
           WHEN 'XXXL' THEN 8 WHEN '3XL' THEN 8 ELSE 99 END,
         jersey_size ASC`
    )
    .all() as Array<{ jersey_size: string; total: number; collected: number; remaining: number }>;

  const byDesk = db
    .prepare(
      `SELECT
        COALESCE(desk_name, 'Tidak diketahui') AS desk_name,
        COUNT(*) AS count
       FROM participants
       WHERE status != 'PENDING'
       GROUP BY desk_name
       ORDER BY count DESC`
    )
    .all() as Array<{ desk_name: string; count: number }>;

  const recentLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 50')
    .all() as unknown as AuditLog[];

  return {
    summary: {
      total: summary.total || 0,
      pending: summary.pending || 0,
      collected_self: summary.collected_self || 0,
      collected_proxy: summary.collected_proxy || 0,
      collected_total: summary.collected_total || 0,
      checked_out: summary.checked_out || 0,
    },
    byCategory,
    byJersey,
    byDesk,
    // NIK/HP wakil tersimpan utuh di database, tapi disamarkan di dashboard.
    recentLogs: recentLogs.map((l) => ({
      ...l,
      details: l.details.replace(/\d{6,}/g, (d) => '*'.repeat(d.length - 4) + d.slice(-4)),
    })),
  };
}

export function getAllParticipants(): Participant[] {
  return db
    .prepare('SELECT * FROM participants ORDER BY category ASC, bib_number ASC, id ASC')
    .all() as unknown as Participant[];
}
