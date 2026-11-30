import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  Plus,
  Printer,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { NocState, VoucherStatus } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { formatRupiah, formatUptime } from '../../utils/formatters';

interface HotspotVoucherViewProps {
  state: NocState;
  onRefresh: () => void;
}

const VOUCHER_PROFILES = [
  { profileName: '2 Jam Hemat', durationLabel: '2 Jam', price: 3000, bandwidthLimit: '3M/1M' },
  { profileName: '12 Jam Ngebut', durationLabel: '12 Jam', price: 5000, bandwidthLimit: '5M/2M' },
  { profileName: '1 Hari Full', durationLabel: '24 Jam', price: 8000, bandwidthLimit: '5M/2M' },
  { profileName: '7 Hari Mingguan', durationLabel: '7 Hari', price: 25000, bandwidthLimit: '8M/3M' },
  { profileName: '30 Hari Bulanan', durationLabel: '30 Hari', price: 75000, bandwidthLimit: '10M/4M' },
];

export const HotspotVoucherView: React.FC<HotspotVoucherViewProps> = ({
  state,
  onRefresh,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | VoucherStatus>('all');
  const [showGenModal, setShowGenModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [selectedProfileIdx, setSelectedProfileIdx] = useState(0);
  const [count, setCount] = useState(10);
  const [prefix, setPrefix] = useState('HCN');

  const activeCount = state.vouchers.filter((v) => v.status === 'active').length;
  const unusedCount = state.vouchers.filter((v) => v.status === 'unused').length;
  const potentialRevenue = state.vouchers
    .filter((v) => v.status !== 'unused')
    .reduce((acc, v) => acc + v.price, 0);

  const filtered = useMemo(() => {
    return state.vouchers.filter(
      (v) => statusFilter === 'all' || v.status === statusFilter
    );
  }, [state.vouchers, statusFilter]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const prof = VOUCHER_PROFILES[selectedProfileIdx];
    await apiFetch('/api/vouchers/generate', {
      method: 'POST',
      body: JSON.stringify({
        count,
        prefix,
        ...prof,
      }),
    });
    setShowGenModal(false);
    onRefresh();
  };

  const handleDisconnect = async (id: string) => {
    await apiFetch(`/api/vouchers/${id}/disconnect`, { method: 'POST' });
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/vouchers/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
  };

  const unusedVouchers = state.vouchers.filter((v) => v.status === 'unused').slice(0, 12);

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Pengguna Hotspot Aktif</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {activeCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Perangkat terhubung via BTS & AP
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Stok Voucher Belum Terpakai</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {unusedCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Siap dijual melalui agen / warung
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Omzet Penjualan Voucher</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatRupiah(potentialRevenue)}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Akumulasi voucher aktif & terpakai
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'all', label: `Semua (${state.vouchers.length})` },
            { id: 'active', label: `Aktif (${activeCount})` },
            { id: 'unused', label: `Stok (${unusedCount})` },
            {
              id: 'expired',
              label: `Kedaluwarsa (${state.vouchers.filter((v) => v.status === 'expired').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id as 'all' | VoucherStatus)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPrintModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak Kartu Voucher
          </button>
          <button
            onClick={() => setShowGenModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Generate Voucher Massal
          </button>
        </div>
      </div>

      {/* Voucher Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-4">Kode Voucher</th>
                <th className="py-3 px-4">Profil & Limit</th>
                <th className="py-3 px-4 text-right">Harga</th>
                <th className="py-3 px-4">Perangkat / IP Aktif</th>
                <th className="py-3 px-4 text-right">Uptime / Kuota</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    <div className="inline-flex items-center gap-2">
                      <span>{v.code}</span>
                      <button
                        onClick={() => handleCopy(v.code)}
                        title="Salin kode"
                        className="text-slate-400 hover:text-sky-600 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {copiedCode === v.code && (
                        <span className="text-[11px] font-sans font-normal text-emerald-600">
                          Disalin
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-medium text-slate-900 dark:text-slate-100">
                      {v.profileName}
                    </div>
                    <div className="font-mono text-slate-500 dark:text-slate-400">
                      {v.durationLabel} · Limit {v.bandwidthLimit}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium">
                    {formatRupiah(v.price)}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {v.activeIp ? (
                      <>
                        <div className="text-slate-900 dark:text-slate-100 font-medium">
                          {v.deviceName || 'Perangkat Hotspot'}
                        </div>
                        <div className="font-mono text-slate-500 dark:text-slate-400">
                          {v.activeIp} · {v.activeMac}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                    <div>{v.uptimeSeconds > 0 ? formatUptime(v.uptimeSeconds) : '-'}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {v.dataUsedMb > 0 ? `${v.dataUsedMb.toFixed(0)} MB` : '0 MB'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {v.status === 'active' && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <Wifi className="w-3.5 h-3.5" />
                        Aktif
                      </span>
                    )}
                    {v.status === 'unused' && (
                      <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                        <Clock className="w-3.5 h-3.5" />
                        Tersedia
                      </span>
                    )}
                    {v.status === 'expired' && (
                      <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Kedaluwarsa
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1">
                      {v.status === 'active' && (
                        <button
                          onClick={() => handleDisconnect(v.id)}
                          title="Putuskan Sesi Hotspot"
                          className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-md"
                        >
                          <WifiOff className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(v.id)}
                        title="Hapus Voucher"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Generate Voucher Modal */}
      {showGenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Generate Voucher Hotspot Massal
              </h3>
              <button
                onClick={() => setShowGenModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGenerate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Profil Paket
                </label>
                <select
                  value={selectedProfileIdx}
                  onChange={(e) => setSelectedProfileIdx(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {VOUCHER_PROFILES.map((p, idx) => (
                    <option key={p.profileName} value={idx}>
                      {p.profileName} — {formatRupiah(p.price)} ({p.bandwidthLimit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Jumlah Voucher (1-50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Prefix Kode
                  </label>
                  <input
                    maxLength={5}
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGenModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Buat {count} Voucher
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Voucher Cards Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 no-print">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Pratinjau Kartu Voucher Siap Cetak
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Menampilkan {unusedVouchers.length} stok voucher tersedia untuk dicetak.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak PDF / Printer
                </button>
                <button
                  onClick={() => setShowPrintModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {unusedVouchers.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Belum ada voucher berstatus tersedia. Silakan generate voucher baru terlebih dahulu.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {unusedVouchers.map((v) => (
                  <div
                    key={v.id}
                    className="border border-dashed border-slate-300 dark:border-slate-700 rounded-lg p-3 text-center"
                  >
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {state.settings.ispName}
                    </div>
                    <div className="my-1.5 py-1 bg-slate-100 dark:bg-slate-800 rounded font-mono text-sm font-bold tracking-wider text-slate-900 dark:text-slate-100">
                      {v.code}
                    </div>
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {v.profileName} · {formatRupiah(v.price)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      Speed {v.bandwidthLimit}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
