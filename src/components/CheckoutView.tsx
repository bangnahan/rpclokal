import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertOctagon, Camera, CheckCircle2, PackageCheck } from 'lucide-react';
import type { CheckoutParticipant } from '../types';
import { postJson } from '../utils/api';
import { focusForScanner, showResultOnMobile } from '../utils/device';
import { playBeep } from '../utils/sound';
import { QrCameraScanner } from './QrCameraScanner';

interface CheckoutViewProps {
  deskName: string;
  officerName: string;
  onOpenDeskModal: () => void;
}

interface ScanResult {
  key: number;
  code: string;
  ok: boolean;
  title: string;
  message: string;
  participant?: CheckoutParticipant;
}

const TITLES: Record<string, string> = {
  NOT_COLLECTED: 'BELUM DISERAHKAN',
  ALREADY_CHECKED_OUT: 'SUDAH CHECKOUT',
  NOT_FOUND: 'TIDAK DITEMUKAN',
};

export function CheckoutView({ deskName, officerName, onOpenDeskModal }: CheckoutViewProps) {
  const [input, setInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextKey = useRef(1);

  useEffect(() => {
    focusForScanner(inputRef.current);
  }, []);

  const checkout = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      if (!deskName || !officerName) {
        onOpenDeskModal();
        return;
      }

      const key = nextKey.current++;
      let result: ScanResult;
      try {
        const res = await postJson('/api/checkout', {
          code,
          desk_name: deskName,
          officer_name: officerName,
        });
        const data = await res.json();
        result = {
          key,
          code,
          ok: res.ok,
          title: res.ok ? 'CHECKOUT BERHASIL' : (TITLES[data.code] ?? 'GAGAL'),
          message: res.ok ? 'Cocokkan BIB dan jersey yang dibawa peserta.' : data.error,
          participant: data.participant,
        };
      } catch {
        result = {
          key,
          code,
          ok: false,
          title: 'GAGAL TERHUBUNG',
          message: 'Server tidak merespons. Periksa internet lalu scan ulang.',
        };
      }
      playBeep(result.ok ? 'success' : 'warning');
      showResultOnMobile();
      setResults((prev) => [result, ...prev].sort((a, b) => b.key - a.key).slice(0, 10));
    },
    [deskName, officerName, onOpenDeskModal]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    checkout(input);
    setInput('');
    focusForScanner(inputRef.current);
  };

  const latest = results[0];
  const p = latest?.participant;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
      <div className="space-y-4 lg:col-span-5 lg:space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
              <PackageCheck className="h-5 w-5 text-indigo-600" />
              Scan Checkout
            </h2>
            <button
              type="button"
              onClick={() => setCameraOpen((v) => !v)}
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
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              aria-label="Kode tiket atau nomor BIB"
              autoComplete="off"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Kode tiket atau No. BIB"
              autoCapitalize="characters"
              enterKeyHint="go"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Checkout
            </button>
          </form>
          <p className="mt-2 text-xs text-slate-500">
            Scan setelah peserta menerima racepack. Checkout langsung tercatat tanpa menekan tombol lain.
          </p>
        </div>

        {cameraOpen && (
          <QrCameraScanner onScan={checkout} onClose={() => setCameraOpen(false)} />
        )}
      </div>

      {/* Di HP: hasil terbaru, kotak scan, lalu riwayat */}
      <div className="contents lg:col-span-7 lg:block lg:space-y-4">
        {!latest ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
            <PackageCheck className="mb-3 h-10 w-10 text-indigo-600" />
            <h3 className="text-lg font-bold text-slate-800">Siap Checkout</h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Hijau berarti peserta boleh keluar. Merah berarti perlu dicek dulu.
            </p>
          </div>
        ) : (
          <div
            role="status"
            className={`order-first rounded-2xl p-4 text-white sm:p-6 shadow-sm ${latest.ok ? 'bg-emerald-600' : 'bg-rose-600'}`}
          >
            <div className="flex items-center gap-3">
              {latest.ok ? (
                <CheckCircle2 className="h-9 w-9 shrink-0" />
              ) : (
                <AlertOctagon className="h-9 w-9 shrink-0" />
              )}
              <div>
                <div className="text-2xl font-black">{latest.title}</div>
                <div className="text-sm font-medium">{latest.message}</div>
              </div>
            </div>
            {p && (
              <>
                <div className="mt-3 text-xl sm:mt-5 font-extrabold">{p.full_name}</div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-slate-900 sm:gap-3">
                  {[
                    ['BIB', p.bib_number],
                    ['Kategori', p.category],
                    ['Jersey', p.jersey_size],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-white p-2 sm:p-3">
                      <div className="text-[11px] font-semibold uppercase text-slate-500">{label}</div>
                      <div className="text-2xl font-black">{value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-0.5 text-xs">
                  {p.collected_at && (
                    <div>
                      Diserahkan: {p.collected_at} di {p.desk_name}
                      {p.proxy_name ? ` kepada wakil ${p.proxy_name}` : ''}
                    </div>
                  )}
                  {p.checked_out_at && (
                    <div>
                      Checkout: {p.checked_out_at} di {p.checkout_desk}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {results.length > 1 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-2 text-sm font-bold text-slate-800">Scan Sebelumnya</h3>
            <ul className="divide-y divide-slate-100 text-xs">
              {results.slice(1).map((r) => (
                <li key={r.key} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-slate-700">
                    {r.participant ? `[${r.participant.bib_number}] ${r.participant.full_name}` : r.code}
                  </span>
                  <span className={`font-bold ${r.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {r.title}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
