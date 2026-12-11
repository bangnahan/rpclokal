import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import multer from 'multer';
import {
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
import { buildExportBuffer, buildTemplateWorkbook, parseImportBuffer } from './excel.js';
import { ensureLocalHttpsCert, getNetworkEndpoints } from './network.js';
import type { ImportParticipantRow } from './types.js';

const HTTP_PORT = Number(process.env.PORT || 3000);
const HTTPS_PORT = Number(process.env.HTTPS_PORT || 3443);

const app = express();
app.use(express.json({ limit: '15mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/network-info', async (_req, res) => {
  try {
    const endpoints = await getNetworkEndpoints(HTTP_PORT, HTTPS_PORT);
    res.json({
      httpPort: HTTP_PORT,
      httpsPort: HTTPS_PORT,
      httpsEnabled,
      endpoints,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/settings', (_req, res) => {
  res.json({
    event_name: getSetting('event_name') ?? 'Running Event 2026',
  });
});

app.post('/api/settings', (req, res) => {
  const { admin_pin, event_name, new_admin_pin } = req.body ?? {};
  const currentPin = getSetting('admin_pin') ?? '1234';
  if (admin_pin !== currentPin) {
    res.status(403).json({ error: 'PIN Admin salah.' });
    return;
  }
  if (typeof event_name === 'string' && event_name.trim()) {
    setSetting('event_name', event_name.trim());
  }
  if (typeof new_admin_pin === 'string' && new_admin_pin.trim().length >= 4) {
    setSetting('admin_pin', new_admin_pin.trim());
  }
  res.json({ ok: true, event_name: getSetting('event_name') });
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

app.get('/api/participants/search', (req, res) => {
  const q = String(req.query.q ?? '');
  const limit = Math.min(Number(req.query.limit || 30), 100);
  const participants = searchParticipants(q, limit);
  res.json({ participants });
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
  const { admin_pin, desk_name, officer_name, reason } = req.body ?? {};
  const currentPin = getSetting('admin_pin') ?? '1234';

  if (String(admin_pin ?? '') !== currentPin) {
    res.status(403).json({ error: 'PIN Admin salah.' });
    return;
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

app.post('/api/import/preview', upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'File tidak ditemukan.' });
    return;
  }
  try {
    const parsed = parseImportBuffer(req.file.buffer);
    res.json(parsed);
  } catch (err) {
    res.status(400).json({ error: `Gagal membaca file: ${String(err)}` });
  }
});

app.post('/api/import/confirm', (req, res) => {
  const { rows, mode } = req.body as {
    rows?: ImportParticipantRow[];
    mode?: 'upsert' | 'replace';
  };

  if (!Array.isArray(rows) || rows.length === 0) {
    res.status(400).json({ error: 'Data peserta kosong.' });
    return;
  }

  const safeMode = mode === 'replace' ? 'replace' : 'upsert';
  const result = importParticipants(rows, safeMode);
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

let httpsEnabled = false;

const httpServer = http.createServer(app);
httpServer.listen(HTTP_PORT, '0.0.0.0', async () => {
  console.log(`\n🏃 Racepack Collection (RPC) Lokal berjalan!`);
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
