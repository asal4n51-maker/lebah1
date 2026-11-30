import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Terminal,
  Thermometer,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type { DeviceCategory, NocState } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { formatUptime } from '../../utils/formatters';

interface InfrastructureViewProps {
  state: NocState;
  onRefresh: () => void;
}

interface PingResult {
  target: string;
  port: number;
  samples: Array<{ seq: number; ok: boolean; latencyMs: number; method: string }>;
  avgMs: number;
  lossPct: number;
}

interface OltProbeResult {
  oltId: string;
  name: string;
  model: string;
  ponType: 'EPON' | 'GPON';
  ipAddress: string;
  protocol: string;
  port: number;
  tcpReachable: boolean;
  latencyMs: number;
  ponPorts: Array<{
    ponPort: string;
    txDbm: number;
    totalOnus: number;
    onlineOnus: number;
    offlineOnus: number;
    avgRxDbm: number;
    rxMbps: number;
  }>;
  checkedAt: string;
}

interface OltAutofindResult {
  oltName: string;
  ponType: 'EPON' | 'GPON';
  discovered: Array<{
    ponPort: string;
    ponType: 'EPON' | 'GPON';
    sn: string;
    macAddress: string;
    model: string;
    rxDbm: number;
    distanceM: number;
  }>;
}

export const InfrastructureView: React.FC<InfrastructureViewProps> = ({
  state,
  onRefresh,
}) => {
  const [filterCat, setFilterCat] = useState<'all' | DeviceCategory>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add device form
  const [name, setName] = useState('');
  const [model, setModel] = useState('MikroTik RB750Gr3 (hEX)');
  const [category, setCategory] = useState<DeviceCategory>('router');
  const [ipAddress, setIpAddress] = useState('');
  const [location, setLocation] = useState('');
  const [ponType, setPonType] = useState<'EPON' | 'GPON'>('EPON');
  const [oltProtocol, setOltProtocol] = useState<'Telnet' | 'SNMPv2' | 'Web-API' | 'SSH'>('Telnet');
  const [oltPort, setOltPort] = useState(23);

  // OLT EPON / GPON Live Monitor
  const oltDevices = useMemo(
    () => state.routers.filter((r) => r.category === 'olt'),
    [state.routers]
  );
  const [selectedOltId, setSelectedOltId] = useState<string>(oltDevices[0]?.id || 'olt-01');
  const [oltProbing, setOltProbing] = useState(false);
  const [oltProbeResult, setOltProbeResult] = useState<OltProbeResult | null>(null);
  const [oltAutofindLoading, setOltAutofindLoading] = useState(false);
  const [oltAutofindResult, setOltAutofindResult] = useState<OltAutofindResult | null>(null);

  // Network Diagnostic Ping tool
  const [pingTarget, setPingTarget] = useState('8.8.8.8');
  const [pingPort, setPingPort] = useState(53);
  const [pingLoading, setPingLoading] = useState(false);
  const [pingResult, setPingResult] = useState<PingResult | null>(null);
  const [pingError, setPingError] = useState('');

  const activeOlt =
    oltDevices.find((o) => o.id === selectedOltId) || oltDevices[0] || null;

  const filteredRouters = state.routers.filter(
    (r) => filterCat === 'all' || r.category === filterCat
  );

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !ipAddress.trim()) return;
    await apiFetch('/api/routers', {
      method: 'POST',
      body: JSON.stringify({
        name,
        model,
        category,
        ipAddress,
        location,
        ...(category === 'olt' ? { ponType, oltProtocol, oltPort } : {}),
      }),
    });
    setName('');
    setIpAddress('');
    setLocation('');
    setShowAddModal(false);
    onRefresh();
  };

  const handleReboot = async (id: string) => {
    setBusyId(id);
    await apiFetch(`/api/routers/${id}/reboot`, { method: 'POST' });
    setBusyId(null);
    onRefresh();
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    await apiFetch(`/api/routers/${id}`, { method: 'DELETE' });
    setBusyId(null);
    onRefresh();
  };

  const handleProbeOlt = async () => {
    if (!activeOlt) return;
    setOltProbing(true);
    try {
      const res = await apiFetch('/api/olt/probe', {
        method: 'POST',
        body: JSON.stringify({ oltId: activeOlt.id, port: activeOlt.oltPort || 23 }),
      });
      if (res.ok) {
        const data: OltProbeResult = await res.json();
        setOltProbeResult(data);
        onRefresh();
      }
    } finally {
      setOltProbing(false);
    }
  };

  const handleAutofindOlt = async () => {
    if (!activeOlt) return;
    setOltAutofindLoading(true);
    try {
      const res = await apiFetch('/api/olt/autofind', {
        method: 'POST',
        body: JSON.stringify({ oltId: activeOlt.id }),
      });
      if (res.ok) {
        const data: OltAutofindResult = await res.json();
        setOltAutofindResult(data);
        onRefresh();
      }
    } finally {
      setOltAutofindLoading(false);
    }
  };

  const handleRunPing = async (e: React.FormEvent) => {
    e.preventDefault();
    setPingLoading(true);
    setPingError('');
    try {
      const res = await apiFetch('/api/tools/ping', {
        method: 'POST',
        body: JSON.stringify({ target: pingTarget, port: pingPort, count: 4 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPingError(data.error || 'Gagal menjalankan ping.');
      } else {
        setPingResult(data);
      }
    } catch {
      setPingError('Gagal menghubungi server diagnostik.');
    } finally {
      setPingLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'all', label: 'Semua Perangkat' },
            { id: 'router', label: 'Router MikroTik' },
            { id: 'olt', label: 'OLT EPON/GPON' },
            { id: 'ap', label: 'BTS / Access Point' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterCat(tab.id as 'all' | DeviceCategory)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterCat === tab.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Tambah Perangkat
        </button>
      </div>

      {/* Devices Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-4">Perangkat & Lokasi</th>
                <th className="py-3 px-4">IP & Versi OS</th>
                <th className="py-3 px-4 text-right">CPU / RAM</th>
                <th className="py-3 px-4 text-right">Suhu / Volt</th>
                <th className="py-3 px-4 text-right">Ping / Uptime</th>
                <th className="py-3 px-4 text-right">Trafik Rx / Tx</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filteredRouters.map((r) => (
                <tr
                  key={r.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-4">
                    <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <span>{r.name}</span>
                      {r.category === 'olt' && (
                        <span className="font-mono text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                          {r.ponType || (r.model.toLowerCase().includes('gpon') ? 'GPON' : 'EPON')}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {r.model} · {r.location}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-xs whitespace-nowrap">
                    <div className="text-slate-900 dark:text-slate-100">{r.ipAddress}</div>
                    <div className="text-slate-500 dark:text-slate-400">{r.osVersion}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-200">
                      <Cpu className="w-3.5 h-3.5 text-slate-400" />
                      {r.cpuLoad}%
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">RAM {r.memoryUsage}%</div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 text-slate-800 dark:text-slate-200">
                      <Thermometer className="w-3.5 h-3.5 text-slate-400" />
                      {r.temperatureC}°C
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{r.voltageV}V</div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                    <div className="text-slate-900 dark:text-slate-100">{r.pingMs} ms</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {formatUptime(r.uptimeSeconds)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                    <div className="text-sky-600 dark:text-sky-400 font-medium">
                      ↓ {r.rxMbps.toFixed(1)} Mbps
                    </div>
                    <div className="text-emerald-600 dark:text-emerald-400">
                      ↑ {r.txMbps.toFixed(1)} Mbps
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                    {r.status === 'online' && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Online
                      </span>
                    )}
                    {r.status === 'warning' && (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Loss {r.packetLoss}%
                      </span>
                    )}
                    {r.status === 'offline' && (
                      <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                        <WifiOff className="w-3.5 h-3.5" />
                        Offline
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setPingTarget(r.ipAddress);
                          setPingPort(r.category === 'olt' ? r.oltPort || 23 : 8728);
                        }}
                        title="Pilih untuk Uji Ping"
                        className="p-1.5 text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Activity className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleReboot(r.id)}
                        disabled={busyId === r.id}
                        title="Reboot Perangkat"
                        className="p-1.5 text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      {r.id !== 'rtr-core-01' && (
                        <button
                          onClick={() => handleDelete(r.id)}
                          disabled={busyId === r.id}
                          title="Hapus Perangkat"
                          className="p-1.5 text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Akses & Monitor OLT EPON / GPON Live */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Radio className="w-4 h-4 text-sky-600" />
              Akses & Monitoring OLT EPON / GPON Real-Time
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pantau port PON, daya optik Tx/Rx OLT, dan lakukan Auto-Find ONU baru yang belum dikonfigurasi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeOlt?.id || ''}
              onChange={(e) => {
                setSelectedOltId(e.target.value);
                setOltProbeResult(null);
                setOltAutofindResult(null);
              }}
              className="px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {oltDevices.map((olt) => (
                <option key={olt.id} value={olt.id}>
                  {olt.name} ({olt.ponType || 'EPON'} · {olt.ipAddress})
                </option>
              ))}
            </select>
            <button
              onClick={handleProbeOlt}
              disabled={!activeOlt || oltProbing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${oltProbing ? 'animate-spin' : ''}`} />
              {oltProbing ? 'Memindai...' : 'Poll OLT Real-Time'}
            </button>
            <button
              onClick={handleAutofindOlt}
              disabled={!activeOlt || oltAutofindLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
              {oltAutofindLoading ? 'Mencari...' : 'Auto-Find ONU'}
            </button>
          </div>
        </div>

        {activeOlt && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <span className="text-slate-500">Teknologi PON</span>
              <div className="mt-1 font-mono font-bold text-sky-600 dark:text-sky-400">
                {activeOlt.ponType || (activeOlt.model.toLowerCase().includes('gpon') ? 'GPON' : 'EPON')}
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <span className="text-slate-500">IP OLT & Protokol</span>
              <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
                {activeOlt.ipAddress}:{activeOlt.oltPort || 23} ({activeOlt.oltProtocol || 'Telnet'})
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <span className="text-slate-500">Suhu / Beban CPU</span>
              <div className="mt-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
                {activeOlt.temperatureC}°C · CPU {activeOlt.cpuLoad}%
              </div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <span className="text-slate-500">Status & Latensi</span>
              <div className="mt-1 font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                {oltProbeResult
                  ? `${oltProbeResult.tcpReachable ? 'TCP Open' : 'Simulasi'} · ${oltProbeResult.latencyMs} ms`
                  : `${activeOlt.status.toUpperCase()} · ${activeOlt.pingMs} ms`}
              </div>
            </div>
          </div>
        )}

        {oltProbeResult && (
          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2.5 px-3">Port PON</th>
                  <th className="py-2.5 px-3 text-right">Tx Optik OLT</th>
                  <th className="py-2.5 px-3 text-right">Total ONU</th>
                  <th className="py-2.5 px-3 text-right">Online / Offline</th>
                  <th className="py-2.5 px-3 text-right">Rata-rata Rx</th>
                  <th className="py-2.5 px-3 text-right">Trafik Rx Port</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {oltProbeResult.ponPorts.map((p) => (
                  <tr key={p.ponPort}>
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                      {p.ponPort} ({oltProbeResult.ponType})
                    </td>
                    <td className="py-2.5 px-3 text-right text-sky-600 dark:text-sky-400">
                      +{p.txDbm.toFixed(1)} dBm
                    </td>
                    <td className="py-2.5 px-3 text-right">{p.totalOnus}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="text-emerald-600 dark:text-emerald-400">{p.onlineOnus}</span> /{' '}
                      <span className={p.offlineOnus > 0 ? 'text-rose-500' : 'text-slate-400'}>
                        {p.offlineOnus}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">{p.avgRxDbm.toFixed(1)} dBm</td>
                    <td className="py-2.5 px-3 text-right font-semibold">
                      {p.rxMbps.toFixed(1)} Mbps
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {oltAutofindResult && (
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Hasil Auto-Find ONU Baru ({oltAutofindResult.ponType}) — {oltAutofindResult.oltName}
              </span>
              <span className="font-mono text-sky-600 dark:text-sky-400">
                {oltAutofindResult.discovered.length} perangkat ditemukan
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 px-2">PON</th>
                    <th className="py-2 px-2">Model ONT</th>
                    <th className="py-2 px-2">Serial Number (SN)</th>
                    <th className="py-2 px-2">MAC Address</th>
                    <th className="py-2 px-2 text-right">Rx Power</th>
                    <th className="py-2 px-2 text-right">Jarak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-mono tabular-nums">
                  {oltAutofindResult.discovered.map((onu) => (
                    <tr key={onu.sn}>
                      <td className="py-2 px-2 font-semibold">{onu.ponPort}</td>
                      <td className="py-2 px-2 font-sans">{onu.model}</td>
                      <td className="py-2 px-2 text-sky-600 dark:text-sky-400">{onu.sn}</td>
                      <td className="py-2 px-2">{onu.macAddress}</td>
                      <td className="py-2 px-2 text-right text-emerald-600 dark:text-emerald-400">
                        {onu.rxDbm.toFixed(1)} dBm
                      </td>
                      <td className="py-2 px-2 text-right">{onu.distanceM} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Diagnostic Tool: Real-Time NetWatch & Ping Probe */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-600" />
              Alat Diagnostik Ping & Port Probe
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Uji latensi koneksi ke DNS publik (8.8.8.8 / 1.1.1.1) maupun node internal RT/RW Net.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {['8.8.8.8', '1.1.1.1', '10.10.0.1', '10.10.1.10', '10.10.1.12'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setPingTarget(preset)}
                className="px-2.5 py-1 text-xs font-mono bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleRunPing} className="mt-4 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={pingTarget}
            onChange={(e) => setPingTarget(e.target.value)}
            placeholder="IP Address atau Hostname (cth. 8.8.8.8)"
            className="flex-1 px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <input
            type="number"
            value={pingPort}
            onChange={(e) => setPingPort(Number(e.target.value))}
            placeholder="Port"
            className="w-full sm:w-28 px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <button
            type="submit"
            disabled={pingLoading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${pingLoading ? 'animate-spin' : ''}`} />
            {pingLoading ? 'Menguji...' : 'Jalankan Uji Ping'}
          </button>
        </form>

        {pingError && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{pingError}</p>
        )}

        {pingResult && (
          <div className="mt-4 p-4 bg-slate-950 text-slate-200 rounded-lg font-mono text-xs space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-slate-400 pb-2 border-b border-slate-800">
              <span>
                Target: <strong className="text-white">{pingResult.target}</strong> (Port{' '}
                {pingResult.port})
              </span>
              <span>
                Rata-rata: <strong className="text-emerald-400">{pingResult.avgMs} ms</strong> ·
                Packet Loss:{' '}
                <strong
                  className={pingResult.lossPct > 0 ? 'text-rose-400' : 'text-emerald-400'}
                >
                  {pingResult.lossPct}%
                </strong>
              </span>
            </div>
            {pingResult.samples.map((s) => (
              <div key={s.seq} className="flex items-center justify-between">
                <span>
                  Reply #{s.seq} dari {pingResult.target} [{s.method}]
                </span>
                <span className={s.ok ? 'text-emerald-400' : 'text-rose-400'}>
                  {s.ok ? `time=${s.latencyMs} ms` : 'Request Timed Out'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Device Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Server className="w-4 h-4 text-sky-600" />
                Tambah Perangkat Jaringan
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddDevice} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Node / Hostname
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={category === 'olt' ? 'cth. OLT-GPON-Wilayah-Barat' : 'cth. BTS-Sektoral-RT05'}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      const cat = e.target.value as DeviceCategory;
                      setCategory(cat);
                      if (cat === 'olt') setModel('HSGQ E04 / ZTE C320 OLT');
                    }}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="router">Router MikroTik</option>
                    <option value="olt">OLT EPON / GPON</option>
                    <option value="ap">BTS / Access Point</option>
                    <option value="switch">Switch Manageable</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    IP Address
                  </label>
                  <input
                    required
                    value={ipAddress}
                    onChange={(e) => setIpAddress(e.target.value)}
                    placeholder="10.10.1.15"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              {category === 'olt' && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Tipe PON
                    </label>
                    <select
                      value={ponType}
                      onChange={(e) => setPonType(e.target.value as 'EPON' | 'GPON')}
                      className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="EPON">EPON</option>
                      <option value="GPON">GPON</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Protokol
                    </label>
                    <select
                      value={oltProtocol}
                      onChange={(e) =>
                        setOltProtocol(e.target.value as 'Telnet' | 'SNMPv2' | 'Web-API' | 'SSH')
                      }
                      className="w-full px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      <option value="Telnet">Telnet</option>
                      <option value="SNMPv2">SNMPv2</option>
                      <option value="Web-API">Web-API</option>
                      <option value="SSH">SSH</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Port
                    </label>
                    <input
                      type="number"
                      value={oltPort}
                      onChange={(e) => setOltPort(Number(e.target.value))}
                      className="w-full px-2.5 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Model Hardware
                </label>
                <input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Lokasi Pemasangan
                </label>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="cth. Rak Server NOC / Tower RT 05"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan Perangkat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
