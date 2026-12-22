import { useCallback, useEffect, useState } from 'react';
import { BarChart3, RefreshCw, Shirt, Tag, Users, History } from 'lucide-react';
import type { AuditLog, DashboardData } from '../types';
import { apiFetch } from '../utils/api';

const ACTIONS: Record<AuditLog['action'], [label: string, color: string]> = {
  COLLECT: ['SENDIRI', 'bg-emerald-100 text-emerald-700'],
  COLLECT_PROXY: ['DIWAKILKAN', 'bg-amber-100 text-amber-700'],
  CHECKOUT: ['CHECKOUT', 'bg-indigo-100 text-indigo-700'],
  UNDO: ['UNDO', 'bg-rose-100 text-rose-700'],
};

function ActionBadge({ action }: { action: AuditLog['action'] }) {
  const [label, color] = ACTIONS[action];
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${color}`}>{label}</span>
  );
}

export function DashboardView() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    try {
      const res = await apiFetch('/api/dashboard');
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const timer = setInterval(fetchStats, 5000);
    return () => clearInterval(timer);
  }, [fetchStats]);

  if (loading && !data) {
    return <div className="py-12 text-center text-sm text-slate-500">Memuat statistik...</div>;
  }

  if (!data) {
    return <div className="py-12 text-center text-sm text-rose-600">Gagal memuat dashboard.</div>;
  }

  const pct =
    data.summary.total > 0
      ? Math.round((data.summary.collected_total / data.summary.total) * 100)
      : 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Dashboard Progres & Stok</h2>
          <p className="text-xs text-slate-500">Diperbarui otomatis setiap 5 detik</p>
        </div>
        <button
          type="button"
          onClick={fetchStats}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white min-h-11 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Total Peserta
          </div>
          <div className="mt-2 text-3xl font-black text-slate-900">{data.summary.total}</div>
          <div className="mt-1 text-xs text-slate-500">Terdaftar di database</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Sudah Diambil
          </div>
          <div className="mt-2 text-3xl font-black text-emerald-700">
            {data.summary.collected_total}
          </div>
          <div className="mt-1 text-xs text-emerald-700">
            Sendiri: {data.summary.collected_self} · Wakil: {data.summary.collected_proxy}
          </div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Belum Diambil
          </div>
          <div className="mt-2 text-3xl font-black text-amber-700">{data.summary.pending}</div>
          <div className="mt-1 text-xs text-amber-700">Sisa racepack di meja</div>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 sm:p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Progres
          </div>
          <div className="mt-2 text-3xl font-black text-indigo-700">{pct}%</div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-indigo-200">
            <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {/* Checkout */}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-sm shadow-sm">
        <span className="font-bold text-slate-800">Checkout</span>
        <span className="text-slate-600">
          Sudah checkout: <strong className="text-emerald-700">{data.summary.checked_out}</strong>
        </span>
        <span className="text-slate-600">
          Diserahkan, belum checkout:{' '}
          <strong className="text-amber-700">
            {data.summary.collected_total - data.summary.checked_out}
          </strong>
        </span>
      </div>

      {/* Category & Jersey Breakdown */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Category */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
            <Tag className="h-4 w-4 text-indigo-600" />
            Progres per Kategori Lari
          </h3>
          {data.byCategory.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada data peserta.</p>
          ) : (
            <div className="space-y-3">
              {data.byCategory.map((c) => {
                const cPct = c.total > 0 ? Math.round((c.collected / c.total) * 100) : 0;
                return (
                  <div key={c.category} className="rounded-xl bg-slate-50 p-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-bold text-slate-900">{c.category}</span>
                      <span className="text-xs font-semibold text-slate-600">
                        {c.collected} / {c.total} ({cPct}%) · Sisa {c.pending}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${cPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Jersey Stock */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
            <Shirt className="h-4 w-4 text-amber-600" />
            Stok & Pengeluaran per Ukuran Jersey
          </h3>
          {data.byJersey.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada data peserta.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-400">
                    <th className="py-2">Ukuran</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2 text-right">Keluar</th>
                    <th className="py-2 text-right">Sisa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.byJersey.map((j) => (
                    <tr key={j.jersey_size}>
                      <td className="py-2.5 font-bold text-slate-900">{j.jersey_size}</td>
                      <td className="py-2.5 text-right text-slate-600">{j.total}</td>
                      <td className="py-2.5 text-right font-semibold text-emerald-700">
                        {j.collected}
                      </td>
                      <td className="py-2.5 text-right font-bold text-amber-700">{j.remaining}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Desk Stats & Recent Logs */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm lg:col-span-4">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
            <Users className="h-4 w-4 text-indigo-600" />
            Statistik per Meja
          </h3>
          {data.byDesk.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada pengambilan tercatat.</p>
          ) : (
            <div className="space-y-2">
              {data.byDesk.map((d) => (
                <div
                  key={d.desk_name}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-slate-800">{d.desk_name}</span>
                  <span className="rounded-lg bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
                    {d.count} pack
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm lg:col-span-8">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-800">
            <History className="h-4 w-4 text-slate-600" />
            Aktivitas Terbaru (50 Terakhir)
          </h3>
          {data.recentLogs.length === 0 ? (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <BarChart3 className="h-4 w-4" /> Belum ada riwayat transaksi.
            </div>
          ) : (
            <>
            {/* HP: daftar kartu, bukan tabel yang harus digeser */}
            <ul className="divide-y divide-slate-100 sm:hidden">
              {data.recentLogs.map((log) => (
                <li key={log.id} className="py-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      [{log.bib_number}] {log.full_name}
                    </span>
                    <ActionBadge action={log.action} />
                  </div>
                  <div className="mt-1 text-slate-600">
                    {log.created_at} · {log.desk_name} ({log.officer_name})
                  </div>
                  <div className="mt-0.5 break-words text-slate-500">{log.details}</div>
                </li>
              ))}
            </ul>
            <div className="hidden max-h-80 overflow-auto sm:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 uppercase text-slate-400">
                    <th className="py-2 pr-3">Waktu</th>
                    <th className="py-2 pr-3">BIB & Nama</th>
                    <th className="py-2 pr-3">Aksi</th>
                    <th className="py-2 pr-3">Meja / Panitia</th>
                    <th className="py-2">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="whitespace-nowrap py-2 pr-3 text-slate-500">
                        {log.created_at}
                      </td>
                      <td className="py-2 pr-3">
                        <span className="font-bold text-slate-900">[{log.bib_number}]</span>{' '}
                        {log.full_name}
                      </td>
                      <td className="py-2 pr-3">
                        <ActionBadge action={log.action} />
                      </td>
                      <td className="py-2 pr-3 text-slate-600">
                        {log.desk_name} ({log.officer_name})
                      </td>
                      <td className="py-2 text-slate-500">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
