import { useEffect, useState } from 'react';
import { BarChart3, FileSpreadsheet, QrCode, UserCog, Wifi } from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { ImportExportView } from './components/ImportExportView';
import { NetworkModal } from './components/NetworkModal';
import { ScanDeskView } from './components/ScanDeskView';

type Tab = 'scan' | 'dashboard' | 'data';

export default function App() {
  const [tab, setTab] = useState<Tab>('scan');
  const [eventName, setEventName] = useState('Running Event 2026');

  const [deskName, setDeskName] = useState(() => localStorage.getItem('rpc_desk_name') || '');
  const [officerName, setOfficerName] = useState(
    () => localStorage.getItem('rpc_officer_name') || ''
  );

  const [deskModalOpen, setDeskModalOpen] = useState(false);
  const [draftDesk, setDraftDesk] = useState(deskName);
  const [draftOfficer, setDraftOfficer] = useState(officerName);
  const [networkModalOpen, setNetworkModalOpen] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then((d) => {
        if (d.event_name) setEventName(d.event_name);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!deskName || !officerName) {
      setDeskModalOpen(true);
    }
  }, [deskName, officerName]);

  const handleSaveDesk = (e: React.FormEvent) => {
    e.preventDefault();
    const d = draftDesk.trim();
    const o = draftOfficer.trim();
    if (!d || !o) return;
    localStorage.setItem('rpc_desk_name', d);
    localStorage.setItem('rpc_officer_name', o);
    setDeskName(d);
    setOfficerName(o);
    setDeskModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                {eventName}
              </h1>
              <p className="text-[11px] font-medium text-slate-500">
                Sistem Lokal Racepack Collection (RPC)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNetworkModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Wifi className="h-4 w-4 text-indigo-600" />
              <span className="hidden sm:inline">Koneksi Wi-Fi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDraftDesk(deskName);
                setDraftOfficer(officerName);
                setDeskModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
            >
              <UserCog className="h-4 w-4" />
              <span>{deskName ? `${deskName} · ${officerName}` : 'Pilih Meja & Panitia'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setTab('scan')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
              tab === 'scan'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <QrCode className="h-4 w-4" />
            Scan & Meja
          </button>
          <button
            type="button"
            onClick={() => setTab('dashboard')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
              tab === 'dashboard'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            Dashboard & Stok
          </button>
          <button
            type="button"
            onClick={() => setTab('data')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
              tab === 'data'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Import & Export
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {tab === 'scan' && (
          <ScanDeskView
            deskName={deskName}
            officerName={officerName}
            onOpenDeskModal={() => setDeskModalOpen(true)}
          />
        )}
        {tab === 'dashboard' && <DashboardView />}
        {tab === 'data' && (
          <ImportExportView
            eventName={eventName}
            onEventNameUpdated={(name) => setEventName(name)}
          />
        )}
      </main>

      {/* Desk & Officer Setup Modal */}
      {deskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Identitas Meja & Panitia</h3>
            <p className="mt-1 text-xs text-slate-500">
              Data ini otomatis tercatat di setiap penyerahan racepack dari perangkat ini.
            </p>
            <form onSubmit={handleSaveDesk} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama / Nomor Meja *
                </label>
                <input
                  type="text"
                  required
                  value={draftDesk}
                  onChange={(e) => setDraftDesk(e.target.value)}
                  placeholder="Contoh: Meja 1 - 5K"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Panitia Bertugas *
                </label>
                <input
                  type="text"
                  required
                  value={draftOfficer}
                  onChange={(e) => setDraftOfficer(e.target.value)}
                  placeholder="Contoh: Rina"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                {deskName && officerName && (
                  <button
                    type="button"
                    onClick={() => setDeskModalOpen(false)}
                    className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Tutup
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  Simpan & Mulai
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <NetworkModal open={networkModalOpen} onClose={() => setNetworkModalOpen(false)} />
    </div>
  );
}
