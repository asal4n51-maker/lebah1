import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  HardDrive,
  Router,
  ShieldAlert,
  Users,
  WifiOff,
} from 'lucide-react';
import type { NocState } from '../../types/noc';
import { formatRupiah, formatUptime } from '../../utils/formatters';
import { LiveTrafficChart } from '../LiveTrafficChart';

interface DashboardOverviewProps {
  state: NocState;
  onNavigate: (tab: string) => void;
  onSelectCustomer: (customerId: string) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  state,
  onNavigate,
  onSelectCustomer,
}) => {
  const [selectedIfaceId, setSelectedIfaceId] = useState<string>(
    state.interfaces[0]?.id || 'if-wan-1'
  );

  const activePppoe = state.customers.filter((c) => c.status === 'active').length;
  const isolatedPppoe = state.customers.filter((c) => c.status === 'isolated').length;
  const offlinePppoe = state.customers.filter((c) => c.status === 'offline').length;
  const totalPppoe = state.customers.length;
  const activeVouchers = state.vouchers.filter((v) => v.status === 'active').length;

  const coreRouter = state.routers.find((r) => r.id === 'rtr-core-01') || state.routers[0];
  const onlineDevices = state.routers.filter((r) => r.status === 'online').length;
  const warningDevices = state.routers.filter((r) => r.status !== 'online').length;

  const paidRevenue = state.invoices
    .filter((i) => i.status === 'paid')
    .reduce((acc, i) => acc + i.amount, 0);
  const unpaidRevenue = state.invoices
    .filter((i) => i.status !== 'paid')
    .reduce((acc, i) => acc + i.amount, 0);

  const activeIface =
    state.interfaces.find((i) => i.id === selectedIfaceId) || state.interfaces[0];

  const highLossOrDbmCustomers = state.customers.filter(
    (c) =>
      c.status === 'offline' ||
      c.status === 'isolated' ||
      c.opticalDbm < state.settings.alertThresholdDbm
  );

  const topConsumers = [...state.customers]
    .filter((c) => c.status === 'active')
    .sort((a, b) => b.rxMbps - a.rxMbps)
    .slice(0, 5);

  const openTickets = state.tickets.filter((t) => t.status !== 'resolved');

  // Donut Chart geometry (Aktif, Offline, Terisolir)
  const donutSize = 168;
  const strokeWidth = 22;
  const radius = (donutSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = [
    {
      id: 'active',
      label: 'Pelanggan Aktif',
      count: activePppoe,
      color: '#10b981',
      textClass: 'text-emerald-600 dark:text-emerald-400',
      dotClass: 'bg-emerald-500',
    },
    {
      id: 'offline',
      label: 'Pelanggan Offline',
      count: offlinePppoe,
      color: '#e11d48',
      textClass: 'text-rose-600 dark:text-rose-400',
      dotClass: 'bg-rose-600',
    },
    {
      id: 'isolated',
      label: 'Pelanggan Terisolir',
      count: isolatedPppoe,
      color: '#d97706',
      textClass: 'text-amber-600 dark:text-amber-400',
      dotClass: 'bg-amber-600',
    },
  ];

  let cumulativeOffset = 0;

  return (
    <div className="space-y-6">
      {/* Row 1: 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pelanggan Aktif</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {activePppoe + activeVouchers}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              sesi online
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{activePppoe} PPPoE</span>
            <span aria-hidden="true">·</span>
            <span>{activeVouchers} Hotspot</span>
            <span aria-hidden="true">·</span>
            <span className={isolatedPppoe > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}>
              {isolatedPppoe} Isolir
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Throughput Core Gateway</span>
            <Activity className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {coreRouter ? coreRouter.rxMbps.toFixed(1) : '0.0'}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">Mbps Rx</span>
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400">
              <ArrowDownRight className="w-3.5 h-3.5" />
              {coreRouter ? coreRouter.rxMbps.toFixed(1) : '0'}M
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <ArrowUpRight className="w-3.5 h-3.5" />
              {coreRouter ? coreRouter.txMbps.toFixed(1) : '0'}M Tx
            </span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Kesehatan Infrastruktur</span>
            <Router className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {onlineDevices}/{state.routers.length}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">perangkat normal</span>
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs">
            {warningDevices > 0 || offlinePppoe > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" />
                {warningDevices} node peringatan · {offlinePppoe} ONT offline
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Semua link & ODP optimal
              </span>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pendapatan Tagihan</span>
            <HardDrive className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatRupiah(paidRevenue)}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Piutang:{' '}
              <strong className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                {formatRupiah(unpaidRevenue)}
              </strong>
            </span>
            <button
              onClick={() => onNavigate('billing')}
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium whitespace-nowrap shrink-0"
            >
              Kelola Tagihan
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Live Traffic Chart + Grafik Donat Status Pelanggan PPPoE */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Grafik Trafik Interface Real-Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeIface?.description || 'Pemantauan Rx/Tx per 4 detik dari RouterOS'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {state.interfaces.map((iface) => (
                <button
                  key={iface.id}
                  onClick={() => setSelectedIfaceId(iface.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activeIface?.id === iface.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {iface.name.split('-').slice(0, 2).join('-')}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            {activeIface && (
              <LiveTrafficChart
                data={activeIface.history}
                capacityMbps={activeIface.capacityMbps}
                height={245}
              />
            )}
          </div>
        </div>

        {/* Grafik Donat Status Pelanggan (Aktif, Offline, Terisolir) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Status Pelanggan PPPoE
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Proporsi Aktif, Offline & Terisolir
              </p>
            </div>
            <button
              onClick={() => onNavigate('customers')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              Kelola PPPoE
            </button>
          </div>

          <div className="my-5 flex items-center justify-center">
            <div className="relative" style={{ width: donutSize, height: donutSize }}>
              <svg
                width={donutSize}
                height={donutSize}
                viewBox={`0 0 ${donutSize} ${donutSize}`}
                className="-rotate-90"
                role="img"
                aria-label="Grafik donat status pelanggan PPPoE aktif, offline, dan terisolir"
              >
                <circle
                  cx={donutSize / 2}
                  cy={donutSize / 2}
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={strokeWidth}
                  className="text-slate-100 dark:text-slate-800"
                />
                {totalPppoe > 0 &&
                  donutSegments.map((seg) => {
                    const fraction = seg.count / totalPppoe;
                    const dashLength = fraction * circumference;
                    const dashOffset = -cumulativeOffset;
                    cumulativeOffset += dashLength;
                    if (seg.count === 0) return null;
                    return (
                      <circle
                        key={seg.id}
                        cx={donutSize / 2}
                        cy={donutSize / 2}
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={`${dashLength} ${circumference}`}
                        strokeDashoffset={dashOffset}
                        strokeLinecap="butt"
                        className="transition-all duration-500"
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {totalPppoe}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total Cust
                </span>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 text-xs">
            {donutSegments.map((seg) => {
              const pct = totalPppoe > 0 ? Math.round((seg.count / totalPppoe) * 100) : 0;
              return (
                <button
                  key={seg.id}
                  onClick={() => onNavigate('customers')}
                  className="w-full py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/40 -mx-2 px-2 rounded-md transition-colors"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
                    <span className={`w-2.5 h-2.5 rounded-xs ${seg.dotClass}`} />
                    {seg.label}
                  </span>
                  <span className="font-mono tabular-nums">
                    <strong className={seg.textClass}>{seg.count}</strong>
                    <span className="text-slate-400 dark:text-slate-500 ml-1.5">({pct}%)</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 3: Router & BTS Health List + Peringatan Pelanggan & Optik */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Status Router & BTS
            </h2>
            <button
              onClick={() => onNavigate('infrastructure')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              Semua Node
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {state.routers.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {r.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>{r.ipAddress}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.pingMs} ms</span>
                    <span aria-hidden="true">·</span>
                    <span>Up {formatUptime(r.uptimeSeconds)}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="flex items-center justify-end gap-1.5 text-xs font-mono tabular-nums">
                    <Cpu className="w-3.5 h-3.5 text-slate-400" />
                    <span
                      className={
                        r.cpuLoad > 70
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : r.cpuLoad > 50
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-slate-700 dark:text-slate-300'
                      }
                    >
                      {r.cpuLoad}%
                    </span>
                  </div>
                  <div className="text-[11px] font-medium mt-0.5">
                    {r.status === 'online' && (
                      <span className="text-emerald-600 dark:text-emerald-400">Normal</span>
                    )}
                    {r.status === 'warning' && (
                      <span className="text-amber-600 dark:text-amber-400">
                        Loss {r.packetLoss}%
                      </span>
                    )}
                    {r.status === 'offline' && (
                      <span className="text-rose-600 dark:text-rose-400">Terputus</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Peringatan Redaman & Pelanggan Bermasalah */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Peringatan Pelanggan & Optik
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {highLossOrDbmCustomers.length} perhatian
            </span>
          </div>
          {highLossOrDbmCustomers.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Tidak ada anomali redaman atau pelanggan offline.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {highLossOrDbmCustomers.map((c) => (
                <button
                  key={c.id}
                  onClick={() => onSelectCustomer(c.id)}
                  className="w-full text-left py-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      {c.username} · {c.opticalDbm} dBm · {(c.ontTemperatureC ?? 43).toFixed(1)}°C
                    </p>
                  </div>
                  <div className="shrink-0 text-xs font-medium">
                    {c.status === 'offline' && (
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        <WifiOff className="w-3.5 h-3.5" />
                        LOS / Offline
                      </span>
                    )}
                    {c.status === 'isolated' && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Terisolir
                      </span>
                    )}
                    {c.status === 'active' && c.opticalDbm < state.settings.alertThresholdDbm && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Redaman Tinggi
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: Top Bandwidth Consumers + Open Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Konsumsi Bandwidth Live */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Top Trafik PPPoE Aktif
            </h2>
            <button
              onClick={() => onNavigate('customers')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              Lihat Semua
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {topConsumers.map((c) => {
              const pkg = state.packages.find((p) => p.id === c.packageId);
              const pct = Math.min(100, Math.round((c.rxMbps / (pkg?.downloadMbps || 20)) * 100));
              return (
                <button
                  key={c.id}
                  onClick={() => onSelectCustomer(c.id)}
                  className="w-full text-left py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {c.name}
                    </span>
                    <span className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 shrink-0">
                      {c.rxMbps.toFixed(1)} / {pkg?.downloadMbps ?? 20} Mbps
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-600 dark:bg-sky-500 rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tiket Gangguan Terbuka */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tiket Gangguan Berjalan
            </h2>
            <button
              onClick={() => onNavigate('tickets')}
              className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
            >
              Kelola Tiket
            </button>
          </div>
          {openTickets.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Semua tiket gangguan telah diselesaikan.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {openTickets.map((t) => (
                <div key={t.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {t.ticketNo} · {t.category}
                    </span>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        t.priority === 'high'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {t.status === 'in_progress' ? 'Diproses' : 'Terbuka'}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                    {t.customerName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {t.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
