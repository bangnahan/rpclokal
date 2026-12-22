import { useEffect, useState } from 'react';
import { ShieldCheck, Wifi, X } from 'lucide-react';
import type { NetworkEndpoint } from '../types';
import { apiFetch } from '../utils/api';

interface NetworkModalProps {
  open: boolean;
  onClose: () => void;
}

export function NetworkModal({ open, onClose }: NetworkModalProps) {
  const [endpoints, setEndpoints] = useState<NetworkEndpoint[]>([]);
  const [publicLink, setPublicLink] = useState<{ url: string; qr: string } | null>(null);
  const [httpsEnabled, setHttpsEnabled] = useState(false);

  useEffect(() => {
    if (!open) return;
    apiFetch('/api/network-info')
      .then((r) => r.json())
      .then((data) => {
        setPublicLink(data.publicUrl ? { url: data.publicUrl, qr: data.publicQrDataUrl } : null);
        setEndpoints(data.endpoints || []);
        setHttpsEnabled(Boolean(data.httpsEnabled));
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Hubungkan Perangkat Lain</h3>
              <p className="text-xs text-slate-500">
                {publicLink
                  ? 'Scan QR Code ini dari HP atau buka alamatnya di laptop lain, lalu masuk dengan kata sandi panitia.'
                  : 'Scan QR Code di bawah ini dari HP atau buka URL di laptop meja lain yang terhubung ke Wi-Fi yang sama.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {httpsEnabled && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            <div>
              <strong>Gunakan link HTTPS jika HP panitia akan memakai kamera untuk scan QR.</strong>{' '}
              Saat pertama kali dibuka di HP, jika muncul peringatan sertifikat lokal (<em>"Your connection is not private"</em>), pilih <strong>Advanced → Proceed</strong>.
            </div>
          </div>
        )}

        <div className="mt-5 space-y-4">
          {publicLink ? (
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <img src={publicLink.qr} alt="QR alamat aplikasi" className="h-44 w-44" />
              <code className="mt-2 break-all text-sm font-bold text-slate-800">{publicLink.url}</code>
            </div>
          ) : endpoints.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
              Tidak ada IP jaringan Wi-Fi/LAN terdeteksi. Pastikan laptop ini terhubung ke Wi-Fi Access Point.
            </p>
          ) : (
            endpoints.map((ep) => (
              <div key={ep.ip} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Interface: {ep.label} ({ep.ip})
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {httpsEnabled && (
                    <div className="flex flex-col items-center rounded-xl border border-emerald-200 bg-white p-4 text-center">
                      <span className="mb-2 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                        HTTPS (Wajib untuk Kamera HP)
                      </span>
                      <img src={ep.httpsQrDataUrl} alt="HTTPS QR" className="h-36 w-36" />
                      <code className="mt-2 break-all text-xs font-bold text-slate-800">
                        {ep.httpsUrl}
                      </code>
                    </div>
                  )}
                  <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4 text-center">
                    <span className="mb-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                      HTTP (Laptop + Scanner USB)
                    </span>
                    <img src={ep.httpQrDataUrl} alt="HTTP QR" className="h-36 w-36" />
                    <code className="mt-2 break-all text-xs font-bold text-slate-800">
                      {ep.httpUrl}
                    </code>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
