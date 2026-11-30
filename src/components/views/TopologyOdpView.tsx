import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  Network,
  Plus,
  Router,
  Search,
  ShieldAlert,
  Terminal,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { NocState, OdcNode, OdpNode, PPPoECustomer } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { BeeIcon } from '../BeeIcon';

interface TopologyOdpViewProps {
  state: NocState;
  onRefresh: () => void;
  onSelectCustomer: (customerId: string) => void;
}

interface TraceHop {
  tier: string;
  node: string;
  detail: string;
  status: 'active' | 'warning' | 'loss';
}

interface TraceResult {
  customerId: string;
  overallStatus: 'active' | 'warning' | 'loss';
  hops: TraceHop[];
}

export const TopologyOdpView: React.FC<TopologyOdpViewProps> = ({
  state,
  onRefresh,
  onSelectCustomer,
}) => {
  const [selectedOdpId, setSelectedOdpId] = useState<string>(state.odps[0]?.id || 'odp-01');
  const [selectedOdcId, setSelectedOdcId] = useState<string>(state.odcs?.[0]?.id || 'odc-01');
  const [expandedOdps, setExpandedOdps] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    state.odps.forEach((o) => {
      initial[o.id] = true;
    });
    return initial;
  });
  const [pathFilter, setPathFilter] = useState<'all' | 'active' | 'loss'>('all');
  const [search, setSearch] = useState('');

  const [traceResult, setTraceResult] = useState<TraceResult | null>(null);
  const [tracingId, setTracingId] = useState<string | null>(null);

  const [showAddOdp, setShowAddOdp] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [area, setArea] = useState('RT 05 / RW 03');
  const [ponPort, setPonPort] = useState('PON 4');
  const [odcIdInput, setOdcIdInput] = useState(state.odcs?.[0]?.id || 'odc-01');
  const [splitterRatio, setSplitterRatio] = useState<'1:4' | '1:8' | '1:16'>('1:8');

  const [showAddOdc, setShowAddOdc] = useState(false);
  const [odcCode, setOdcCode] = useState('');
  const [odcName, setOdcName] = useState('');
  const [odcPon, setOdcPon] = useState('PON 4');
  const [odcSplitter, setOdcSplitter] = useState<'1:2' | '1:4' | '1:8'>('1:4');

  const odcs: OdcNode[] = state.odcs || [];
  const coreRouter = state.routers.find((r) => r.id === 'rtr-core-01') || state.routers[0];

  const selectedOdp: OdpNode | undefined =
    state.odps.find((o) => o.id === selectedOdpId) || state.odps[0];
  const activeOdc: OdcNode | undefined =
    odcs.find((d) => d.id === (selectedOdp?.odcId || selectedOdcId)) || odcs[0];

  const isPathActive = (c: PPPoECustomer) =>
    c.status === 'active' &&
    c.ontConfigStatus === 'configured' &&
    c.opticalDbm >= state.settings.alertThresholdDbm;

  const allPaths = useMemo(() => {
    return state.customers.map((c) => {
      const odp = state.odps.find((o) => o.id === c.odpId);
      const odc = odcs.find((d) => d.id === odp?.odcId) || odcs[0];
      const router =
        state.routers.find((r) => r.id === (odc?.routerId || 'rtr-core-01')) || state.routers[0];
      const offline = c.status === 'offline' || c.ontConfigStatus !== 'configured';
      const highDbm = c.opticalDbm < state.settings.alertThresholdDbm;
      const isolated = c.status === 'isolated';
      const health: 'active' | 'warning' | 'loss' = offline
        ? 'loss'
        : highDbm || isolated
        ? 'warning'
        : 'active';

      return { customer: c, odp, odc, router, health, offline, highDbm, isolated };
    });
  }, [state.customers, state.odps, odcs, state.routers, state.settings.alertThresholdDbm]);

  const activePathsCount = allPaths.filter((p) => p.health === 'active').length;
  const lossOrWarnPathsCount = allPaths.filter((p) => p.health !== 'active').length;

  const odpCustomers = useMemo(() => {
    if (!selectedOdp) return [];
    const list = state.customers.filter((c) => c.odpId === selectedOdp.id);
    if (pathFilter === 'active') return list.filter(isPathActive);
    if (pathFilter === 'loss') return list.filter((c) => !isPathActive(c));
    return list;
  }, [selectedOdp, state.customers, pathFilter]);

  // ODP containers with customers embedded directly inside each ODP data block
  const odpDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.odps
      .map((odp) => {
        const odc = odcs.find((d) => d.id === odp.odcId) || odcs[0];
        const router =
          state.routers.find((r) => r.id === (odc?.routerId || 'rtr-core-01')) || state.routers[0];
        const allCust = state.customers
          .filter((c) => c.odpId === odp.id)
          .sort((a, b) => a.odpPort - b.odpPort);

        const filteredCust = allCust.filter((c) => {
          if (pathFilter === 'active' && !isPathActive(c)) return false;
          if (pathFilter === 'loss' && isPathActive(c)) return false;
          if (!q) return true;
          return (
            c.name.toLowerCase().includes(q) ||
            c.username.toLowerCase().includes(q) ||
            c.ontSn.toLowerCase().includes(q) ||
            (c.ontIpAddress || c.ipAddress).includes(q) ||
            odp.code.toLowerCase().includes(q) ||
            odp.name.toLowerCase().includes(q) ||
            (odc?.code.toLowerCase().includes(q) ?? false)
          );
        });

        const activeCount = allCust.filter(isPathActive).length;
        const lossCount = allCust.length - activeCount;

        return {
          odp,
          odc,
          router,
          customers: filteredCust,
          totalCount: allCust.length,
          activeCount,
          lossCount,
        };
      })
      .filter((item) => {
        if (!q && pathFilter === 'all') return true;
        const matchesOdpHeader =
          q &&
          (item.odp.code.toLowerCase().includes(q) ||
            item.odp.name.toLowerCase().includes(q) ||
            item.odp.area.toLowerCase().includes(q));
        return item.customers.length > 0 || Boolean(matchesOdpHeader);
      });
  }, [state.odps, state.customers, odcs, state.routers, search, pathFilter]);

  const handleTracePath = async (customer: PPPoECustomer) => {
    setTracingId(customer.id);
    if (customer.odpId) setSelectedOdpId(customer.odpId);
    try {
      const res = await apiFetch('/api/topology/trace', {
        method: 'POST',
        body: JSON.stringify({ customerId: customer.id }),
      });
      if (res.ok) {
        const data: TraceResult = await res.json();
        setTraceResult(data);
        onRefresh();
      }
    } finally {
      setTracingId(null);
    }
  };

  const handleAddOdp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    await apiFetch('/api/odps', {
      method: 'POST',
      body: JSON.stringify({ code, name, area, ponPort, splitterRatio, odcId: odcIdInput }),
    });
    setCode('');
    setName('');
    setShowAddOdp(false);
    onRefresh();
  };

  const handleAddOdc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!odcCode.trim() || !odcName.trim()) return;
    await apiFetch('/api/odcs', {
      method: 'POST',
      body: JSON.stringify({
        code: odcCode,
        name: odcName,
        ponPort: odcPon,
        splitterRatio: odcSplitter,
        routerId: coreRouter?.id || 'rtr-core-01',
      }),
    });
    setOdcCode('');
    setOdcName('');
    setShowAddOdc(false);
    onRefresh();
  };

  const toggleOdpExpand = (id: string) => {
    setExpandedOdps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const displayedOdps = state.odps.slice(0, 6);
  const displayedCustomers = odpCustomers.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Header + Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BeeIcon className="w-5 h-5 shrink-0" />
            Topologi & Data ODP: RouterOS (MikroTik) → ODC → ODP (Pelanggan)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Data pelanggan tersusun langsung di dalam setiap data ODP untuk akses cepat jalur aktif/loss dari MikroTik hingga ONT.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => setShowAddOdc(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah ODC
          </button>
          <button
            onClick={() => setShowAddOdp(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Tambah Titik ODP
          </button>
        </div>
      </div>

      {/* Monitoring Filter Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Rantai Infrastruktur</span>
          <div className="mt-1 text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {odcs.length} ODC · {state.odps.length} ODP
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            RouterOS {coreRouter?.osVersion || 'v7'}
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Jalur Pelanggan</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {allPaths.length}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">Terhubung ke ODP</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Jalur Aktif (Optimal)</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {activePathsCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">Link normal & PPPoE up</span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Jalur Loss / Anomali</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
            {lossOrWarnPathsCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            LOS, Isolir, atau dBm tinggi
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          {[
            { id: 'all', label: `Semua Jalur (${allPaths.length})` },
            { id: 'active', label: `Jalur Aktif (${activePathsCount})` },
            { id: 'loss', label: `Jalur Loss / Anomali (${lossOrWarnPathsCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setPathFilter(tab.id as 'all' | 'active' | 'loss')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                pathFilter === tab.id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ODP, ODC, pelanggan, IP..."
            className="pl-9 pr-3 py-2 w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      </div>

      {/* 4-Tier Interactive Topology SVG + Selected ODP Data (with embedded customers) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 overflow-x-auto">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 min-w-[760px]">
            <span>1. RouterOS (MikroTik)</span>
            <span>2. ODC Cabinet</span>
            <span>3. ODP Splitter</span>
            <span>4. Pelanggan (ONT)</span>
          </div>

          <svg viewBox="0 0 880 390" className="w-full min-w-[760px] h-auto select-none">
            {/* Links: RouterOS -> ODCs */}
            {odcs.map((odc, oIdx) => {
              const odcY = 95 + oIdx * 155;
              const isHighlighted = activeOdc?.id === odc.id;
              const strokeColor =
                odc.status === 'los'
                  ? '#dc2626'
                  : odc.status === 'warning'
                  ? '#d97706'
                  : isHighlighted
                  ? '#0284c7'
                  : '#94a3b8';
              return (
                <path
                  key={`rtr-odc-${odc.id}`}
                  d={`M 175 185 C 205 185, 205 ${odcY + 34}, 235 ${odcY + 34}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isHighlighted ? 2.6 : 1.8}
                />
              );
            })}

            {/* Links: ODC -> ODPs */}
            {displayedOdps.map((odp, idx) => {
              const parentOdcIdx = Math.max(
                0,
                odcs.findIndex((d) => d.id === odp.odcId)
              );
              const odcY = 95 + parentOdcIdx * 155 + 34;
              const odpY = 26 + idx * 60 + 24;
              const isSelected = odp.id === selectedOdp?.id;
              const strokeColor =
                odp.status === 'los'
                  ? '#dc2626'
                  : odp.status === 'warning'
                  ? '#d97706'
                  : isSelected
                  ? '#0284c7'
                  : '#94a3b8';
              return (
                <path
                  key={`odc-odp-${odp.id}`}
                  d={`M 390 ${odcY} C 415 ${odcY}, 415 ${odpY}, 440 ${odpY}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={isSelected ? 2.6 : 1.6}
                />
              );
            })}

            {/* Links: Selected ODP -> Connected Customers */}
            {selectedOdp &&
              displayedCustomers.map((cust, cIdx) => {
                const selectedIdx = Math.max(
                  0,
                  displayedOdps.findIndex((o) => o.id === selectedOdp.id)
                );
                const odpY = 26 + selectedIdx * 60 + 24;
                const custY = 30 + cIdx * 70 + 26;
                const offline = cust.status === 'offline' || cust.ontConfigStatus !== 'configured';
                const warn =
                  cust.status === 'isolated' || cust.opticalDbm < state.settings.alertThresholdDbm;
                const strokeColor = offline ? '#e11d48' : warn ? '#d97706' : '#10b981';

                return (
                  <path
                    key={`odp-cust-${cust.id}`}
                    d={`M 605 ${odpY} C 632 ${odpY}, 632 ${custY}, 660 ${custY}`}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.2"
                    strokeDasharray={offline ? '5 4' : undefined}
                  />
                );
              })}

            {/* Tier 1: RouterOS (MikroTik) Nodes */}
            <g transform="translate(15, 75)">
              <rect
                width="160"
                height="66"
                rx="8"
                className="fill-slate-50 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1.4"
              />
              <text x="12" y="23" className="fill-slate-900 dark:fill-slate-100 text-[11px] font-semibold">
                Upstream ISP Gateway
              </text>
              <text x="12" y="39" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono">
                Biznet 300M + Backup
              </text>
              <text x="12" y="54" className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-mono">
                Link Aktif · BGP/NAT
              </text>
            </g>
            <line x1="95" y1="141" x2="95" y2="152" stroke="#0284c7" strokeWidth="2.2" />

            <g transform="translate(15, 152)">
              <rect
                width="160"
                height="74"
                rx="8"
                className="fill-sky-50 dark:fill-sky-950/60 stroke-sky-600"
                strokeWidth="2"
              />
              <text x="12" y="22" className="fill-slate-900 dark:fill-slate-100 text-[11px] font-bold">
                RouterOS (MikroTik)
              </text>
              <text x="12" y="38" className="fill-sky-700 dark:fill-sky-300 text-[10px] font-mono">
                {coreRouter?.name || 'CCR1036-Core'}
              </text>
              <text x="12" y="53" className="fill-slate-600 dark:fill-slate-400 text-[10px] font-mono">
                {coreRouter?.ipAddress || '10.10.0.1'} · {coreRouter?.pingMs ?? 1.2} ms
              </text>
              <text x="12" y="66" className="fill-emerald-600 dark:fill-emerald-400 text-[9.5px] font-mono">
                {coreRouter?.osVersion || 'RouterOS 7.15'} · CPU {coreRouter?.cpuLoad ?? 24}%
              </text>
            </g>

            {/* Secondary Hotspot RouterOS */}
            <line x1="95" y1="226" x2="95" y2="255" stroke="#10b981" strokeWidth="1.8" strokeDasharray="4 3" />
            <g transform="translate(15, 255)">
              <rect
                width="160"
                height="58"
                rx="8"
                className="fill-slate-50 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1.4"
              />
              <text x="12" y="22" className="fill-slate-900 dark:fill-slate-100 text-[11px] font-semibold">
                RB4011 Hotspot & BTS
              </text>
              <text x="12" y="38" className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono">
                10.10.0.2 · Distribusi
              </text>
            </g>

            {/* Tier 2: ODC Nodes */}
            {odcs.map((odc, oIdx) => {
              const odcY = 95 + oIdx * 155;
              const isSelected = activeOdc?.id === odc.id;
              return (
                <g
                  key={odc.id}
                  transform={`translate(235, ${odcY})`}
                  onClick={() => {
                    setSelectedOdcId(odc.id);
                    const firstChild = state.odps.find((o) => o.odcId === odc.id);
                    if (firstChild) setSelectedOdpId(firstChild.id);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    width="155"
                    height="68"
                    rx="8"
                    className={
                      isSelected
                        ? 'fill-amber-50 dark:fill-amber-950/40 stroke-amber-500'
                        : 'fill-slate-900 dark:fill-slate-800 stroke-slate-700'
                    }
                    strokeWidth={isSelected ? '2' : '1.4'}
                  />
                  <text
                    x="11"
                    y="21"
                    className={`text-[11px] font-mono font-bold ${
                      isSelected ? 'fill-slate-900 dark:fill-slate-100' : 'fill-white'
                    }`}
                  >
                    {odc.code}
                  </text>
                  <text
                    x="11"
                    y="37"
                    className={`text-[10px] ${
                      isSelected ? 'fill-slate-600 dark:fill-slate-300' : 'fill-slate-300'
                    }`}
                  >
                    {odc.ponPort} · Splitter {odc.splitterRatio}
                  </text>
                  <text
                    x="11"
                    y="54"
                    className={`text-[10px] font-mono font-semibold ${
                      odc.status === 'warning'
                        ? 'fill-amber-500'
                        : odc.status === 'los'
                        ? 'fill-rose-500'
                        : 'fill-emerald-500'
                    }`}
                  >
                    Feeder {odc.avgDbm.toFixed(1)} dBm · {odc.status === 'normal' ? 'Aktif' : 'Warning'}
                  </text>
                </g>
              );
            })}

            {/* Tier 3: ODP Nodes */}
            {displayedOdps.map((odp, idx) => {
              const odpY = 26 + idx * 60;
              const used = state.customers.filter((c) => c.odpId === odp.id).length;
              const isSelected = odp.id === selectedOdp?.id;
              return (
                <g
                  key={odp.id}
                  transform={`translate(440, ${odpY})`}
                  onClick={() => setSelectedOdpId(odp.id)}
                  className="cursor-pointer"
                >
                  <rect
                    width="165"
                    height="48"
                    rx="7"
                    className={
                      isSelected
                        ? 'fill-sky-50 dark:fill-sky-950/60 stroke-sky-600'
                        : 'fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700 hover:stroke-sky-400'
                    }
                    strokeWidth={isSelected ? '2' : '1.3'}
                  />
                  <text
                    x="10"
                    y="19"
                    className="fill-slate-900 dark:fill-slate-100 text-[10.5px] font-mono font-bold"
                  >
                    {odp.code}
                  </text>
                  <text
                    x="10"
                    y="36"
                    className={`text-[9.5px] font-mono font-semibold ${
                      odp.status === 'warning'
                        ? 'fill-amber-600 dark:fill-amber-400'
                        : odp.status === 'los'
                        ? 'fill-rose-600 dark:fill-rose-400'
                        : 'fill-emerald-600 dark:fill-emerald-400'
                    }`}
                  >
                    P{used}/{odp.totalPorts} · {odp.avgDbm.toFixed(1)} dBm
                  </text>
                </g>
              );
            })}

            {/* Tier 4: Pelanggan (ONT) Nodes under Selected ODP */}
            {displayedCustomers.length === 0 ? (
              <g transform="translate(660, 150)">
                <rect
                  width="200"
                  height="64"
                  rx="8"
                  className="fill-slate-50 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700"
                  strokeDasharray="4 3"
                />
                <text x="14" y="29" className="fill-slate-500 text-[10.5px] font-medium">
                  Tidak ada jalur pelanggan
                </text>
                <text x="14" y="45" className="fill-slate-400 text-[9.5px]">
                  pada filter {pathFilter === 'loss' ? 'Loss' : 'Aktif'} di ODP ini
                </text>
              </g>
            ) : (
              displayedCustomers.map((cust, cIdx) => {
                const custY = 30 + cIdx * 70;
                const offline = cust.status === 'offline' || cust.ontConfigStatus !== 'configured';
                const warn =
                  cust.status === 'isolated' || cust.opticalDbm < state.settings.alertThresholdDbm;
                return (
                  <g
                    key={cust.id}
                    transform={`translate(660, ${custY})`}
                    onClick={() => handleTracePath(cust)}
                    className="cursor-pointer"
                  >
                    <rect
                      width="205"
                      height="54"
                      rx="7"
                      className={
                        offline
                          ? 'fill-rose-50 dark:fill-rose-950/40 stroke-rose-500'
                          : warn
                          ? 'fill-amber-50 dark:fill-amber-950/30 stroke-amber-500'
                          : 'fill-emerald-50/60 dark:fill-emerald-950/25 stroke-emerald-500'
                      }
                      strokeWidth="1.5"
                    />
                    <text
                      x="10"
                      y="20"
                      className="fill-slate-900 dark:fill-slate-100 text-[10.5px] font-semibold"
                    >
                      P{cust.odpPort} · {cust.name.slice(0, 19)}
                    </text>
                    <text x="10" y="34" className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono">
                      {cust.ontModel} · {cust.ontSn}
                    </text>
                    <text
                      x="10"
                      y="47"
                      className={`text-[9.5px] font-mono font-semibold ${
                        offline
                          ? 'fill-rose-600 dark:fill-rose-400'
                          : warn
                          ? 'fill-amber-600 dark:fill-amber-400'
                          : 'fill-emerald-600 dark:fill-emerald-400'
                      }`}
                    >
                      {offline
                        ? 'LOSS / TERPUTUS'
                        : cust.status === 'isolated'
                        ? `ISOLIR · ${cust.opticalDbm.toFixed(1)} dBm`
                        : `AKTIF · ${cust.opticalDbm.toFixed(1)} dBm · ↓${cust.rxMbps.toFixed(1)}M`}
                    </text>
                  </g>
                );
              })
            )}
          </svg>
        </div>

        {/* Trace Diagnostic + Quick Selected ODP */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col space-y-5">
          {traceResult ? (
            <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-sky-600" />
                  Hasil Trace Jalur Optik
                </span>
                <button
                  onClick={() => setTraceResult(null)}
                  className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  Tutup
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                {traceResult.hops.map((hop, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs">
                    <div className="mt-0.5 shrink-0">
                      {hop.status === 'active' && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                      )}
                      {hop.status === 'warning' && (
                        <AlertTriangle className="w-4 h-4 text-amber-500" />
                      )}
                      {hop.status === 'loss' && <WifiOff className="w-4 h-4 text-rose-500" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {hop.tier}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {hop.node}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {hop.detail}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <button
                onClick={() => onSelectCustomer(traceResult.customerId)}
                className="mt-3 w-full py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
              >
                Buka View Pelanggan & Console ONT
              </button>
            </div>
          ) : null}

          {selectedOdp ? (
            <div className="flex-1 flex flex-col">
              <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                    {activeOdc?.code || 'ODC'} → {selectedOdp.code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      selectedOdp.status === 'normal'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : selectedOdp.status === 'warning'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {selectedOdp.status === 'normal' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {selectedOdp.status === 'warning' && <AlertTriangle className="w-3.5 h-3.5" />}
                    {selectedOdp.status === 'los' && <WifiOff className="w-3.5 h-3.5" />}
                    {selectedOdp.status === 'normal'
                      ? 'Optik Normal'
                      : selectedOdp.status === 'warning'
                      ? 'Redaman Tinggi'
                      : 'Gangguan LOS'}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                  {selectedOdp.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedOdp.area} · {selectedOdp.ponPort} · Splitter {selectedOdp.splitterRatio}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 py-3 border-b border-slate-100 dark:border-slate-800 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Kapasitas Port</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {state.customers.filter((c) => c.odpId === selectedOdp.id).length} /{' '}
                    {selectedOdp.totalPorts} Port
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Rata-Rata Redaman</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {selectedOdp.avgDbm.toFixed(1)} dBm
                  </span>
                </div>
              </div>

              <div className="mt-3 flex-1">
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Pelanggan di Dalam {selectedOdp.code} ({odpCustomers.length})
                </h4>
                {odpCustomers.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Tidak ada pelanggan yang cocok pada ODP ini.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {odpCustomers.map((c) => (
                      <div
                        key={c.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          onClick={() => handleTracePath(c)}
                          className="min-w-0 text-left hover:text-sky-600 transition-colors"
                        >
                          <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            Port {c.odpPort} · {c.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                            {c.username} · {c.ontIpAddress || c.ipAddress}
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`font-mono tabular-nums ${
                              c.status === 'offline'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : c.opticalDbm < state.settings.alertThresholdDbm
                                ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {c.status === 'offline' ? 'LOS' : `${c.opticalDbm.toFixed(1)} dBm`}
                          </span>
                          <button
                            onClick={() => onSelectCustomer(c.id)}
                            title="View Pelanggan & Console ONT"
                            className="p-1 text-slate-400 hover:text-sky-600"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Data ODP dengan Daftar Pelanggan di Dalamnya */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Router className="w-4 h-4 text-sky-600" />
              Data ODP & Pelanggan di Dalamnya (RouterOS → ODC → ODP → Pelanggan)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Setiap kartu ODP menampilkan seluruh pelanggan terpasang di port splitter-nya beserta monitoring jalur aktif/loss.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {odpDirectory.length} ODP ditampilkan
          </span>
        </div>

        <div className="space-y-4">
          {odpDirectory.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              Tidak ada ODP atau pelanggan yang cocok dengan filter pencarian.
            </div>
          ) : (
            odpDirectory.map(({ odp, odc, router, customers, totalCount, activeCount, lossCount }) => {
              const isOpen = expandedOdps[odp.id] !== false;
              return (
                <div
                  key={odp.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
                >
                  {/* ODP Header Row */}
                  <div
                    onClick={() => {
                      toggleOdpExpand(odp.id);
                      setSelectedOdpId(odp.id);
                    }}
                    className="px-5 py-4 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        aria-label="Toggle isi pelanggan ODP"
                        className="mt-0.5 text-slate-500 dark:text-slate-400"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                          <span className="text-sky-600 dark:text-sky-400 font-semibold">
                            {router?.name.split('-')[0] || 'CCR1036'}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span className="text-slate-700 dark:text-slate-300">
                            {odc?.code || 'ODC-RW03-A'}
                          </span>
                          <ArrowRight className="w-3 h-3 text-slate-400" />
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {odp.code}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {odp.name}{' '}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            · {odp.area} · {odp.ponPort} · Splitter {odp.splitterRatio}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums pl-7 md:pl-0">
                      <span className="text-slate-600 dark:text-slate-300">
                        Port {totalCount}/{odp.totalPorts}
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {activeCount} Aktif
                      </span>
                      {lossCount > 0 && (
                        <span className="text-rose-600 dark:text-rose-400 font-semibold">
                          {lossCount} Loss/Anomali
                        </span>
                      )}
                      <span
                        className={
                          odp.status === 'warning'
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : odp.status === 'los'
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        Avg {odp.avgDbm.toFixed(1)} dBm
                      </span>
                    </div>
                  </div>

                  {/* Embedded Customers Inside This ODP */}
                  {isOpen && (
                    <div className="overflow-x-auto">
                      {customers.length === 0 ? (
                        <div className="px-5 py-6 text-xs text-slate-500 dark:text-slate-400">
                          Belum ada pelanggan di dalam {odp.code} yang sesuai filter.
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              <th className="py-2.5 px-5">Port</th>
                              <th className="py-2.5 px-4">Pelanggan & Alamat</th>
                              <th className="py-2.5 px-4">Akun PPPoE & IP Modem</th>
                              <th className="py-2.5 px-4">Modem ONT</th>
                              <th className="py-2.5 px-4 text-right">Redaman / Suhu</th>
                              <th className="py-2.5 px-4 text-right">Trafik</th>
                              <th className="py-2.5 px-4">Status Jalur</th>
                              <th className="py-2.5 px-5 text-right">Monitoring</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                            {customers.map((c) => {
                              const offline =
                                c.status === 'offline' || c.ontConfigStatus !== 'configured';
                              const highDbm = c.opticalDbm < state.settings.alertThresholdDbm;
                              const isolated = c.status === 'isolated';
                              const active = !offline && !highDbm && !isolated;
                              const ontIp = c.ontIpAddress || c.ipAddress;

                              return (
                                <tr
                                  key={c.id}
                                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                                >
                                  <td className="py-3 px-5 font-mono font-bold text-slate-700 dark:text-slate-300">
                                    P{c.odpPort}
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                                      {c.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      {c.address} · WA {c.phone}
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 font-mono">
                                    <div className="text-slate-900 dark:text-slate-100">
                                      {c.username}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => onSelectCustomer(c.id)}
                                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline text-[11px]"
                                    >
                                      <Terminal className="w-3 h-3" />
                                      {ontIp}
                                    </button>
                                  </td>
                                  <td className="py-3 px-4 font-mono">
                                    <div className="text-slate-800 dark:text-slate-200">
                                      {c.ontModel} ({c.ponType || 'EPON'})
                                    </div>
                                    <div className="text-[11px] text-slate-500">SN: {c.ontSn}</div>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                                    <div
                                      className={
                                        offline
                                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                          : highDbm
                                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                          : 'text-emerald-600 dark:text-emerald-400 font-medium'
                                      }
                                    >
                                      {offline ? 'LOS' : `${c.opticalDbm.toFixed(1)} dBm`}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {(c.ontTemperatureC ?? 43).toFixed(1)} °C
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                                    <div className="text-sky-600 dark:text-sky-400">
                                      ↓ {c.rxMbps.toFixed(1)}M
                                    </div>
                                    <div className="text-emerald-600 dark:text-emerald-400">
                                      ↑ {c.txMbps.toFixed(1)}M
                                    </div>
                                  </td>
                                  <td className="py-3 px-4 font-medium">
                                    {active && (
                                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Aktif
                                      </span>
                                    )}
                                    {offline && (
                                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                                        <WifiOff className="w-3.5 h-3.5" />
                                        Loss / Putus
                                      </span>
                                    )}
                                    {!offline && isolated && (
                                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                        <ShieldAlert className="w-3.5 h-3.5" />
                                        Terisolir
                                      </span>
                                    )}
                                    {!offline && !isolated && highDbm && (
                                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        Redaman Tinggi
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 px-5 text-right">
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        onClick={() => handleTracePath(c)}
                                        disabled={tracingId === c.id}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-md whitespace-nowrap shrink-0"
                                      >
                                        <Activity className="w-3.5 h-3.5" />
                                        {tracingId === c.id ? '...' : 'Trace'}
                                      </button>
                                      <button
                                        onClick={() => onSelectCustomer(c.id)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap shrink-0"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                        View
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add ODC Modal */}
      {showAddOdc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Network className="w-4 h-4 text-amber-500" />
                Tambah Titik ODC Baru
              </h3>
              <button onClick={() => setShowAddOdc(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddOdc} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kode ODC
                  </label>
                  <input
                    required
                    value={odcCode}
                    onChange={(e) => setOdcCode(e.target.value)}
                    placeholder="ODC-RW03-C"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Splitter ODC
                  </label>
                  <select
                    value={odcSplitter}
                    onChange={(e) => setOdcSplitter(e.target.value as '1:2' | '1:4' | '1:8')}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="1:2">1:2</option>
                    <option value="1:4">1:4</option>
                    <option value="1:8">1:8</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama & Lokasi ODC
                </label>
                <input
                  required
                  value={odcName}
                  onChange={(e) => setOdcName(e.target.value)}
                  placeholder="cth. ODC Pertigaan Selatan RW 03"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Port PON Feeder OLT
                </label>
                <input
                  value={odcPon}
                  onChange={(e) => setOdcPon(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddOdc(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan ODC
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add ODP Modal */}
      {showAddOdp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Network className="w-4 h-4 text-sky-600" />
                Tambah Titik ODP Baru
              </h3>
              <button onClick={() => setShowAddOdp(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddOdp} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kode ODP
                  </label>
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="ODP-RW03-06"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ODC Induk
                  </label>
                  <select
                    value={odcIdInput}
                    onChange={(e) => setOdcIdInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {odcs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Splitter Ratio
                  </label>
                  <select
                    value={splitterRatio}
                    onChange={(e) => setSplitterRatio(e.target.value as '1:4' | '1:8' | '1:16')}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="1:4">1:4 (4 Port)</option>
                    <option value="1:8">1:8 (8 Port)</option>
                    <option value="1:16">1:16 (16 Port)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Port PON OLT
                  </label>
                  <input
                    value={ponPort}
                    onChange={(e) => setPonPort(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Tiang / Patokan Lokasi
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth. ODP Pos Kamling RT 05"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Wilayah RT/RW
                </label>
                <input
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddOdp(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan ODP
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
