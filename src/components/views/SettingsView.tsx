import React, { useState } from 'react';
import { Check, Plus, RotateCcw, Save, X } from 'lucide-react';
import type { NocSettings, NocState } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { formatRupiah } from '../../utils/formatters';

interface SettingsViewProps {
  state: NocState;
  onRefresh: () => void;
  isDeveloper?: boolean;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ state, onRefresh, isDeveloper }) => {
  const [form, setForm] = useState<NocSettings>(state.settings);
  const [savedBanner, setSavedBanner] = useState(false);

  const [showAddPkg, setShowAddPkg] = useState(false);
  const [pkgName, setPkgName] = useState('');
  const [pkgDown, setPkgDown] = useState(25);
  const [pkgUp, setPkgUp] = useState(12);
  const [pkgPrice, setPkgPrice] = useState(195000);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(form),
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
    onRefresh();
  };

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgName.trim()) return;
    await apiFetch('/api/packages', {
      method: 'POST',
      body: JSON.stringify({
        name: pkgName,
        downloadMbps: pkgDown,
        uploadMbps: pkgUp,
        price: pkgPrice,
      }),
    });
    setPkgName('');
    setShowAddPkg(false);
    onRefresh();
  };

  const handleResetDemo = async () => {
    if (!isDeveloper) return;
    await apiFetch('/api/state/reset', { method: 'POST' });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Service Packages */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Profil Paket Bandwidth PPPoE
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daftar paket langganan bulanan yang tersinkronisasi dengan profil MikroTik RouterOS.
            </p>
          </div>
          <button
            onClick={() => setShowAddPkg(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Paket
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {state.packages.map((pkg) => (
            <div
              key={pkg.id}
              className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2"
            >
              <div className="text-xs font-mono text-sky-600 dark:text-sky-400">
                {pkg.mikrotikProfile}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {pkg.name}
              </div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatRupiah(pkg.price)}
                <span className="text-xs font-normal text-slate-500"> /bln</span>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 font-mono space-y-1">
                <div>
                  Rate: {pkg.downloadMbps}M / {pkg.uploadMbps}M
                </div>
                <div>Burst: {pkg.burstLimit}</div>
                <div>Prioritas Queue: {pkg.priority}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ISP & MikroTik API Configuration */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Pengaturan Sistem NOC & Otomasi Isolir
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Konfigurasi identitas RT/RW Net, koneksi RouterOS API, ambang redaman optik, dan pesan WhatsApp.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isDeveloper && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Data Awal
              </button>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg whitespace-nowrap shrink-0"
            >
              {savedBanner ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              {savedBanner ? 'Tersimpan' : 'Simpan Pengaturan'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nama Usaha RT/RW Net
            </label>
            <input
              value={form.ispName}
              onChange={(e) => setForm({ ...form, ispName: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Wilayah Cakupan
            </label>
            <input
              value={form.areaName}
              onChange={(e) => setForm({ ...form, areaName: e.target.value })}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Host Gateway MikroTik API
            </label>
            <input
              value={form.mikrotikHost}
              onChange={(e) => setForm({ ...form, mikrotikHost: e.target.value })}
              className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Port API RouterOS
              </label>
              <input
                type="number"
                value={form.mikrotikApiPort}
                onChange={(e) => setForm({ ...form, mikrotikApiPort: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Ambang Redaman (dBm)
              </label>
              <input
                type="number"
                value={form.alertThresholdDbm}
                onChange={(e) => setForm({ ...form, alertThresholdDbm: Number(e.target.value) })}
                className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Masa Tenggang Sebelum Isolir (Hari)
            </label>
            <input
              type="number"
              min={0}
              max={15}
              value={form.graceDays}
              onChange={(e) => setForm({ ...form, graceDays: Number(e.target.value) })}
              className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="flex items-center gap-3 pt-5">
            <input
              id="auto-isolate"
              type="checkbox"
              checked={form.autoIsolateEnabled}
              onChange={(e) => setForm({ ...form, autoIsolateEnabled: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
            />
            <label htmlFor="auto-isolate" className="text-sm text-slate-700 dark:text-slate-300">
              Aktifkan isolir otomatis saat tagihan melewati masa tenggang
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Template Pesan WhatsApp Penagihan
          </label>
          <textarea
            rows={3}
            value={form.whatsappTemplate}
            onChange={(e) => setForm({ ...form, whatsappTemplate: e.target.value })}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
          />
          <p className="text-[11px] text-slate-500 mt-1 font-mono">
            Variabel tersedia: {'{nama}'}, {'{isp}'}, {'{periode}'}, {'{nominal}'}, {'{jatuh_tempo}'}
          </p>
        </div>
      </form>

      {/* Add Package Modal */}
      {showAddPkg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold">Tambah Profil Paket Baru</h3>
              <button onClick={() => setShowAddPkg(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPackage} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Paket
                </label>
                <input
                  required
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="cth. Paket Gaming 25 Mbps"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Download (M)
                  </label>
                  <input
                    type="number"
                    value={pkgDown}
                    onChange={(e) => setPkgDown(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Upload (M)
                  </label>
                  <input
                    type="number"
                    value={pkgUp}
                    onChange={(e) => setPkgUp(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    value={pkgPrice}
                    onChange={(e) => setPkgPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddPkg(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan Paket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
