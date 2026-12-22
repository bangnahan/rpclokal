import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { CameraOff, AlertTriangle } from 'lucide-react';

interface QrCameraScannerProps {
  onScan: (code: string) => void;
  /** Tiket yang masih terlihat terbaca berulang; baru dihitung lagi setelah hilang selama ini. */
  repeatMs?: number;
  onClose: () => void;
}

export function QrCameraScanner({ onScan, repeatMs = 3000, onClose }: QrCameraScannerProps) {
  const containerId = 'rpc-qr-reader';
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });
  // Lewat ref supaya kamera tidak dimatikan-nyalakan saat langkah berganti.
  const latest = useRef({ onScan, repeatMs });
  latest.current = { onScan, repeatMs };
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!window.isSecureContext) {
      setError(
        'Akses kamera diblokir browser karena halaman dibuka melalui HTTP non-localhost. Buka alamat HTTPS (lihat tombol "Koneksi") agar kamera HP/laptop bisa digunakan, atau gunakan Barcode/QR Scanner USB.'
      );
      return;
    }

    let cancelled = false;
    const html5Qr = new Html5Qrcode(containerId);
    scannerRef.current = html5Qr;

    html5Qr
      .start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          const code = decodedText.trim();
          const now = Date.now();
          if (!code) return;
          const repeated =
            code === lastScanRef.current.code && now - lastScanRef.current.time < latest.current.repeatMs;
          lastScanRef.current = { code, time: now };
          if (!repeated) latest.current.onScan(code);
        },
        () => {
          // Ignore per-frame decode misses
        }
      )
      .catch((err) => {
        if (!cancelled) {
          setError(`Gagal membuka kamera: ${String(err)}. Pastikan izin kamera diberikan.`);
        }
      });

    return () => {
      cancelled = true;
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
      scannerRef.current = null;
    };
  }, []);

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-900 p-3 text-white shadow-lg sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-semibold tracking-wide text-slate-200">
          Kamera QR Scanner
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center min-h-11 gap-1.5 rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-600"
        >
          <CameraOff className="h-3.5 w-3.5" />
          Tutup Kamera
        </button>
      </div>

      {error ? (
        <div className="flex items-start gap-3 rounded-xl bg-amber-950/70 p-4 text-sm text-amber-200 border border-amber-700/60">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
          <p className="leading-relaxed">{error}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl bg-black">
          <div id={containerId} className="w-full" />
        </div>
      )}
    </div>
  );
}
