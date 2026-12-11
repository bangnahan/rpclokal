import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Settings,
  Upload,
} from 'lucide-react';

interface PreviewRow {
  ticket_code: string;
  bib_number: string;
  full_name: string;
  nik_ktp: string;
  category: string;
  jersey_size: string;
}

interface ImportExportViewProps {
  eventName: string;
  onEventNameUpdated: (name: string) => void;
}

export function ImportExportView({ eventName, onEventNameUpdated }: ImportExportViewProps) {
  const [uploading, setUploading] = useState(false);
  const [validRows, setValidRows] = useState<PreviewRow[]>([]);
  const [parseErrors, setParseErrors] = useState<Array<{ row: number; reason: string }>>([]);
  const [importMode, setImportMode] = useState<'upsert' | 'replace'>('upsert');
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Settings
  const [newEventName, setNewEventName] = useState(eventName);
  const [adminPin, setAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setImportMessage(null);
    setImportError(null);
    setValidRows([]);
    setParseErrors([]);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/import/preview', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || 'Gagal membaca file.');
        return;
      }
      setValidRows(data.validRows || []);
      setParseErrors(data.errors || []);
    } catch {
      setImportError('Gagal mengunggah file ke server.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0) return;
    setConfirming(true);
    setImportError(null);
    setImportMessage(null);

    try {
      const res = await fetch('/api/import/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: validRows, mode: importMode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setImportError(data.error || 'Gagal menyimpan data peserta.');
        return;
      }
      setImportMessage(
        `Berhasil! ${data.inserted} peserta baru ditambahkan, ${data.updated} peserta diperbarui.`
      );
      setValidRows([]);
      setParseErrors([]);
    } catch {
      setImportError('Gagal menghubungi server.');
    } finally {
      setConfirming(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    setSettingsErr(null);

    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admin_pin: adminPin,
          event_name: newEventName,
          new_admin_pin: newAdminPin || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsErr(data.error || 'Gagal menyimpan pengaturan.');
        return;
      }
      onEventNameUpdated(data.event_name);
      setAdminPin('');
      setNewAdminPin('');
      setSettingsMsg('Pengaturan berhasil disimpan.');
    } catch {
      setSettingsErr('Gagal menghubungi server.');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Import Section */}
      <div className="space-y-6 lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Upload className="h-5 w-5 text-indigo-600" />
                Import Data Peserta (Excel / CSV)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Unggah daftar peserta sebelum meja racepack dibuka.
              </p>
            </div>
            <a
              href="/api/import/template"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
            >
              <Download className="h-3.5 w-3.5" />
              Download Template .xlsx
            </a>
          </div>

          <div className="mt-5">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
              <FileSpreadsheet className="mb-2 h-8 w-8 text-indigo-600" />
              <span className="text-sm font-bold text-slate-800">
                {uploading ? 'Membaca file...' : 'Klik untuk pilih file .xlsx atau .csv'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Kolom wajib: ticket_code, bib_number, full_name, nik_ktp, category, jersey_size
              </span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>

          {importError && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
              {importError}
            </div>
          )}

          {importMessage && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              {importMessage}
            </div>
          )}

          {parseErrors.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                {parseErrors.length} baris bermasalah (dilewati):
              </div>
              <ul className="mt-2 max-h-32 list-disc space-y-1 overflow-y-auto pl-5 text-xs text-amber-800">
                {parseErrors.slice(0, 20).map((err, i) => (
                  <li key={i}>
                    Baris {err.row}: {err.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {validRows.length > 0 && (
            <div className="mt-5 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">
                  Preview: {validRows.length} peserta siap di-import
                </span>
                <select
                  value={importMode}
                  onChange={(e) => setImportMode(e.target.value as 'upsert' | 'replace')}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                >
                  <option value="upsert">Tambah Baru & Update Data (Aman)</option>
                  <option value="replace">Hapus Semua Data Lama & Ganti Baru</option>
                </select>
              </div>

              <div className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-500">
                    <tr>
                      <th className="p-2">Kode Tiket</th>
                      <th className="p-2">BIB</th>
                      <th className="p-2">Nama</th>
                      <th className="p-2">NIK</th>
                      <th className="p-2">Kat</th>
                      <th className="p-2">Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {validRows.slice(0, 15).map((r) => (
                      <tr key={r.ticket_code}>
                        <td className="p-2 font-mono">{r.ticket_code}</td>
                        <td className="p-2 font-bold">{r.bib_number}</td>
                        <td className="p-2">{r.full_name}</td>
                        <td className="p-2 font-mono">{r.nik_ktp}</td>
                        <td className="p-2">{r.category}</td>
                        <td className="p-2 font-bold">{r.jersey_size}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                disabled={confirming}
                onClick={handleConfirmImport}
                className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {confirming ? 'Menyimpan ke Database...' : `Simpan ${validRows.length} Peserta ke Database`}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Export & Settings */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Download className="h-5 w-5 text-emerald-600" />
            Export Laporan Hasil RPC
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Unduh rekap seluruh peserta beserta status pengambilan, waktu, meja, panitia, dan data pengambil (jika diwakilkan).
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href="/api/export?format=xlsx"
              className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Export Excel (.xlsx)
            </a>
            <a
              href="/api/export?format=csv"
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              Export CSV (.csv)
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Settings className="h-5 w-5 text-slate-600" />
            Pengaturan Event & PIN Admin
          </h2>
          <form onSubmit={handleSaveSettings} className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Event</label>
              <input
                type="text"
                value={newEventName}
                onChange={(e) => setNewEventName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                PIN Admin Saat Ini (default: 1234) *
              </label>
              <input
                type="password"
                required
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                PIN Admin Baru (opsional, min 4 karakter)
              </label>
              <input
                type="password"
                value={newAdminPin}
                onChange={(e) => setNewAdminPin(e.target.value)}
                placeholder="Kosongkan jika tidak ingin ubah PIN"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            {settingsErr && <p className="text-xs font-semibold text-rose-600">{settingsErr}</p>}
            {settingsMsg && <p className="text-xs font-semibold text-emerald-600">{settingsMsg}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
            >
              Simpan Pengaturan
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
