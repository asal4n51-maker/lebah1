import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Network,
  Receipt,
  RefreshCw,
  Router,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  Sun,
  Ticket,
  UserCheck,
  UserCog,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { NocState, UserAccountPublic } from './types/noc';
import { apiFetch, getAuthToken, setAuthToken } from './utils/api';
import { BeeIcon, FlyingBeesBackdrop, GoldenHoneycombCluster } from './components/BeeIcon';
import { DashboardOverview } from './components/views/DashboardOverview';
import { RegistrationsView } from './components/views/RegistrationsView';
import { InfrastructureView } from './components/views/InfrastructureView';
import { VpnMikrotikView } from './components/views/VpnMikrotikView';
import { AutoSyncMikrotikView } from './components/views/AutoSyncMikrotikView';
import { CustomersView } from './components/views/CustomersView';
import { HotspotVoucherView } from './components/views/HotspotVoucherView';
import { TopologyOdpView } from './components/views/TopologyOdpView';
import { BillingView } from './components/views/BillingView';
import { TicketsLogsView } from './components/views/TicketsLogsView';
import { SettingsView } from './components/views/SettingsView';
import { DeveloperView } from './components/views/DeveloperView';
import { AccountProfileView } from './components/views/AccountProfileView';

const BASE_NAV_ITEMS = [
  { id: 'dashboard', label: 'Ringkasan NOC', icon: LayoutDashboard },
  { id: 'registrations', label: 'Registrasi & Aktivasi', icon: UserCheck },
  { id: 'infrastructure', label: 'Router & BTS', icon: Router },
  { id: 'vpn', label: 'VPN MikroTik', icon: Shield },
  { id: 'autosync', label: 'Sinkron Otomatis', icon: RefreshCw },
  { id: 'customers', label: 'Pelanggan PPPoE', icon: Users },
  { id: 'hotspot', label: 'Hotspot & Voucher', icon: Wifi },
  { id: 'topology', label: 'Topologi & ODP', icon: Network },
  { id: 'billing', label: 'Tagihan & Keuangan', icon: Receipt },
  { id: 'tickets', label: 'Tiket & Log Sistem', icon: Ticket },
  { id: 'settings', label: 'Pengaturan & Paket', icon: Settings },
];

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccountPublic | null>(null);

  // Auth / Bootstrap form state
  const [authFullName, setAuthFullName] = useState('Developer Hachinet');
  const [authUsername, setAuthUsername] = useState('dev');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [state, setState] = useState<NocState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [liveConnected, setLiveConnected] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('hachinet-theme') === 'dark';
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('hachinet-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('hachinet-theme', 'light');
    }
  }, [isDark]);

  const checkAuthStatus = useCallback(async () => {
    try {
      const res = await apiFetch('/api/auth/status');
      const data = await res.json();
      setNeedsBootstrap(Boolean(data.needsBootstrap));
      setCurrentUser(data.user || null);
    } catch {
      setError('Gagal menghubungi server Hachinet NOC.');
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
  }, [checkAuthStatus]);

  const fetchState = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await apiFetch('/api/state');
      if (res.status === 401) {
        setAuthToken(null);
        setCurrentUser(null);
        return;
      }
      if (!res.ok) throw new Error('Gagal memuat data telemetri NOC');
      const data: NocState = await res.json();
      setState(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Koneksi server terputus');
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      setLiveConnected(false);
      return;
    }
    setLoading(true);
    fetchState();

    const controller = new AbortController();
    let fallbackTimer: ReturnType<typeof setInterval> | null = null;

    const startPollingFallback = () => {
      if (fallbackTimer) return;
      fallbackTimer = setInterval(fetchState, 3000);
    };

    const connectLiveStream = async () => {
      try {
        const token = getAuthToken();
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/stream', {
          headers,
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          setLiveConnected(false);
          startPollingFallback();
          return;
        }
        setLiveConnected(true);
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const dataLine = frame
              .split('\n')
              .find((line) => line.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const snapshot: NocState = JSON.parse(dataLine.slice(6));
              setState(snapshot);
              setError(null);
              setLoading(false);
            } catch {
              // ignore malformed chunk
            }
          }
        }
        if (!controller.signal.aborted) {
          setLiveConnected(false);
          startPollingFallback();
        }
      } catch {
        if (!controller.signal.aborted) {
          setLiveConnected(false);
          startPollingFallback();
        }
      }
    };

    connectLiveStream();

    return () => {
      controller.abort();
      if (fallbackTimer) clearInterval(fallbackTimer);
    };
  }, [currentUser, fetchState]);

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: authFullName,
          username: authUsername,
          password: authPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Gagal mengaktifkan akun Developer.');
        return;
      }
      setAuthToken(data.token);
      setCurrentUser(data.user);
      setNeedsBootstrap(false);
      setAuthPassword('');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: authUsername,
          password: authPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Login gagal.');
        return;
      }
      setAuthToken(data.token);
      setCurrentUser(data.user);
      setAuthPassword('');
      setActiveTab('dashboard');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setAuthToken(null);
    setCurrentUser(null);
    setState(null);
    setAuthPassword('');
    checkAuthStatus();
  };

  const handleSelectCustomer = (custId: string | null) => {
    setSelectedCustomerId(custId);
    if (custId && activeTab !== 'customers') {
      setActiveTab('customers');
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-sm text-slate-500">
        Memuat Hachinet NOC...
      </div>
    );
  }

  // First-run Developer setup OR Login Screen
  if (!currentUser) {
    return (
      <div className="relative min-h-screen flex items-center justify-center bg-gradient-to-br from-amber-100/85 via-amber-50/70 to-yellow-100/70 dark:from-slate-950 dark:via-amber-950/25 dark:to-slate-900 p-4 overflow-hidden">
        <FlyingBeesBackdrop />

        <div className="relative z-10 w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-amber-400/70 dark:border-amber-500/45 rounded-2xl shadow-xl shadow-amber-700/15 dark:shadow-black/50 p-6 sm:p-7 space-y-5 overflow-hidden">
          <div className="pointer-events-none absolute -top-6 -right-6 opacity-35 dark:opacity-25">
            <GoldenHoneycombCluster className="w-28 h-28" />
          </div>
          <div className="relative flex items-center justify-between pb-4 border-b border-amber-200/80 dark:border-amber-500/20">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-300/60 via-amber-400/40 to-yellow-500/30 dark:from-amber-500/25 dark:to-amber-700/20 border border-amber-400/60 flex items-center justify-center shrink-0">
                <BeeIcon className="w-7 h-7" animatedWings />
              </div>
              <div>
                <h1 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  Hachinet NOC
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {needsBootstrap
                    ? 'Aktivasi Pertama Akun Developer'
                    : 'Pusat Kendali Jaringan RT/RW Net'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsDark(!isDark)}
              className="p-2 text-slate-500 hover:bg-amber-100/60 dark:hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Ganti tema"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {needsBootstrap ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Buat password awal untuk akun <strong>Developer</strong> agar Anda dapat mengelola seluruh sistem Hachinet dan akun operator lainnya.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Akun Developer
                </label>
                <input
                  required
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username Developer
                </label>
                <input
                  required
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password Baru (Min. 4 karakter)
                </label>
                <input
                  required
                  type="password"
                  minLength={4}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Buat password akun Developer"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {authError && <p className="text-xs text-rose-600 dark:text-rose-400">{authError}</p>}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
              >
                {authSubmitting ? 'Mengaktifkan...' : 'Aktifkan Akun Developer & Masuk'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username
                </label>
                <input
                  required
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  placeholder="dev / admin / teknisi"
                  className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <input
                  required
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Masukkan password akun"
                  className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {authError && <p className="text-xs text-rose-600 dark:text-rose-400">{authError}</p>}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 dark:bg-amber-500 dark:hover:bg-amber-400 rounded-lg transition-colors shadow-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {authSubmitting ? 'Memeriksa...' : 'Masuk ke Hachinet NOC'}
              </button>
            </form>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <BeeIcon className="w-4 h-4" />
              Hachinet Swarm Monitoring
            </span>
            <span className="font-mono">RouterOS · FTTH · Billing</span>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    ...BASE_NAV_ITEMS,
    ...(currentUser.role === 'developer'
      ? [{ id: 'developer', label: 'Menu Developer', icon: ShieldCheck }]
      : []),
    { id: 'profile', label: 'Ganti Nama & Password', icon: UserCog },
  ];

  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];
  const openTicketCount = state?.tickets.filter((t) => t.status !== 'resolved').length ?? 0;
  const pendingRegCount =
    state?.registrations.filter((r) => r.status === 'pending_survey' || r.status === 'ready_install')
      .length ?? 0;

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand */}
          <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-400/20 dark:bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                <BeeIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                  {state?.settings.ispName || 'Hachinet RT/RW Net'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {state?.settings.areaName || 'Monitoring RT/RW Net'}
                </div>
              </div>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Menu Items */}
          <nav className="p-3 space-y-0.5 overflow-y-auto flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-slate-900 text-white dark:bg-sky-600 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="inline-flex items-center gap-3 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'tickets' && openTicketCount > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isActive ? 'text-sky-200' : 'text-rose-600 dark:text-rose-400 font-semibold'
                      }`}
                    >
                      {openTicketCount}
                    </span>
                  )}
                  {item.id === 'registrations' && pendingRegCount > 0 && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isActive ? 'text-sky-200' : 'text-sky-600 dark:text-sky-400 font-semibold'
                      }`}
                    >
                      {pendingRegCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer: Current Account + Logout */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 text-xs shrink-0 space-y-2.5">
          <button
            onClick={() => {
              setActiveTab('profile');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-3 text-left hover:bg-slate-100 dark:hover:bg-slate-800 -mx-1 px-1 py-1 rounded-lg transition-colors"
            title="Klik untuk Ganti Nama & Password"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center font-display font-semibold shrink-0 uppercase">
              {currentUser.fullName.slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {currentUser.fullName}
              </div>
              <div className="text-slate-500 dark:text-slate-400 truncate font-mono">
                @{currentUser.username} · {currentUser.role}
              </div>
            </div>
          </button>

          <button
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar / Ganti Akun
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <BeeIcon className="w-5 h-5 shrink-0 hidden sm:block" />
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                Hachinet NOC
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {state && (
              <div className="flex items-center gap-2 mr-1 sm:mr-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold ${
                    liveConnected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      liveConnected ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  {liveConnected ? 'LIVE' : 'SYNC'}
                </span>
                <span className="hidden md:inline-block text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {new Date(state.lastUpdated).toTimeString().slice(0, 8)}
                </span>
              </div>
            )}
            <button
              onClick={() => setIsDark(!isDark)}
              title={isDark ? 'Mode Terang' : 'Mode Gelap'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isDark ? 'Terang' : 'Gelap'}</span>
            </button>
            <button
              onClick={fetchState}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="flex-1 p-3.5 sm:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {loading && !state ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                  />
                ))}
              </div>
              <div className="h-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
            </div>
          ) : error && !state ? (
            <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-8 text-center space-y-3">
              <ScrollText className="w-8 h-8 text-rose-500 mx-auto" />
              <h2 className="text-base font-semibold">Koneksi ke Server NOC Gagal</h2>
              <p className="text-sm text-slate-500">{error}</p>
              <button
                onClick={fetchState}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 rounded-lg"
              >
                Coba Hubungkan Ulang
              </button>
            </div>
          ) : state ? (
            <>
              {activeTab === 'dashboard' && (
                <DashboardOverview
                  state={state}
                  onNavigate={setActiveTab}
                  onSelectCustomer={handleSelectCustomer}
                />
              )}
              {activeTab === 'registrations' && (
                <RegistrationsView
                  state={state}
                  onRefresh={fetchState}
                  onOpenCustomer={handleSelectCustomer}
                />
              )}
              {activeTab === 'infrastructure' && (
                <InfrastructureView state={state} onRefresh={fetchState} />
              )}
              {activeTab === 'vpn' && (
                <VpnMikrotikView state={state} onRefresh={fetchState} />
              )}
              {activeTab === 'autosync' && (
                <AutoSyncMikrotikView state={state} onRefresh={fetchState} />
              )}
              {activeTab === 'customers' && (
                <CustomersView
                  state={state}
                  onRefresh={fetchState}
                  selectedCustomerId={selectedCustomerId}
                  onSelectCustomer={setSelectedCustomerId}
                />
              )}
              {activeTab === 'hotspot' && (
                <HotspotVoucherView state={state} onRefresh={fetchState} />
              )}
              {activeTab === 'topology' && (
                <TopologyOdpView
                  state={state}
                  onRefresh={fetchState}
                  onSelectCustomer={handleSelectCustomer}
                />
              )}
              {activeTab === 'billing' && (
                <BillingView state={state} onRefresh={fetchState} />
              )}
              {activeTab === 'tickets' && (
                <TicketsLogsView state={state} onRefresh={fetchState} />
              )}
              {activeTab === 'settings' && (
                <SettingsView
                  state={state}
                  onRefresh={fetchState}
                  isDeveloper={currentUser.role === 'developer'}
                />
              )}
              {activeTab === 'developer' && currentUser.role === 'developer' && (
                <DeveloperView
                  state={state}
                  currentUser={currentUser}
                  onRefresh={fetchState}
                  onCurrentUserUpdated={setCurrentUser}
                />
              )}
              {activeTab === 'profile' && (
                <AccountProfileView
                  currentUser={currentUser}
                  onUserUpdated={setCurrentUser}
                  onRefresh={fetchState}
                />
              )}
            </>
          ) : null}
        </main>
      </div>

      {/* Mobile Bottom Quick-Nav Bar (HP / Tablet) */}
      <nav
        aria-label="Navigasi Cepat Mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-1 py-1.5 flex items-center justify-around no-print"
      >
        {[
          { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
          { id: 'topology', label: 'Topologi', icon: Network },
          { id: 'customers', label: 'Pelanggan', icon: Users },
          { id: 'billing', label: 'Tagihan', icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors min-w-[60px] ${
                isActive
                  ? 'text-sky-600 dark:text-sky-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-500 dark:text-slate-400 min-w-[60px]"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
