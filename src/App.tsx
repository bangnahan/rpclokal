import { useCallback, useEffect, useState } from 'react';
import { BarChart3, FileSpreadsheet, LogOut, PackageCheck, QrCode, UserCog, Wifi } from 'lucide-react';
import { CheckoutView } from './components/CheckoutView';
import { DashboardView } from './components/DashboardView';
import { ImportExportView } from './components/ImportExportView';
import { LoginView } from './components/LoginView';
import { NetworkModal } from './components/NetworkModal';
import { ScanDeskView } from './components/ScanDeskView';
import type { Role } from './types';
import { UNAUTHORIZED_EVENT, postJson } from './utils/api';

type Tab = (typeof TABS)[number]['id'];

const TABS = [
  { id: 'scan', label: 'Serah Racepack', short: 'Serah', icon: QrCode },
  { id: 'checkout', label: 'Checkout', short: 'Checkout', icon: PackageCheck },
  { id: 'dashboard', label: 'Dashboard & Stok', short: 'Dashboard', icon: BarChart3 },
  { id: 'data', label: 'Import & Export', short: 'Data', icon: FileSpreadsheet },
] as const;

export default function App() {
  // undefined = masih memeriksa sesi
  const [role, setRole] = useState<Role | null | undefined>(undefined);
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
    fetch('/api/session')
      .then((r) => r.json())
      .then((d) => {
        if (d.event_name) setEventName(d.event_name);
        setRole(d.role ?? null);
      })
      .catch(() => setRole(null));

    const onUnauthorized = () => setRole(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const openDeskModal = useCallback(() => setDeskModalOpen(true), []);

  const handleLogout = async () => {
    const res = await postJson('/api/logout', {}).catch(() => null);
    if (!res?.ok) {
      window.alert('Gagal keluar. Periksa koneksi lalu coba lagi.');
      return;
    }
    setTab('scan');
    setRole(null);
  };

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

  const tabs = TABS.filter((t) => t.id !== 'data' || role === 'admin');
  const openTab = (id: Tab) => {
    setTab(id);
    window.scrollTo(0, 0);
  };

  if (role === undefined) return null;
  if (role === null) return <LoginView eventName={eventName} onLogin={setRole} />;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="hidden shrink-0 sm:flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h1 className="line-clamp-2 text-sm font-extrabold leading-tight tracking-tight text-slate-900 sm:text-lg">
                {eventName}
              </h1>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Racepack Collection (RPC)
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setNetworkModalOpen(true)}
              aria-label="Koneksi perangkat"
              className="inline-flex items-center min-h-11 min-w-11 justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Wifi className="h-4 w-4 text-indigo-600" />
              <span className="hidden sm:inline">Koneksi</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDraftDesk(deskName);
                setDraftOfficer(officerName);
                setDeskModalOpen(true);
              }}
              className="inline-flex items-center min-h-11 gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
            >
              <UserCog className="h-4 w-4 shrink-0" />
              <span className="max-w-24 truncate sm:max-w-none">
                {deskName ? `${deskName} · ${officerName}` : 'Pilih Meja'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              title="Keluar"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Menu atas (laptop/tablet) */}
        <nav className="mx-auto hidden max-w-7xl gap-1 px-6 sm:flex">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => openTab(id)}
              aria-current={tab === id ? 'page' : undefined}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold transition ${
                tab === id
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:py-6">
        {tab === 'scan' && (
          <ScanDeskView
            isAdmin={role === 'admin'}
            deskName={deskName}
            officerName={officerName}
            onOpenDeskModal={openDeskModal}
          />
        )}
        {tab === 'checkout' && (
          <CheckoutView
            deskName={deskName}
            officerName={officerName}
            onOpenDeskModal={openDeskModal}
          />
        )}
        {tab === 'dashboard' && <DashboardView />}
        {tab === 'data' && role === 'admin' && (
          <ImportExportView
            eventName={eventName}
            onEventNameUpdated={(name) => setEventName(name)}
          />
        )}
      </main>

      {/* Menu bawah (HP) */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden">
        {tabs.map(({ id, short, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => openTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={`flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-bold ${
              tab === id ? 'text-indigo-600' : 'text-slate-500'
            }`}
          >
            <Icon className="h-6 w-6" />
            {short}
          </button>
        ))}
      </nav>

      {/* Desk & Officer Setup Modal */}
      {deskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Identitas Meja & Panitia</h3>
            <p className="mt-1 text-xs text-slate-500">
              Data ini otomatis tercatat di setiap penyerahan dan checkout dari perangkat ini.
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
                  placeholder="Contoh: Meja 1 - 5K atau Pos Checkout"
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
