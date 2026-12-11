import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  CreditCard,
  QrCode,
  RotateCcw,
  Search,
  Shirt,
  Tag,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Participant } from '../types';
import { playBeep } from '../utils/sound';
import { QrCameraScanner } from './QrCameraScanner';

interface ScanDeskViewProps {
  deskName: string;
  officerName: string;
  onOpenDeskModal: () => void;
}

export function ScanDeskView({ deskName, officerName, onOpenDeskModal }: ScanDeskViewProps) {
  const [scanInput, setScanInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Participant[]>([]);
  const [searching, setSearching] = useState(false);

  const [activeParticipant, setActiveParticipant] = useState<Participant | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Proxy pickup form
  const [handoverMode, setHandoverMode] = useState<'self' | 'proxy'>('self');
  const [proxyName, setProxyName] = useState('');
  const [proxyNik, setProxyNik] = useState('');
  const [proxyNotes, setProxyNotes] = useState('');

  // Undo modal
  const [undoModalOpen, setUndoModalOpen] = useState(false);
  const [undoPin, setUndoPin] = useState('');
  const [undoReason, setUndoReason] = useState('');
  const [undoError, setUndoError] = useState<string | null>(null);

  const scanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scanInputRef.current?.focus();
  }, []);

  const resetForm = useCallback(() => {
    setHandoverMode('self');
    setProxyName('');
    setProxyNik('');
    setProxyNotes('');
  }, []);

  const lookupCode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;

      setLookupError(null);
      setActionSuccess(null);
      resetForm();

      try {
        const res = await fetch(`/api/participants/lookup?code=${encodeURIComponent(code)}`);
        const data = await res.json();
        if (!res.ok) {
          playBeep('warning');
          setActiveParticipant(null);
          setLookupError(data.error || `Tiket "${code}" tidak ditemukan.`);
          return;
        }
        const p: Participant = data.participant;
        setActiveParticipant(p);
        if (p.status === 'PENDING') {
          playBeep('found');
        } else {
          playBeep('warning');
        }
      } catch {
        playBeep('warning');
        setLookupError('Gagal terhubung ke server lokal.');
      }
    },
    [resetForm]
  );

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    lookupCode(scanInput);
    setScanInput('');
  };

  // Manual search with small debounce
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/participants/search?q=${encodeURIComponent(q)}&limit=15`);
        const data = await res.json();
        if (res.ok) {
          setSearchResults(data.participants || []);
        }
      } finally {
        setSearching(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleCollect = async () => {
    if (!activeParticipant) return;
    if (!deskName.trim() || !officerName.trim()) {
      onOpenDeskModal();
      return;
    }

    const isProxy = handoverMode === 'proxy';
    if (isProxy && !proxyName.trim()) {
      setLookupError('Nama pengambil (wakil) wajib diisi.');
      return;
    }

    setSubmitting(true);
    setLookupError(null);
    setActionSuccess(null);

    try {
      const res = await fetch(`/api/participants/${activeParticipant.id}/collect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          desk_name: deskName,
          officer_name: officerName,
          is_proxy: isProxy,
          proxy_name: proxyName,
          proxy_nik: proxyNik,
          proxy_notes: proxyNotes,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        playBeep('warning');
        if (data.participant) {
          setActiveParticipant(data.participant);
        }
        setLookupError(data.error || 'Gagal mencatat penyerahan.');
        return;
      }

      playBeep('success');
      setActiveParticipant(data.participant);
      setActionSuccess(
        `Racepack BIB ${data.participant.bib_number} (${data.participant.full_name}) berhasil dicatat SUDAH DIBERIKAN.`
      );
      resetForm();
      setTimeout(() => {
        scanInputRef.current?.focus();
      }, 100);
    } catch {
      playBeep('warning');
      setLookupError('Gagal menghubungi server lokal.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUndo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeParticipant) return;
    setUndoError(null);

    try {
      const res = await fetch(`/api/participants/${activeParticipant.id}/undo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          admin_pin: undoPin,
          desk_name: deskName,
          officer_name: officerName,
          reason: undoReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUndoError(data.error || 'Gagal membatalkan status.');
        return;
      }
      setActiveParticipant(data.participant);
      setUndoModalOpen(false);
      setUndoPin('');
      setUndoReason('');
      setActionSuccess('Status pengambilan berhasil dibatalkan kembali ke BELUM DIAMBIL.');
    } catch {
      setUndoError('Gagal menghubungi server.');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Column: Scanner & Manual Search */}
      <div className="space-y-5 lg:col-span-5">
        {/* QR Scan Box */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <QrCode className="h-5 w-5 text-indigo-600" />
              Scan QR Tiket
            </h2>
            <button
              type="button"
              onClick={() => setCameraOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                cameraOpen
                  ? 'bg-slate-800 text-white'
                  : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <Camera className="h-4 w-4" />
              {cameraOpen ? 'Tutup Kamera' : 'Pakai Kamera'}
            </button>
          </div>

          <form onSubmit={handleScanSubmit} className="flex gap-2">
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan QR pakai scanner USB atau ketik kode tiket..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98]"
            >
              Cari
            </button>
          </form>
          <p className="mt-2 text-xs text-slate-500">
            Tip: Jika memakai Barcode/QR Scanner USB atau Bluetooth, cukup arahkan ke QR tiket—kode otomatis masuk dan dicari.
          </p>
        </div>

        {/* Camera View */}
        {cameraOpen && (
          <QrCameraScanner
            onScan={(code) => {
              lookupCode(code);
            }}
            onClose={() => setCameraOpen(false)}
          />
        )}

        {/* Manual Search */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-800">
            <Search className="h-5 w-5 text-slate-600" />
            Pencarian Manual (Jika QR Rusak)
          </h2>
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari Nama, No. BIB, NIK KTP, atau No. HP..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {searching && <p className="mt-3 text-xs text-slate-500">Mencari peserta...</p>}

          {!searching && searchQuery.trim() && searchResults.length === 0 && (
            <p className="mt-3 text-xs text-slate-500">Tidak ada peserta yang cocok.</p>
          )}

          {searchResults.length > 0 && (
            <div className="mt-3 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {searchResults.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setActiveParticipant(p);
                    setLookupError(null);
                    setActionSuccess(null);
                    resetForm();
                    playBeep(p.status === 'PENDING' ? 'found' : 'warning');
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left hover:bg-indigo-50/60"
                >
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{p.full_name}</div>
                    <div className="text-xs text-slate-500">
                      BIB {p.bib_number} · {p.category} · Size {p.jersey_size} · NIK {p.nik_ktp}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      p.status === 'PENDING'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {p.status === 'PENDING' ? 'Belum' : 'Sudah'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Participant Verification & Handover */}
      <div className="lg:col-span-7">
        {lookupError && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-rose-900">
            <AlertOctagon className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
            <div className="text-sm font-medium">{lookupError}</div>
          </div>
        )}

        {actionSuccess && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
            <div className="text-sm font-semibold">{actionSuccess}</div>
          </div>
        )}

        {!activeParticipant ? (
          <div className="flex min-h-[380px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
            <div className="mb-3 rounded-full bg-indigo-50 p-4 text-indigo-600">
              <QrCode className="h-10 w-10" />
            </div>
            <h3 className="text-lg font-bold text-slate-800">Siap Melayani Peserta</h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Scan QR Code tiket peserta atau cari manual di sebelah kiri, lalu cocokkan data dengan KTP fisik sebelum menyerahkan racepack.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {/* Status Banner */}
            {activeParticipant.status === 'PENDING' ? (
              <div className="flex items-center justify-between bg-emerald-600 px-6 py-4 text-white">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-6 w-6" />
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wider text-emerald-100">
                      Status Tiket
                    </div>
                    <div className="text-lg font-extrabold">BELUM DIAMBIL — SILAKAN VERIFIKASI KTP</div>
                  </div>
                </div>
                <span className="rounded-lg bg-white/20 px-3 py-1 font-mono text-xs font-semibold">
                  {activeParticipant.ticket_code}
                </span>
              </div>
            ) : (
              <div className="bg-rose-600 px-6 py-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <AlertOctagon className="h-7 w-7" />
                    <div>
                      <div className="text-xs font-medium uppercase tracking-wider text-rose-100">
                        Peringatan Double-Claim
                      </div>
                      <div className="text-lg font-extrabold">
                        SUDAH DIAMBIL{' '}
                        {activeParticipant.status === 'COLLECTED_PROXY' ? '(DIWAKILKAN)' : '(SENDIRI)'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUndoModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Batalkan Status (Admin)
                  </button>
                </div>
                <div className="mt-3 rounded-xl bg-rose-700/70 px-4 py-2.5 text-xs text-rose-50 space-y-1">
                  <div>
                    <strong>Waktu:</strong> {activeParticipant.collected_at} · <strong>Meja:</strong>{' '}
                    {activeParticipant.desk_name} · <strong>Panitia:</strong> {activeParticipant.officer_name}
                  </div>
                  {activeParticipant.status === 'COLLECTED_PROXY' && (
                    <div>
                      <strong>Diambil oleh wakil:</strong> {activeParticipant.proxy_name} (NIK/HP:{' '}
                      {activeParticipant.proxy_nik || '-'})
                      {activeParticipant.proxy_notes ? ` — ${activeParticipant.proxy_notes}` : ''}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Racepack Highlight Badges */}
            <div className="grid grid-cols-3 gap-3 border-b border-slate-100 bg-slate-50 p-5">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Nomor BIB
                </div>
                <div className="mt-1 text-2xl font-black text-indigo-700 sm:text-3xl">
                  {activeParticipant.bib_number}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Tag className="h-3 w-3" /> Kategori
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">
                  {activeParticipant.category}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Shirt className="h-3 w-3" /> Jersey
                </div>
                <div className="mt-1 text-2xl font-black text-amber-600 sm:text-3xl">
                  {activeParticipant.jersey_size}
                </div>
              </div>
            </div>

            {/* Identity Details for KTP Verification */}
            <div className="p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Nama Sesuai Registrasi
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900">
                    {activeParticipant.full_name}
                  </div>
                </div>
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    <CreditCard className="h-3.5 w-3.5" /> NIK KTP (Cocokkan dengan KTP)
                  </div>
                  <div className="mt-1 font-mono text-xl font-extrabold tracking-wide text-slate-900">
                    {activeParticipant.nik_ktp}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-600 sm:grid-cols-3">
                <div>
                  <span className="block text-xs text-slate-400">Jenis Kelamin</span>
                  <span className="font-medium text-slate-800">{activeParticipant.gender || '-'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-400">No. HP</span>
                  <span className="font-medium text-slate-800">{activeParticipant.phone || '-'}</span>
                </div>
                <div>
                  <span className="block text-xs text-slate-400">Komunitas</span>
                  <span className="font-medium text-slate-800">{activeParticipant.community || '-'}</span>
                </div>
              </div>

              {activeParticipant.notes && (
                <div className="mt-4 rounded-xl bg-amber-50 px-4 py-2.5 text-xs text-amber-900 border border-amber-200">
                  <strong>Catatan Peserta:</strong> {activeParticipant.notes}
                </div>
              )}

              {/* Handover Action Section */}
              {activeParticipant.status === 'PENDING' && (
                <div className="mt-6 border-t border-slate-100 pt-5">
                  <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setHandoverMode('self')}
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                        handoverMode === 'self'
                          ? 'bg-white text-emerald-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <UserCheck className="h-4 w-4" />
                      Diambil Sendiri
                    </button>
                    <button
                      type="button"
                      onClick={() => setHandoverMode('proxy')}
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
                        handoverMode === 'proxy'
                          ? 'bg-white text-amber-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Users className="h-4 w-4" />
                      Diwakilkan (Titip)
                    </button>
                  </div>

                  {handoverMode === 'proxy' && (
                    <div className="mb-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            Nama Pengambil (Sesuai KTP Wakil) *
                          </label>
                          <input
                            type="text"
                            value={proxyName}
                            onChange={(e) => setProxyName(e.target.value)}
                            placeholder="Contoh: Budi Santoso"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-700">
                            NIK / No. HP Pengambil
                          </label>
                          <input
                            type="text"
                            value={proxyNik}
                            onChange={(e) => setProxyNik(e.target.value)}
                            placeholder="NIK atau No. WA pengambil"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Keterangan (misal: Surat kuasa / foto KTP peserta)
                        </label>
                        <input
                          type="text"
                          value={proxyNotes}
                          onChange={(e) => setProxyNotes(e.target.value)}
                          placeholder="Opsional..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCollect}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-6 py-4 text-base font-extrabold text-white shadow-md transition active:scale-[0.99] disabled:opacity-60 ${
                      handoverMode === 'proxy'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    {submitting
                      ? 'Menyimpan...'
                      : handoverMode === 'proxy'
                        ? 'Sudah Diberikan ke Wakil'
                        : 'Sudah Diberikan (Serahkan Racepack)'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Undo Modal */}
      {undoModalOpen && activeParticipant && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Batalkan Status Pengambilan</h3>
            <p className="mt-1 text-xs text-slate-500">
              Khusus Admin/Koordinator. Status BIB <strong>{activeParticipant.bib_number}</strong> akan
              dikembalikan ke <strong>BELUM DIAMBIL</strong>.
            </p>
            <form onSubmit={handleUndo} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  PIN Admin (default: 1234)
                </label>
                <input
                  type="password"
                  required
                  value={undoPin}
                  onChange={(e) => setUndoPin(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Alasan Pembatalan *
                </label>
                <input
                  type="text"
                  required
                  value={undoReason}
                  onChange={(e) => setUndoReason(e.target.value)}
                  placeholder="Contoh: Salah pencet tombol selesai"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              {undoError && <p className="text-xs font-semibold text-rose-600">{undoError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setUndoModalOpen(false);
                    setUndoError(null);
                  }}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
                >
                  Konfirmasi Batalkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
