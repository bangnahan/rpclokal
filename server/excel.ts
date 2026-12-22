import * as XLSX from 'xlsx';
import type { ImportParticipantRow, Participant } from './types.js';

const HEADER_ALIASES: Record<keyof ImportParticipantRow, string[]> = {
  ticket_code: ['ticket_code', 'kode_tiket', 'ticket', 'no_tiket', 'id_tiket', 'qr_code', 'qrcode', 'booking_code', 'kode_booking'],
  bib_number: ['bib_number', 'bib', 'no_bib', 'nomor_bib', 'no_dada', 'nomor_dada'],
  full_name: ['full_name', 'nama_lengkap', 'nama', 'name', 'peserta', 'nama_peserta'],
  nik_ktp: ['nik_ktp', 'nik', 'ktp', 'no_ktp', 'nomor_ktp', 'identitas', 'id_number'],
  category: ['category', 'kategori', 'kategori_lari', 'race_category', 'jarak', 'distance'],
  jersey_size: ['jersey_size', 'ukuran_jersey', 'jersey', 'size', 'ukuran', 'singlet_size', 'ukuran_baju'],
  gender: ['gender', 'jenis_kelamin', 'jk', 'kelamin'],
  phone: ['phone', 'no_hp', 'hp', 'telepon', 'whatsapp', 'wa', 'no_wa', 'telp'],
  email: ['email', 'e-mail', 'surel'],
  community: ['community', 'komunitas', 'club', 'klub', 'team', 'tim'],
  notes: ['notes', 'catatan', 'keterangan', 'note'],
};

function normalizeHeader(h: string): string {
  return String(h || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-]+/g, '_');
}

function mapRow(raw: Record<string, unknown>): Partial<ImportParticipantRow> {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    normalized[normalizeHeader(k)] = String(v ?? '').trim();
  }

  const mapped: Partial<ImportParticipantRow> = {};
  for (const [field, aliases] of Object.entries(HEADER_ALIASES) as Array<
    [keyof ImportParticipantRow, string[]]
  >) {
    for (const alias of aliases) {
      if (normalized[alias] !== undefined && normalized[alias] !== '') {
        mapped[field] = normalized[alias];
        break;
      }
    }
  }
  return mapped;
}

const REQUIRED = ['ticket_code', 'bib_number', 'full_name', 'nik_ktp', 'category', 'jersey_size'] as const;

/** Validasi ulang baris dari browser; mengembalikan null bila ada yang tidak sah. */
export function sanitizeImportRows(rows: unknown[]): ImportParticipantRow[] | null {
  const clean: ImportParticipantRow[] = [];
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) return null;
    const row = {} as ImportParticipantRow;
    for (const field of Object.keys(HEADER_ALIASES) as Array<keyof ImportParticipantRow>) {
      const value = (raw as Record<string, unknown>)[field] ?? '';
      if (typeof value !== 'string' || value.length > 500) return null;
      row[field] = value.trim();
    }
    if (REQUIRED.some((f) => !row[f])) return null;
    clean.push(row);
  }
  return clean;
}

export interface ParsedImportResult {
  validRows: ImportParticipantRow[];
  errors: Array<{ row: number; reason: string }>;
  totalRawRows: number;
}

export function parseImportBuffer(buffer: Buffer): ParsedImportResult {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { validRows: [], errors: [{ row: 0, reason: 'File kosong atau tidak memiliki sheet.' }], totalRawRows: 0 };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const validRows: ImportParticipantRow[] = [];
  const errors: Array<{ row: number; reason: string }> = [];
  const seenTicketCodes = new Set<string>();

  rawRows.forEach((raw, idx) => {
    const rowNum = idx + 2; // 1-indexed + header row
    const m = mapRow(raw);

    const missing: string[] = [];
    if (!m.ticket_code) missing.push('ticket_code');
    if (!m.bib_number) missing.push('bib_number');
    if (!m.full_name) missing.push('full_name');
    if (!m.nik_ktp) missing.push('nik_ktp');
    if (!m.category) missing.push('category');
    if (!m.jersey_size) missing.push('jersey_size');

    if (missing.length > 0) {
      errors.push({ row: rowNum, reason: `Kolom wajib kosong: ${missing.join(', ')}` });
      return;
    }

    const codeKey = m.ticket_code!.toLowerCase();
    if (seenTicketCodes.has(codeKey)) {
      errors.push({ row: rowNum, reason: `Duplikat ticket_code di dalam file: ${m.ticket_code}` });
      return;
    }
    seenTicketCodes.add(codeKey);

    validRows.push({
      ticket_code: m.ticket_code!,
      bib_number: m.bib_number!,
      full_name: m.full_name!,
      nik_ktp: m.nik_ktp!,
      category: m.category!,
      jersey_size: m.jersey_size!.toUpperCase(),
      gender: m.gender ?? '',
      phone: m.phone ?? '',
      email: m.email ?? '',
      community: m.community ?? '',
      notes: m.notes ?? '',
    });
  });

  return { validRows, errors, totalRawRows: rawRows.length };
}

export function buildTemplateWorkbook(): Buffer {
  const sample = [
    {
      ticket_code: 'REG-2026-0001',
      bib_number: '5001',
      full_name: 'Andi Pratama',
      nik_ktp: '3273011205950001',
      category: '5K',
      jersey_size: 'L',
      gender: 'Laki-laki',
      phone: '081234567890',
      email: 'andi@example.com',
      community: 'Bandung Runners',
      notes: '',
    },
    {
      ticket_code: 'REG-2026-0002',
      bib_number: '1001',
      full_name: 'Siti Rahmawati',
      nik_ktp: '3174025508980002',
      category: '10K',
      jersey_size: 'M',
      gender: 'Perempuan',
      phone: '081298765432',
      email: 'siti@example.com',
      community: 'Jakarta Running Club',
      notes: 'Titip pesan ukuran pas',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sample);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Peserta');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function buildExportBuffer(participants: Participant[], format: 'xlsx' | 'csv'): Buffer {
  const rows = participants.map((p) => ({
    'Kode Tiket': p.ticket_code,
    'No. BIB': p.bib_number,
    'Nama Lengkap': p.full_name,
    'NIK KTP': p.nik_ktp,
    'Kategori': p.category,
    'Ukuran Jersey': p.jersey_size,
    'Jenis Kelamin': p.gender,
    'No. HP': p.phone,
    'Email': p.email,
    'Komunitas': p.community,
    'Status':
      p.status === 'COLLECTED'
        ? 'SUDAH DIAMBIL (SENDIRI)'
        : p.status === 'COLLECTED_PROXY'
          ? 'SUDAH DIAMBIL (DIWAKILKAN)'
          : 'BELUM DIAMBIL',
    'Waktu Pengambilan': p.collected_at ?? '',
    'Meja': p.desk_name ?? '',
    'Petugas Panitia': p.officer_name ?? '',
    'Nama Pengambil (Wakil)': p.proxy_name ?? '',
    'NIK/HP Pengambil (Wakil)': p.proxy_nik ?? '',
    'Keterangan Wakil': p.proxy_notes ?? '',
    'Waktu Checkout': p.checked_out_at ?? '',
    'Pos Checkout': p.checkout_desk ?? '',
    'Petugas Checkout': p.checkout_officer ?? '',
    'Catatan Peserta': p.notes ?? '',
  }));

  if (format === 'csv') {
    // Cegah isi sel dari pendaftar dijalankan sebagai rumus saat CSV dibuka di Excel.
    for (const row of rows as Array<Record<string, string>>) {
      for (const [k, v] of Object.entries(row)) {
        if (/^[=+\-@\t\r]/.test(v) && !/^\+?[\d\s-]+$/.test(v)) row[k] = `'${v}`;
      }
    }
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Laporan RPC');

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return Buffer.from(csv, 'utf-8');
  }
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
