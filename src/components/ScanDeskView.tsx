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
import type { Participant, SearchResult } from '../types';
import { apiFetch, postJson } from '../utils/api';
import { focusForScanner, showResultOnMobile } from '../utils/device';
import { playBeep } from '../utils/sound';
import { QrCameraScanner } from './QrCameraScanner';

interface ScanDeskViewProps {
  isAdmin: boolean;
  deskName: string;
  officerName: string;
  onOpenDeskModal: () => void;
}

export function ScanDeskView({ isAdmin, deskName, officerName, onOpenDeskModal }: ScanDeskViewProps) {
  const [scanInput, setScanInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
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

  // Langkah kedua: menunggu tiket yang sama di-scan ulang. Status belum berubah.
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const cameraDeclined = useRef(false);
  const submittingRef = useRef(false);

  // Undo modal
  const [undoModalOpen, setUndoModalOpen] = useState(false);
  const [undoPassword, setUndoPassword] = useState('');
  const [undoReason, setUndoReason] = useState('');
  const [undoError, setUndoError] = useState<string | null>(null);

  const scanInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    focusForScanner(scanInputRef.current);
  }, []);

  // Peserta atau pesan baru: pastikan langsung terlihat di HP.
  useEffect(() => {
    if (activeParticipant || lookupError || actionSuccess) showResultOnMobile();
  }, [activeParticipant, lookupError, actionSuccess]);

  const handleNext = () => {
    setActiveParticipant(null);
    setLookupError(null);
    setActionSuccess(null);
    setSearchQuery('');
    resetForm();
    focusForScanner(scanInputRef.current);
  };

  const resetForm = useCallback(() => {
    setValidating(false);
    setValidationError(null);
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
        const res = await apiFetch(`/api/participants/lookup?code=${encodeURIComponent(code)}`);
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
        setLookupError('Gagal terhubung ke server.');
      }
    },
    [resetForm]
  );

  // Hasil pencarian hanya ringkasan; data lengkap diambil saat peserta dipilih.
  const openParticipant = async (id: number) => {
    setLookupError(null);
    setActionSuccess(null);
    resetForm();
    try {
      const res = await apiFetch(`/api/participants/${id}`);
      const data = await res.json();
      if (!res.ok) {
        playBeep('warning');
        setActiveParticipant(null);
        setLookupError(data.error || 'Gagal memuat peserta.');
        return;
      }
      setActiveParticipant(data.participant);
      playBeep(data.participant.status === 'PENDING' ? 'found' : 'warning');
    } catch {
      playBeep('warning');
      setLookupError('Gagal terhubung ke server.');
    }
  };

  const handleScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    handleScan(scanInput);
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
        const res = await postJson('/api/participants/search', { q });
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

  /** Tombol "sudah diberikan": belum mencatat apa pun, hanya membuka scan ulang. */
  const startValidation = () => {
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

    setLookupError(null);
    setActionSuccess(null);
    setValidationError(null);
    setValidating(true);
    if (!cameraDeclined.current) setCameraOpen(true);
    showResultOnMobile();
    focusForScanner(scanInputRef.current);
  };

  const handleCollect = async (rawCode: string) => {
    const code = rawCode.trim();
    if (!activeParticipant || !code || submittingRef.current) return;
    const isProxy = handoverMode === 'proxy';

    submittingRef.current = true;
    setSubmitting(true);
    setValidationError(null);

    try {
      const res = await postJson(`/api/participants/${activeParticipant.id}/collect`, {
        scan_code: code,
        desk_name: deskName,
        officer_name: officerName,
        is_proxy: isProxy,
        proxy_name: proxyName,
        proxy_nik: proxyNik,
        proxy_notes: proxyNotes,
      });
      const data = await res.json();

      if (!res.ok) {
        playBeep('warning');
        if (data.participant) {
          // Keburu diambil di meja lain
          setActiveParticipant(data.participant);
          setLookupError(data.error);
          resetForm();
          return;
        }
        setValidationError(data.error || 'Gagal mencatat penyerahan.');
        return;
      }

      playBeep('success');
      setActiveParticipant(data.participant);
      setActionSuccess(
        `Racepack BIB ${data.participant.bib_number} (${data.participant.full_name}) checkout berhasil. Status: SUDAH DIAMBIL.`
      );
      resetForm();
      setTimeout(() => {
        focusForScanner(scanInputRef.current);
      }, 100);
    } catch {
      playBeep('warning');
      setValidationError('Gagal menghubungi server. Status belum berubah, scan ulang tiketnya.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleScan = (code: string) => {
    if (validating) handleCollect(code);
    else lookupCode(code);
  };

  const handleUndo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeParticipant) return;
    setUndoError(null);

    try {
      const res = await postJson(`/api/participants/${activeParticipant.id}/undo`, {
        admin_password: undoPassword,
        desk_name: deskName,
        officer_name: officerName,
        reason: undoReason,
      });
      const data = await res.json();
      if (!res.ok) {
        setUndoError(data.error || 'Gagal membatalkan status.');
        return;
      }
      setActiveParticipant(data.participant);
      setUndoModalOpen(false);
      setUndoPassword('');
      setUndoReason('');
      setActionSuccess('Status pengambilan berhasil dibatalkan kembali ke BELUM DIAMBIL.');
    } catch {
      setUndoError('Gagal menghubungi server.');
    }
  };

  // Penyerahan yang baru dicatat di layar ini bukan klaim ganda.
  const justCollected = Boolean(actionSuccess) && activeParticipant?.status !== 'PENDING';
  // Di HP tombol utama menempel di atas menu bawah; saat mengisi form wakil ikut alur biasa
  // supaya tidak menutupi kolom isian ketika keyboard terbuka.
  const fixedBar =
    'fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-slate-200 bg-white p-3 sm:static sm:border-0 sm:bg-transparent sm:p-0';

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
      {/* Left Column: Scanner & Manual Search */}
      <div
        className={`space-y-4 lg:order-none lg:col-span-5 lg:space-y-5 ${validating ? 'order-first' : ''}`}
      >
        {/* QR Scan Box */}
        <div
          className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${
            validating ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <QrCode className="h-5 w-5 text-indigo-600" />
              {validating ? 'Scan Ulang untuk Checkout' : 'Scan QR Tiket'}
            </h2>
            <button
              type="button"
              onClick={() => {
                cameraDeclined.current = cameraOpen;
                setCameraOpen(!cameraOpen);
              }}
              className={`inline-flex items-center gap-1.5 min-h-11 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                cameraOpen
                  ? 'bg-slate-800 text-white'
                  : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <Camera className="h-4 w-4" />
              {cameraOpen ? 'Tutup Kamera' : 'Pakai Kamera'}
            </button>
          </div>

          {validating && activeParticipant && (
            <div className="mb-3 text-sm text-amber-950">
              <p>
                Scan lagi tiket <strong>{activeParticipant.full_name}</strong> (BIB{' '}
                <strong>{activeParticipant.bib_number}</strong>). Status baru berubah setelah
                tiketnya cocok. Kalau tidak terbaca, jauhkan tiket sebentar lalu dekatkan lagi.
              </p>
              {validationError && (
                <p role="alert" className="mt-2 rounded-xl bg-rose-600 px-3 py-2.5 font-bold text-white">
                  {validationError}
                </p>
              )}
            </div>
          )}

          <form onSubmit={handleScanSubmit} className="flex gap-2">
            <input
              ref={scanInputRef}
              type="text"
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder={validating ? 'Kode tiket atau No. BIB' : 'Scan atau ketik kode tiket'}
              aria-label="Kode tiket"
              autoComplete="off"
              autoCapitalize="characters"
              enterKeyHint="search"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              disabled={submitting}
              className="shrink-0 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[0.98]"
            >
              {validating ? 'Validasi' : 'Cari'}
            </button>
          </form>
          <p className="mt-2 hidden text-xs text-slate-500 lg:block">
            Tip: Jika memakai Barcode/QR Scanner USB atau Bluetooth, cukup arahkan ke QR tiket—kode otomatis masuk dan dicari.
          </p>
        </div>

        {/* Camera View */}
        {cameraOpen && (
          <QrCameraScanner
            onScan={handleScan}
            repeatMs={validating ? 1000 : 3000}
            onClose={() => {
              cameraDeclined.current = true;
              setCameraOpen(false);
            }}
          />
        )}

        {validating && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setValidating(false);
              setValidationError(null);
            }}
            className="min-h-12 w-full rounded-xl border border-slate-300 bg-white text-base font-bold text-slate-700"
          >
            Kembali, Belum Diserahkan
          </button>
        )}

        {/* Manual Search */}
        <div className={`${validating ? 'hidden' : ''} rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5`}>
          <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-800">
            <Search className="h-5 w-5 text-slate-600" />
            Pencarian Manual (Jika QR Rusak)
          </h2>
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Nama, BIB, NIK, atau No. HP"
              aria-label="Cari peserta"
              autoComplete="off"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                aria-label="Hapus pencarian"
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-400 hover:text-slate-600"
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
                  onClick={() => openParticipant(p.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-indigo-50/60"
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
      <div
        className={`lg:order-none lg:block lg:col-span-7 ${
          activeParticipant || lookupError || actionSuccess ? 'order-first' : 'hidden'
        }`}
      >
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
              <div className="flex items-center justify-between gap-2 bg-emerald-600 px-4 py-3 sm:px-6 sm:py-4 text-white">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-6 w-6 shrink-0" />
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wider text-emerald-100">
                      Status Tiket
                    </div>
                    <div className="text-base font-extrabold leading-tight sm:text-lg">
                      BELUM DIAMBIL — {validating ? 'MENUNGGU SCAN ULANG' : 'SILAKAN VERIFIKASI KTP'}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-white/20 px-3 py-1 font-mono text-xs font-semibold">
                  {activeParticipant.ticket_code}
                </span>
              </div>
            ) : (
              <div className={`${justCollected ? 'bg-emerald-600' : 'bg-rose-600'} px-4 py-3 sm:px-6 sm:py-4 text-white`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {justCollected ? (
                      <CheckCircle2 className="h-7 w-7 shrink-0" />
                    ) : (
                      <AlertOctagon className="h-7 w-7 shrink-0" />
                    )}
                    <div>
                      <div className="text-xs font-medium uppercase tracking-wider text-white/90">
                        {justCollected ? 'Baru Saja Dicatat' : 'Peringatan Double-Claim'}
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
                    className="inline-flex items-center gap-1.5 min-h-11 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Batalkan Status (Admin)
                  </button>
                </div>
                <div className="mt-3 rounded-xl bg-black/20 px-4 py-2.5 text-xs text-white space-y-1">
                  <div>
                    <strong>Waktu:</strong> {activeParticipant.collected_at} · <strong>Meja:</strong>{' '}
                    {activeParticipant.desk_name} · <strong>Panitia:</strong> {activeParticipant.officer_name}
                  </div>
                  <div>
                    <strong>Checkout:</strong>{' '}
                    {activeParticipant.checked_out_at
                      ? `${activeParticipant.checked_out_at} · ${activeParticipant.checkout_desk} · ${activeParticipant.checkout_officer}`
                      : 'Belum'}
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
            <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50 p-3 sm:gap-3 sm:p-5">
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center sm:p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Nomor BIB
                </div>
                <div className="mt-1 text-2xl font-black text-indigo-700 sm:text-3xl">
                  {activeParticipant.bib_number}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center sm:p-3.5">
                <div className="flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Tag className="h-3 w-3" /> Kategori
                </div>
                <div className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">
                  {activeParticipant.category}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-center sm:p-3.5">
                <div className="flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Shirt className="h-3 w-3" /> Jersey
                </div>
                <div
                  className={`mt-1 whitespace-nowrap font-black text-amber-600 sm:text-3xl ${
                    activeParticipant.jersey_size.length > 4 ? 'text-lg' : 'text-2xl'
                  }`}
                >
                  {activeParticipant.jersey_size}
                </div>
              </div>
            </div>

            {/* Identity Details for KTP Verification */}
            <div className="p-3 sm:p-6">
              <div className="grid grid-cols-1 gap-2 sm:gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 sm:p-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    Nama Sesuai Registrasi
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900">
                    {activeParticipant.full_name}
                  </div>
                </div>
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 sm:p-4">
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
              {activeParticipant.status === 'PENDING' && !validating && (
                <div className="mt-4 border-t border-slate-100 pt-4 sm:mt-6 sm:pt-5">
                  <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setHandoverMode('self')}
                      className={`flex items-center justify-center gap-2 min-h-11 rounded-lg py-2.5 text-sm font-bold transition ${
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
                      className={`flex items-center justify-center gap-2 min-h-11 rounded-lg py-2.5 text-sm font-bold transition ${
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

                  <div className={handoverMode === 'self' ? fixedBar : ''}>
                  <button
                    type="button"
                    onClick={startValidation}
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-6 py-4 text-base font-extrabold text-white shadow-md transition active:scale-[0.99] disabled:opacity-60 ${
                      handoverMode === 'proxy'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    <CheckCircle2 className="h-5 w-5" />
                    {handoverMode === 'proxy'
                      ? 'Diberikan ke Wakil, Scan Ulang'
                      : 'Sudah Diberikan, Scan Ulang'}
                  </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Di HP hasil menutupi kotak scan, jadi beri jalan cepat ke peserta berikutnya. */}
        <div className={`${validating ? 'hidden' : ''} mt-3 lg:hidden ${activeParticipant?.status === 'PENDING' ? '' : fixedBar}`}>
        <button
          type="button"
          onClick={handleNext}
          className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-xl text-base font-bold lg:hidden ${
            activeParticipant?.status === 'PENDING'
              ? 'border border-slate-300 bg-white text-slate-700'
              : 'bg-indigo-600 text-white'
          }`}
        >
          <QrCode className="h-5 w-5" />
          {activeParticipant?.status === 'PENDING' ? 'Batal, Scan Peserta Lain' : 'Scan Peserta Berikutnya'}
        </button>
        </div>
        {/* Ruang agar isi terakhir tidak tertutup tombol yang menempel */}
        {handoverMode === 'self' && <div className="h-20 sm:hidden" />}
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
              {!isAdmin && <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Kata Sandi Admin
                </label>
                <input
                  type="password"
                  required
                  value={undoPassword}
                  onChange={(e) => setUndoPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>}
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
