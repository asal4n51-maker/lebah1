import React, { useState } from 'react';
import { CheckCircle2, KeyRound, PauseCircle, PlayCircle, RefreshCw, Trash2 } from 'lucide-react';
import type { NocState } from '../../types/noc';
import { apiFetch } from '../../utils/api';

interface AutoSyncMikrotikViewProps {
  state: NocState;
  onRefresh: () => void;
}

export const AutoSyncMikrotikView: React.FC<AutoSyncMikrotikViewProps> = ({
  state,
  onRefresh,
}) => {
  const [ipAddress, setIpAddress] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/sync-mikrotik', {
        method: 'POST',
        body: JSON.stringify({ ipAddress, name, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal menyimpan sinkronisasi otomatis.');
      } else {
        setIpAddress('');
        setName('');
        setPassword('');
        onRefresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSyncNow = async (id: string) => {
    await apiFetch(`/api/sync-mikrotik/${id}/sync-now`, { method: 'POST' });
    onRefresh();
  };

  const handleToggleAuto = async (id: string) => {
    await apiFetch(`/api/sync-mikrotik/${id}/toggle-auto`, { method: 'POST' });
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/sync-mikrotik/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Form: Strictly only 3 fields (IP MikroTik, Nama MikroTik, Password MikroTik) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 self-start">
        <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-sky-600" />
            Sinkron Otomatis ke MikroTik
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Masukkan IP, nama, dan password MikroTik untuk menyinkronkan pelanggan PPPoE, profil paket, dan isolir secara otomatis.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              IP MikroTik
            </label>
            <input
              required
              type="text"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
              placeholder="cth. 10.10.0.1"
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nama MikroTik
            </label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="cth. CCR1036-Core-Gateway"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Password MikroTik
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password MikroTik"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors disabled:opacity-50"
          >
            {submitting ? 'Menyinkronkan...' : 'Simpan & Aktifkan Sinkron Otomatis'}
          </button>
        </form>
      </div>

      {/* Auto-Sync Profiles List */}
      <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden self-start">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Router Sinkron Otomatis Terdaftar
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sinkronisasi PPPoE Secrets, Bandwidth Profiles, dan status Isolir otomatis.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {state.autoSyncProfiles.filter((s) => s.autoSyncEnabled).length} Otomatis Aktif
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {state.autoSyncProfiles.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada router sinkron otomatis terdaftar.
            </div>
          ) : (
            state.autoSyncProfiles.map((sync) => (
              <div
                key={sync.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {sync.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      {sync.ipAddress}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <KeyRound className="w-3 h-3" />
                      Password tersimpan
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {sync.syncedItemsCount} entri tersinkron
                    </span>
                    {sync.lastSyncedAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Terakhir {new Date(sync.lastSyncedAt).toTimeString().slice(0, 8)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleSyncNow(sync.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sinkron Sekarang
                  </button>
                  <button
                    onClick={() => handleToggleAuto(sync.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      sync.autoSyncEnabled
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {sync.autoSyncEnabled ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        Auto Aktif
                      </>
                    ) : (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" />
                        Auto Nonaktif
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => handleDelete(sync.id)}
                    title="Hapus Profil Sinkron"
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
