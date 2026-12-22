import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import QRCode from 'qrcode';
import {
  checkPassword,
  endSession,
  getRole,
  requireAdmin,
  requireLogin,
  startSession,
} from './auth.js';
import { HTTP_PORT, HTTPS_PORT, PUBLIC_URL } from './config.js';
import {
  backupDatabase,
  checkoutRacepack,
  collectRacepack,
  findParticipantById,
  findParticipantByTicketCode,
  getAllParticipants,
  getDashboardStats,
  getSetting,
  importParticipants,
  searchParticipants,
  setSetting,
  undoCollection,
} from './db.js';
import { buildExportBuffer, buildTemplateWorkbook, parseImportBuffer, sanitizeImportRows } from './excel.js';
import { ensureLocalHttpsCert, getNetworkEndpoints } from './network.js';

const app = express();
app.disable('x-powered-by');
// Hanya percaya X-Forwarded-* dari reverse proxy di mesin yang sama.
if (PUBLIC_URL) app.set('trust proxy', 'loopback');

app.use((req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  if (PUBLIC_URL) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (req.path.startsWith('/api')) res.setHeader('Cache-Control', 'no-store');
  next();
});

const smallJson = express.json({ limit: '20kb' });
const TOO_MANY = 'Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.';

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/session', (req, res) => {
  res.json({
    role: getRole(req),
    event_name: getSetting('event_name') ?? 'Running Event 2026',
  });
});

app.post('/api/login', smallJson, (req, res) => {
  const role = checkPassword(req, req.body?.password);
  if (role === 'limited') {
    res.status(429).json({ error: TOO_MANY });
    return;
  }
  if (!role) {
    res.status(401).json({ error: 'Kata sandi salah.' });
    return;
  }
  startSession(req, res, role);
  res.json({ role });
});

app.post('/api/logout', (req, res) => {
  endSession(req, res);
  res.json({ ok: true });
});

// Semua endpoint di bawah baris ini wajib login; body baru dibaca setelah lolos.
app.use('/api', requireLogin);
app.use(['/api/import', '/api/export', '/api/settings'], requireAdmin);
app.post('/api/import/preview', express.raw({ type: () => true, limit: '10mb' }));
app.post('/api/import/confirm', express.json({ limit: '15mb' }));
app.use('/api', smallJson);

app.get('/api/network-info', async (_req, res) => {
  try {
    if (PUBLIC_URL) {
      res.json({
        publicUrl: PUBLIC_URL,
        publicQrDataUrl: await QRCode.toDataURL(PUBLIC_URL, { width: 220, margin: 1 }),
        endpoints: [],
      });
      return;
    }
    const endpoints = await getNetworkEndpoints(HTTP_PORT, HTTPS_PORT);
    res.json({
      httpPort: HTTP_PORT,
      httpsPort: HTTPS_PORT,
      httpsEnabled,
      endpoints,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Gagal membaca info jaringan.' });
  }
});

app.post('/api/settings', (req, res) => {
  const name = String(req.body?.event_name ?? '').trim();
  if (!name || name.length > 100) {
    res.status(400).json({ error: 'Nama event wajib diisi, maksimal 100 karakter.' });
    return;
  }
  setSetting('event_name', name);
  res.json({ ok: true, event_name: name });
});

app.get('/api/participants/lookup', (req, res) => {
  const code = String(req.query.code ?? '').trim();
  if (!code) {
    res.status(400).json({ error: 'Parameter code wajib diisi.' });
    return;
  }
  const participant = findParticipantByTicketCode(code);
  if (!participant) {
    res.status(404).json({ error: `Tiket "${code}" tidak ditemukan di database.` });
    return;
  }
  res.json({ participant });
});

// POST supaya NIK/nama yang dicari tidak tercatat di URL atau log proxy.
app.post('/api/participants/search', (req, res) => {
  const q = String(req.body?.q ?? '').trim().slice(0, 100);
  if (q.length < 2) {
    res.json({ participants: [] });
    return;
  }
  res.json({
    participants: searchParticipants(q, 15).map((p) => ({
      id: p.id,
      full_name: p.full_name,
      bib_number: p.bib_number,
      category: p.category,
      jersey_size: p.jersey_size,
      status: p.status,
      nik_ktp: `****${p.nik_ktp.slice(-4)}`,
    })),
  });
});

app.post('/api/checkout', (req, res) => {
  const text = (v: unknown) => String(v ?? '').trim().slice(0, 200);
  const code = text(req.body?.code);
  const deskName = text(req.body?.desk_name);
  const officerName = text(req.body?.officer_name);
  if (!code) {
    res.status(400).json({ error: 'Kode tiket wajib diisi.' });
    return;
  }
  if (!deskName || !officerName) {
    res.status(400).json({ error: 'Nama meja dan nama panitia wajib diisi terlebih dahulu.' });
    return;
  }

  const result = checkoutRacepack({ code, deskName, officerName });
  if (!result.ok && result.code === 'NOT_FOUND') {
    res.status(404).json({ code: result.code, error: `Kode "${code}" tidak ditemukan.` });
    return;
  }

  // Pos checkout tidak perlu melihat NIK, HP, atau email.
  const p = result.participant;
  const participant = {
    id: p.id,
    bib_number: p.bib_number,
    full_name: p.full_name,
    category: p.category,
    jersey_size: p.jersey_size,
    status: p.status,
    collected_at: p.collected_at,
    desk_name: p.desk_name,
    proxy_name: p.proxy_name,
    checked_out_at: p.checked_out_at,
    checkout_desk: p.checkout_desk,
  };
  if (!result.ok) {
    res.status(409).json({
      code: result.code,
      error:
        result.code === 'NOT_COLLECTED'
          ? 'Racepack belum dicatat diserahkan. Arahkan kembali ke meja penyerahan.'
          : 'Tiket ini sudah checkout sebelumnya.',
      participant,
    });
    return;
  }
  res.json({ ok: true, participant });
});

app.get('/api/participants/:id', (req, res) => {
  const id = Number(req.params.id);
  const participant = findParticipantById(id);
  if (!participant) {
    res.status(404).json({ error: 'Peserta tidak ditemukan.' });
    return;
  }
  res.json({ participant });
});

app.post('/api/participants/:id/collect', (req, res) => {
  const id = Number(req.params.id);
  const { desk_name, officer_name, is_proxy, proxy_name, proxy_nik, proxy_notes } = req.body ?? {};

  const deskName = String(desk_name ?? '').trim();
  const officerName = String(officer_name ?? '').trim();

  if (!deskName || !officerName) {
    res.status(400).json({ error: 'Nama meja dan nama panitia wajib diisi terlebih dahulu.' });
    return;
  }

  const isProxy = Boolean(is_proxy);
  if (isProxy && !String(proxy_name ?? '').trim()) {
    res.status(400).json({ error: 'Nama pengambil (wakil) wajib diisi.' });
    return;
  }

  const result = collectRacepack({
    participantId: id,
    deskName,
    officerName,
    isProxy,
    proxyName: proxy_name,
    proxyNik: proxy_nik,
    proxyNotes: proxy_notes,
  });

  if (!result.ok) {
    if (result.code === 'NOT_FOUND') {
      res.status(404).json({ error: 'Peserta tidak ditemukan.' });
      return;
    }
    res.status(409).json({
      error: 'Racepack sudah pernah diambil sebelumnya!',
      code: 'ALREADY_COLLECTED',
      participant: result.participant,
    });
    return;
  }

  res.json({ ok: true, participant: result.participant });
});

app.post('/api/participants/:id/undo', (req, res) => {
  const id = Number(req.params.id);
  const { admin_password, desk_name, officer_name, reason } = req.body ?? {};

  if (getRole(req) !== 'admin') {
    const check = checkPassword(req, admin_password);
    if (check !== 'admin') {
      res
        .status(check === 'limited' ? 429 : 403)
        .json({ error: check === 'limited' ? TOO_MANY : 'Kata sandi admin salah.' });
      return;
    }
  }
  if (!String(reason ?? '').trim()) {
    res.status(400).json({ error: 'Alasan pembatalan wajib diisi.' });
    return;
  }

  const result = undoCollection({
    participantId: id,
    deskName: String(desk_name ?? 'Admin').trim() || 'Admin',
    officerName: String(officer_name ?? 'Admin').trim() || 'Admin',
    reason: String(reason).trim(),
  });

  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }

  res.json({ ok: true, participant: result.participant });
});

app.get('/api/dashboard', (_req, res) => {
  res.json(getDashboardStats());
});

app.get('/api/import/template', (_req, res) => {
  const buf = buildTemplateWorkbook();
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="template_peserta_rpc.xlsx"');
  res.send(buf);
});

app.post('/api/import/preview', (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    res.status(400).json({ error: 'File tidak ditemukan.' });
    return;
  }
  try {
    const parsed = parseImportBuffer(req.body);
    res.json(parsed);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: 'Gagal membaca file. Pastikan formatnya .xlsx atau .csv.' });
  }
});

app.post('/api/import/confirm', (req, res) => {
  const { rows, mode } = (req.body ?? {}) as { rows?: unknown; mode?: unknown };

  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'Data peserta kosong.' });
    return;
  }

  const safeMode = mode === 'replace' ? 'replace' : 'upsert';
  const cleanRows = sanitizeImportRows(rows);
  if (!cleanRows) {
    res.status(400).json({ error: 'Ada baris peserta yang tidak valid.' });
    return;
  }
  if (safeMode === 'replace') console.log(`Backup sebelum ganti data: ${backupDatabase()}`);
  const result = importParticipants(cleanRows, safeMode);
  res.json({ ok: true, ...result });
});

app.get('/api/export', (req, res) => {
  const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
  const participants = getAllParticipants();
  const buf = buildExportBuffer(participants, format);

  const timestamp = new Date().toISOString().slice(0, 10);
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laporan_rpc_${timestamp}.csv"`);
  } else {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="laporan_rpc_${timestamp}.xlsx"`);
  }
  res.send(buf);
});

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Jangan bocorkan stack trace ke browser.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = Number((err as { status?: number })?.status) || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: status === 413 ? 'Ukuran data terlalu besar.' : 'Permintaan tidak dapat diproses.',
  });
});

let httpsEnabled = false;

const httpServer = http.createServer(app);
httpServer.listen(HTTP_PORT, PUBLIC_URL ? '127.0.0.1' : '0.0.0.0', async () => {
  console.log(`\n🏃 Racepack Collection (RPC) berjalan!`);
  if (PUBLIC_URL) {
    console.log(`   - Mode VPS: ${PUBLIC_URL} (proxy ke 127.0.0.1:${HTTP_PORT})\n`);
    return;
  }
  console.log(`   - Lokal laptop ini : http://localhost:${HTTP_PORT}`);

  const cert = ensureLocalHttpsCert();
  if (cert) {
    httpsEnabled = true;
    https.createServer(cert, app).listen(HTTPS_PORT, '0.0.0.0', () => {
      console.log(`   - HTTPS (Kamera HP): https://localhost:${HTTPS_PORT}`);
    });
  }

  const endpoints = await getNetworkEndpoints(HTTP_PORT, HTTPS_PORT);
  if (endpoints.length > 0) {
    console.log(`\n📡 Akses dari Laptop/HP lain di Wi-Fi yang sama:`);
    for (const ep of endpoints) {
      console.log(`   - [${ep.label}] HTTP  : ${ep.httpUrl}`);
      if (cert) {
        console.log(`   - [${ep.label}] HTTPS : ${ep.httpsUrl}  <-- Pakai ini untuk kamera HP`);
      }
    }
  }
  console.log('');
});
