import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Power, Shield, Trash2, WifiOff } from 'lucide-react';
import type { NocState } from '../../types/noc';
import { apiFetch } from '../../utils/api';

interface VpnMikrotikViewProps {
  state: NocState;
  onRefresh: () => void;
}

export const VpnMikrotikView: React.FC<VpnMikrotikViewProps> = ({ state, onRefresh }) => {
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
      const res = await apiFetch('/api/vpn-mikrotik', {
        method: 'POST',
        body: JSON.stringify({ ipAddress, name, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal menyimpan konfigurasi VPN MikroTik.');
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

  const handleToggle = async (id: string) => {
    await apiFetch(`/api/vpn-mikrotik/${id}/toggle`, { method: 'POST' });
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/vpn-mikrotik/${id}`, { method: 'DELETE' });
    onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Form: Strictly only 3 fields (Alamat IP MikroTik, Nama MikroTik, Kata Sandi MikroTik) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 self-start">
        <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Shield className="w-4 h-4 text-sky-600" />
            Tambah Koneksi VPN MikroTik
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Masukkan alamat IP, nama, dan kata sandi router MikroTik untuk terhubung melalui tunnel VPN.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Alamat IP MikroTik
            </label>
            <input
              required
              type="text"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
              placeholder="cth. 103.145.22.18"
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
              placeholder="cth. VPN-MikroTik-Cabang"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kata Sandi MikroTik
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi MikroTik"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors disabled:opacity-50"
          >
            {submitting ? 'Menghubungkan...' : 'Simpan & Hubungkan VPN'}
          </button>
        </form>
      </div>

      {/* Connected VPN Tunnels List */}
      <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden self-start">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Daftar Tunnel VPN MikroTik
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Status koneksi remote VPN ke router MikroTik Hachinet.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {state.vpnTunnels.filter((v) => v.status === 'connected').length}/{state.vpnTunnels.length} Aktif
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {state.vpnTunnels.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada koneksi VPN MikroTik terdaftar.
            </div>
          ) : (
            state.vpnTunnels.map((vpn) => (
              <div
                key={vpn.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {vpn.name}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      {vpn.ipAddress}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <KeyRound className="w-3 h-3" />
                      Kata sandi tersimpan
                    </span>
                    <span aria-hidden="true">·</span>
                    {vpn.status === 'connected' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Terhubung ({vpn.latencyMs} ms)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                        <WifiOff className="w-3.5 h-3.5" />
                        Terputus
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleToggle(vpn.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      vpn.status === 'connected'
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    {vpn.status === 'connected' ? 'Putuskan' : 'Hubungkan'}
                  </button>
                  <button
                    onClick={() => handleDelete(vpn.id)}
                    title="Hapus VPN"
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
