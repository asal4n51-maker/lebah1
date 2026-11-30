import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Gauge,
  KeyRound,
  LocateFixed,
  Lock,
  Network,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Repeat,
  Search,
  ShieldAlert,
  Terminal,
  Thermometer,
  Trash2,
  Unlock,
  Unplug,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { CustomerStatus, NocState, PPPoECustomer } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { downloadCsv, formatDateId, formatRupiah, formatUptime } from '../../utils/formatters';
import { LiveTrafficChart } from '../LiveTrafficChart';

interface CustomersViewProps {
  state: NocState;
  onRefresh: () => void;
  selectedCustomerId: string | null;
  onSelectCustomer: (id: string | null) => void;
}

interface OntDiagResult {
  customerId: string;
  ontIp: string;
  ponType: string;
  ponPort: string;
  ontModel: string;
  ontSn: string;
  status: string;
  ontRxDbm: number;
  oltRxDbm: number;
  ontTxDbm: number;
  laserBiasMa: number;
  voltageV: number;
  temperatureC: number;
  wifiClientsCount: number;
  lastDownCause: string;
  lanPorts: Array<{ port: string; up: boolean; speed: string }>;
  checkedAt: string;
}

interface ConsoleEntry {
  command: string;
  output: string;
  time: string;
}

function generateLocalSecret(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  state,
  onRefresh,
  selectedCustomerId,
  onSelectCustomer,
}) => {
  const [subMenu, setSubMenu] = useState<'list' | 'view'>(selectedCustomerId ? 'view' : 'list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CustomerStatus>('all');
  const [odpFilter, setOdpFilter] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);

  // Add customer form
  const [formName, setFormName] = useState('');
  const [formNik, setFormNik] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState(() => generateLocalSecret(8));
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formRtRw, setFormRtRw] = useState('RT 01 / RW 03');
  const [formCoordinates, setFormCoordinates] = useState('');
  const [formPackageId, setFormPackageId] = useState(state.packages[0]?.id || 'pkg-20');
  const [formOdpId, setFormOdpId] = useState(state.odps[0]?.id || 'odp-01');
  const [formDueDay, setFormDueDay] = useState(10);
  const [formOntSn, setFormOntSn] = useState('');
  const [formNotes, setFormNotes] = useState('');

  // View Pelanggan interactive states
  const [showPppoeSecret, setShowPppoeSecret] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [confirmUnconfig, setConfirmUnconfig] = useState(false);

  // ONT Monitoring & Direct IP Console state
  const [ontDiag, setOntDiag] = useState<OntDiagResult | null>(null);
  const [showConsoleModal, setShowConsoleModal] = useState(false);
  const [consoleCmd, setConsoleCmd] = useState('show optical');
  const [consoleHistory, setConsoleHistory] = useState<ConsoleEntry[]>([]);
  const [consoleRunning, setConsoleRunning] = useState(false);

  // Replace Modem Modal
  const [showReplaceModemModal, setShowReplaceModemModal] = useState(false);
  const [replaceModel, setReplaceModel] = useState('ZTE F670L Dual Band');
  const [replaceSn, setReplaceSn] = useState('');
  const [replaceMac, setReplaceMac] = useState('');

  // Edit Customer Data Modal
  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editNik, setEditNik] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editRtRw, setEditRtRw] = useState('');
  const [editCoordinates, setEditCoordinates] = useState('');
  const [editPackageId, setEditPackageId] = useState('');
  const [editOdpId, setEditOdpId] = useState('');
  const [editOdpPort, setEditOdpPort] = useState(1);
  const [editDueDay, setEditDueDay] = useState(10);
  const [editNotes, setEditNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.customers.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (odpFilter !== 'all' && c.odpId !== odpFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.ipAddress.includes(q) ||
        (c.ontIpAddress || '').includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.ontSn.toLowerCase().includes(q)
      );
    });
  }, [state.customers, search, statusFilter, odpFilter]);

  const viewedCustomer: PPPoECustomer | undefined =
    state.customers.find((c) => c.id === selectedCustomerId) || state.customers[0];

  useEffect(() => {
    setConfirmUnconfig(false);
    setOntDiag(null);
    setConsoleHistory([]);
  }, [viewedCustomer?.id]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setActionNotice({ type, text });
    window.setTimeout(() => {
      setActionNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const fillCurrentGps = (setter: (val: string) => void) => {
    if (!navigator.geolocation) {
      showToast('err', 'Browser tidak mendukung GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coord = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
        setter(coord);
        showToast('ok', `Koordinat GPS terkunci: ${coord}`);
      },
      () => showToast('err', 'Gagal mengambil GPS. Pastikan izin lokasi diaktifkan.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      showToast('err', 'Gagal menyalin ke clipboard.');
    }
  };

  const handleOpenCustomerView = (id: string) => {
    onSelectCustomer(id);
    setSubMenu('view');
    setShowPppoeSecret(false);
    setConfirmUnconfig(false);
  };

  const handleToggleIsolate = async (id: string) => {
    setBusyAction('isolate');
    try {
      const res = await apiFetch(`/api/customers/${id}/toggle-isolate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui status isolir.');
      showToast(
        'ok',
        data.status === 'isolated'
          ? `Layanan ${data.username} berhasil diisolir.`
          : `Isolir ${data.username} berhasil dibuka.`
      );
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconnect = async (id: string) => {
    setBusyAction('reconnect');
    try {
      const res = await apiFetch(`/api/customers/${id}/reconnect`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal reconnect sesi PPPoE.');
      showToast('ok', `Sesi PPPoE ${data.username} berhasil disambungkan ulang.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOntReboot = async (c: PPPoECustomer) => {
    setBusyAction('ont-reboot');
    try {
      const res = await apiFetch(`/api/customers/${c.id}/ont-reboot`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengirim perintah reboot ONT.');
      showToast('ok', `Reboot ONT ${data.ontModel} (${data.ontSn}) berhasil dikirim.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunOntDiagnostics = async (c: PPPoECustomer) => {
    setBusyAction('ont-diag');
    try {
      const res = await apiFetch(`/api/customers/${c.id}/ont-diagnostics`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membaca diagnostik ONT.');
      setOntDiag(data);
      showToast('ok', `Telemetry optik ONT ${data.ontIp} berhasil diperbarui dari OLT.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const runConsoleCommand = async (c: PPPoECustomer, commandText: string) => {
    if (!commandText.trim()) return;
    setConsoleRunning(true);
    try {
      const res = await apiFetch(`/api/customers/${c.id}/ont-console`, {
        method: 'POST',
        body: JSON.stringify({ command: commandText.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setConsoleHistory((prev) => [
          ...prev,
          {
            command: data.command,
            output: data.output,
            time: new Date().toTimeString().slice(0, 8),
          },
        ]);
        if (commandText.trim().toLowerCase() === 'reboot') onRefresh();
      }
    } finally {
      setConsoleRunning(false);
    }
  };

  const handleOpenConsole = async (c: PPPoECustomer) => {
    setShowConsoleModal(true);
    if (consoleHistory.length === 0) {
      await runConsoleCommand(c, 'show optical');
    }
  };

  const handleUnconfigOnt = async (c: PPPoECustomer) => {
    setBusyAction('unconfig');
    try {
      const res = await apiFetch(`/api/customers/${c.id}/unconfig`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal unconfig ONT.');
      setConfirmUnconfig(false);
      showToast('ok', `ONT ${data.ontSn} berhasil di-unconfig dari OLT.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReconfigOnt = async (c: PPPoECustomer) => {
    setBusyAction('reconfig');
    try {
      const res = await apiFetch(`/api/customers/${c.id}/reconfig`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal config ulang ONT.');
      showToast('ok', `Provisioning ulang ONT ${data.ontSn} (VLAN ${data.vlanId}) berhasil.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGeneratePppoePassword = async (c: PPPoECustomer) => {
    setBusyAction('gen-secret');
    try {
      const res = await apiFetch(`/api/customers/${c.id}/generate-pppoe-password`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat sandi acak MikroTik.');
      setShowPppoeSecret(true);
      showToast('ok', `Sandi acak PPPoE baru berhasil dibuat di MikroTik untuk ${data.username}.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const openReplaceModemModal = (c: PPPoECustomer) => {
    setReplaceModel(c.ontModel || 'ZTE F670L Dual Band');
    setReplaceSn('');
    setReplaceMac('');
    setShowReplaceModemModal(true);
  };

  const handleSubmitReplaceModem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewedCustomer || !replaceSn.trim()) return;
    setBusyAction('replace-modem');
    try {
      const res = await apiFetch(`/api/customers/${viewedCustomer.id}/replace-modem`, {
        method: 'POST',
        body: JSON.stringify({
          ontModel: replaceModel,
          ontSn: replaceSn,
          macAddress: replaceMac || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengganti modem ONT.');
      setShowReplaceModemModal(false);
      showToast('ok', `Modem ONT diganti ke ${data.ontModel} (SN: ${data.ontSn}).`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const openEditCustomerModal = (c: PPPoECustomer) => {
    setEditName(c.name);
    setEditNik(c.nik === '-' ? '' : c.nik);
    setEditPhone(c.phone);
    setEditAddress(c.address);
    setEditRtRw(c.rtRw);
    setEditCoordinates(c.coordinates === '-' ? '' : c.coordinates);
    setEditPackageId(c.packageId);
    setEditOdpId(c.odpId);
    setEditOdpPort(c.odpPort);
    setEditDueDay(c.dueDay);
    setEditNotes(c.notes);
    setShowEditCustomerModal(true);
  };

  const handleSubmitEditCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewedCustomer || !editName.trim()) return;
    setBusyAction('edit-customer');
    try {
      const res = await apiFetch(`/api/customers/${viewedCustomer.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          nik: editNik.trim() || '-',
          phone: editPhone.trim(),
          address: editAddress.trim(),
          rtRw: editRtRw.trim(),
          coordinates: editCoordinates.trim() || '-',
          packageId: editPackageId,
          odpId: editOdpId,
          odpPort: Number(editOdpPort),
          dueDay: Number(editDueDay),
          notes: editNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui data pelanggan.');
      setShowEditCustomerModal(false);
      showToast('ok', `Data lengkap pelanggan ${data.name} diperbarui.`);
      onRefresh();
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteCustomer = async (id: string) => {
    await apiFetch(`/api/customers/${id}`, { method: 'DELETE' });
    if (selectedCustomerId === id) {
      onSelectCustomer(null);
      setSubMenu('list');
    }
    onRefresh();
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim() || !formUsername.trim()) return;
    await apiFetch('/api/customers', {
      method: 'POST',
      body: JSON.stringify({
        name: formName,
        nik: formNik || '-',
        username: formUsername,
        password: formPassword || generateLocalSecret(8),
        phone: formPhone,
        address: formAddress,
        rtRw: formRtRw,
        coordinates: formCoordinates || '-',
        packageId: formPackageId,
        odpId: formOdpId,
        dueDay: formDueDay,
        ontSn: formOntSn || undefined,
        notes: formNotes,
      }),
    });
    setFormName('');
    setFormNik('');
    setFormUsername('');
    setFormPassword(generateLocalSecret(8));
    setFormPhone('');
    setFormAddress('');
    setFormCoordinates('');
    setFormOntSn('');
    setFormNotes('');
    setShowAddModal(false);
    onRefresh();
  };

  const handleExportCsv = () => {
    downloadCsv(
      'pelanggan-pppoe-hachinet.csv',
      [
        'Nama',
        'No WA',
        'Username PPPoE',
        'IP Modem',
        'Paket',
        'ODP',
        'Redaman (dBm)',
        'Suhu ONT (C)',
        'Status',
        'Jatuh Tempo',
      ],
      filtered.map((c) => {
        const pkg = state.packages.find((p) => p.id === c.packageId);
        const odp = state.odps.find((o) => o.id === c.odpId);
        return [
          c.name,
          c.phone,
          c.username,
          c.ontIpAddress || c.ipAddress,
          pkg?.name || '-',
          odp?.code || '-',
          c.opticalDbm,
          c.ontTemperatureC,
          c.status,
          `Tgl ${c.dueDay}`,
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      {/* Sub-Menu Tabs inside Pelanggan PPPoE */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            onClick={() => setSubMenu('list')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subMenu === 'list'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Daftar Pelanggan PPPoE ({state.customers.length})
          </button>
          <button
            onClick={() => {
              if (!selectedCustomerId && state.customers[0]) {
                onSelectCustomer(state.customers[0].id);
              }
              setSubMenu('view');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subMenu === 'view'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            View Pelanggan
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Pelanggan Baru
          </button>
        </div>
      </div>

      {subMenu === 'list' ? (
        <>
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, WA, PPPoE, SN ONT, IP..."
                className="pl-9 pr-3 py-2 w-full text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {[
                { id: 'all', label: `Semua (${state.customers.length})` },
                {
                  id: 'active',
                  label: `Aktif (${state.customers.filter((c) => c.status === 'active').length})`,
                },
                {
                  id: 'isolated',
                  label: `Isolir (${state.customers.filter((c) => c.status === 'isolated').length})`,
                },
                {
                  id: 'offline',
                  label: `Offline (${state.customers.filter((c) => c.status === 'offline').length})`,
                },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStatusFilter(s.id as 'all' | CustomerStatus)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === s.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <select
              value={odpFilter}
              onChange={(e) => setOdpFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
            >
              <option value="all">Semua ODP</option>
              {state.odps.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.code} ({o.area})
                </option>
              ))}
            </select>
          </div>

          {/* Customer Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4">Pelanggan & Alamat</th>
                    <th className="py-3 px-4">Akun PPPoE & IP Modem</th>
                    <th className="py-3 px-4">Modem ONT & ODP</th>
                    <th className="py-3 px-4 text-right">Redaman / Suhu</th>
                    <th className="py-3 px-4 text-right">Trafik Live</th>
                    <th className="py-3 px-4 text-right">Uptime / Kuota</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Kontrol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                        Tidak ada pelanggan yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((c) => {
                      const pkg = state.packages.find((p) => p.id === c.packageId);
                      const odp = state.odps.find((o) => o.id === c.odpId);
                      const badDbm = c.opticalDbm < state.settings.alertThresholdDbm;
                      const hotOnt = (c.ontTemperatureC ?? 43) >= 55;
                      const ontIp = c.ontIpAddress || c.ipAddress;
                      return (
                        <tr
                          key={c.id}
                          onClick={() => handleOpenCustomerView(c.id)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">{c.name}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {c.address} · {c.rtRw} · {c.phone}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs">
                            <div className="text-slate-900 dark:text-slate-100">{c.username}</div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenCustomerView(c.id);
                                setShowConsoleModal(true);
                                runConsoleCommand(c, 'show optical');
                              }}
                              title="Klik IP Modem untuk akses langsung Console ONT"
                              className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline mt-0.5"
                            >
                              <Terminal className="w-3 h-3" />
                              {ontIp}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {pkg?.speedLabel || '-'} · {c.ontModel} ({c.ponType || 'EPON'})
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 font-mono">
                              {odp?.code || '-'} (P{c.odpPort}) · {c.ontSn}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                            <div
                              className={
                                badDbm
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : 'text-slate-700 dark:text-slate-300'
                              }
                            >
                              {c.opticalDbm.toFixed(1)} dBm
                            </div>
                            <div
                              className={
                                hotOnt
                                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {(c.ontTemperatureC ?? 43).toFixed(1)}°C
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                            <div className="text-sky-600 dark:text-sky-400">
                              ↓ {c.rxMbps.toFixed(1)} Mbps
                            </div>
                            <div className="text-emerald-600 dark:text-emerald-400">
                              ↑ {c.txMbps.toFixed(1)} Mbps
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                            <div className="text-slate-900 dark:text-slate-100">
                              {c.status === 'active' ? formatUptime(c.uptimeSeconds) : '-'}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {c.monthlyUsageGb.toFixed(1)} GB
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium">
                            {c.status === 'active' && (
                              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Aktif
                              </span>
                            )}
                            {c.status === 'isolated' && (
                              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                Terisolir
                              </span>
                            )}
                            {c.status === 'offline' && (
                              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                                <WifiOff className="w-3.5 h-3.5" />
                                {c.ontConfigStatus === 'unconfigured' ? 'Unconfig' : 'Offline'}
                              </span>
                            )}
                          </td>
                          <td
                            className="py-3 px-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                onClick={() => handleOpenCustomerView(c.id)}
                                title="View Detail & Monitoring Modem ONT"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50 rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                View
                              </button>
                              <button
                                onClick={() => handleToggleIsolate(c.id)}
                                title={c.status === 'isolated' ? 'Buka Isolir' : 'Isolir Pelanggan'}
                                className={`p-1.5 rounded-md transition-colors ${
                                  c.status === 'isolated'
                                    ? 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                                    : 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50'
                                }`}
                              >
                                {c.status === 'isolated' ? (
                                  <Unlock className="w-4 h-4" />
                                ) : (
                                  <Lock className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                onClick={() => handleReconnect(c.id)}
                                title="Kick & Reconnect Sesi PPPoE"
                                className="p-1.5 text-slate-500 hover:text-sky-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                              >
                                <RefreshCw className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteCustomer(c.id)}
                                title="Hapus Pelanggan"
                                className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Dedicated Menu View Pelanggan inside Pelanggan PPPoE */
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <button
              onClick={() => {
                onSelectCustomer(null);
                setSubMenu('list');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white self-start"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Daftar Pelanggan
            </button>

            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400">Pilih Pelanggan:</label>
              <select
                value={viewedCustomer?.id || ''}
                onChange={(e) => {
                  onSelectCustomer(e.target.value);
                  setShowPppoeSecret(false);
                }}
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.username})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {actionNotice && (
            <div
              className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
                actionNotice.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
              }`}
            >
              <span>{actionNotice.text}</span>
              <button onClick={() => setActionNotice(null)} className="p-0.5 opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!viewedCustomer ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
              Belum ada data pelanggan PPPoE.
            </div>
          ) : (
            (() => {
              const pkg = state.packages.find((p) => p.id === viewedCustomer.packageId);
              const odp = state.odps.find((o) => o.id === viewedCustomer.odpId);
              const customerInvoices = state.invoices.filter(
                (i) => i.customerId === viewedCustomer.id
              );
              const customerTickets = state.tickets.filter(
                (t) => t.customerId === viewedCustomer.id
              );
              const ontIp = viewedCustomer.ontIpAddress || viewedCustomer.ipAddress;
              const tempC = viewedCustomer.ontTemperatureC ?? 43.2;
              const tempStatus =
                tempC >= 60 ? 'Panas (Overheat)' : tempC >= 52 ? 'Hangat' : 'Normal';
              const tempClass =
                tempC >= 60
                  ? 'text-rose-600 dark:text-rose-400'
                  : tempC >= 52
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';

              return (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Left: Identity, Telemetry, Traffic, ONT Monitoring & Console */}
                  <div className="lg:col-span-2 space-y-6">
                    {/* Card 1: Header & Live Telemetry */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-sky-600 dark:text-sky-400">
                            <span>{viewedCustomer.username}</span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => handleOpenConsole(viewedCustomer)}
                              title="Klik IP Modem untuk akses langsung Console ONT"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 font-semibold transition-colors"
                            >
                              <Terminal className="w-3 h-3" />
                              IP Modem: {ontIp} (Console)
                            </button>
                          </div>
                          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                            {viewedCustomer.name}
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {viewedCustomer.address} · {viewedCustomer.rtRw} · WA {viewedCustomer.phone}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            onClick={() => openEditCustomerModal(viewedCustomer)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit Data
                          </button>
                          <button
                            disabled={busyAction === 'isolate'}
                            onClick={() => handleToggleIsolate(viewedCustomer.id)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                              viewedCustomer.status === 'isolated'
                                ? 'bg-emerald-600 hover:bg-emerald-700'
                                : 'bg-amber-600 hover:bg-amber-700'
                            }`}
                          >
                            {viewedCustomer.status === 'isolated' ? (
                              <>
                                <Unlock className="w-3.5 h-3.5" />
                                Buka Isolir
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                Isolir Layanan
                              </>
                            )}
                          </button>
                          <button
                            disabled={busyAction === 'reconnect'}
                            onClick={() => handleReconnect(viewedCustomer.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-sky-600 hover:bg-sky-700 text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Reconnect
                          </button>
                        </div>
                      </div>

                      {/* Telemetry Strip: 5 Key Metrics */}
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-5 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            Status Sesi
                          </span>
                          <span
                            className={`text-sm font-semibold mt-0.5 inline-flex items-center gap-1.5 ${
                              viewedCustomer.status === 'active'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : viewedCustomer.status === 'isolated'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {viewedCustomer.status === 'active'
                              ? 'Terhubung'
                              : viewedCustomer.status === 'isolated'
                              ? 'Terisolir'
                              : 'Offline / LOS'}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            Trafik Live (Rx/Tx)
                          </span>
                          <span className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
                            ↓{viewedCustomer.rxMbps.toFixed(1)}M / ↑{viewedCustomer.txMbps.toFixed(1)}M
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            Redaman Optik
                          </span>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold mt-0.5 block ${
                              viewedCustomer.opticalDbm < state.settings.alertThresholdDbm
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {viewedCustomer.opticalDbm.toFixed(1)} dBm
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            Temperatur Modem
                          </span>
                          <span
                            className={`text-sm font-mono tabular-nums font-semibold mt-0.5 inline-flex items-center gap-1 ${tempClass}`}
                          >
                            <Thermometer className="w-3.5 h-3.5" />
                            {tempC.toFixed(1)} °C
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                            {tempStatus}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-500 dark:text-slate-400 block">
                            Uptime / Kuota
                          </span>
                          <span className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
                            {viewedCustomer.status === 'active'
                              ? formatUptime(viewedCustomer.uptimeSeconds)
                              : '-'}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block">
                            {viewedCustomer.monthlyUsageGb.toFixed(1)} GB bln ini
                          </span>
                        </div>
                      </div>

                      {/* Complete Identity & Network Info */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-5 text-xs">
                        <div className="space-y-2.5">
                          <h4 className="font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wider text-[11px]">
                            Data Lengkap Pelanggan
                          </h4>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Nama Lengkap</span>
                            <span className="font-medium text-right">{viewedCustomer.name}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">NIK KTP</span>
                            <span className="font-mono font-medium text-right">
                              {viewedCustomer.nik || '-'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">No. WhatsApp</span>
                            <span className="font-mono font-medium text-right">
                              {viewedCustomer.phone}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Alamat Lengkap</span>
                            <span className="font-medium text-right max-w-[210px]">
                              {viewedCustomer.address} ({viewedCustomer.rtRw})
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Koordinat GPS</span>
                            <span className="font-mono font-medium text-right">
                              {viewedCustomer.coordinates || '-'}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Bergabung / Tempo</span>
                            <span className="font-mono text-right">
                              {formatDateId(viewedCustomer.joinDate)} · Tgl {viewedCustomer.dueDay}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          <h4 className="font-semibold text-slate-900 dark:text-slate-100 uppercase tracking-wider text-[11px]">
                            Akun PPPoE & Sandi Acak MikroTik
                          </h4>
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Username PPPoE</span>
                            <div className="inline-flex items-center gap-1.5 font-mono font-medium">
                              <span>{viewedCustomer.username}</span>
                              <button
                                type="button"
                                onClick={() => handleCopy('username', viewedCustomer.username)}
                                title="Salin Username"
                                className="p-1 text-slate-400 hover:text-sky-600"
                              >
                                {copiedField === 'username' ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                          <div className="flex justify-between items-center gap-2">
                            <span className="text-slate-500 dark:text-slate-400">
                              Sandi Acak MikroTik
                            </span>
                            <div className="inline-flex items-center gap-1 font-mono font-semibold text-slate-900 dark:text-slate-100">
                              <span>
                                {showPppoeSecret ? viewedCustomer.password : '••••••••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowPppoeSecret((v) => !v)}
                                title={showPppoeSecret ? 'Sembunyikan' : 'Tampilkan Sandi'}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                {showPppoeSecret ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy('password', viewedCustomer.password)}
                                title="Salin Sandi PPPoE"
                                className="p-1 text-slate-400 hover:text-sky-600"
                              >
                                {copiedField === 'password' ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={busyAction === 'gen-secret'}
                              onClick={() => handleGeneratePppoePassword(viewedCustomer)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              <KeyRound className="w-3 h-3" />
                              Buat Sandi Acak Baru (MikroTik)
                            </button>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">IP Modem (Console)</span>
                            <button
                              type="button"
                              onClick={() => handleOpenConsole(viewedCustomer)}
                              className="font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                            >
                              <Terminal className="w-3 h-3" />
                              {ontIp}
                            </button>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Paket Layanan</span>
                            <span className="font-medium text-right">
                              {pkg?.name || '-'} ({formatRupiah(pkg?.price || 0)})
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">Titik ODP & Port</span>
                            <span className="font-mono font-medium inline-flex items-center gap-1">
                              <Network className="w-3.5 h-3.5 text-slate-400" />
                              {odp?.code || '-'} · Port {viewedCustomer.odpPort}
                            </span>
                          </div>
                        </div>
                      </div>

                      {viewedCustomer.notes && (
                        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Catatan Teknis:{' '}
                          </span>
                          {viewedCustomer.notes}
                        </div>
                      )}
                    </div>

                    {/* Card 2: Trafik Pemakaian Pelanggan Real-Time */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            Trafik Pemakaian Pelanggan (Real-Time)
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Pemakaian paket {pkg?.speedLabel || '-'} · Akumulasi bulan berjalan{' '}
                            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                              {viewedCustomer.monthlyUsageGb.toFixed(2)} GB
                            </span>
                          </p>
                        </div>
                        <div className="text-xs font-mono tabular-nums flex items-center gap-3">
                          <span className="text-sky-600 dark:text-sky-400 font-semibold">
                            ↓ {viewedCustomer.rxMbps.toFixed(1)} Mbps
                          </span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            ↑ {viewedCustomer.txMbps.toFixed(1)} Mbps
                          </span>
                        </div>
                      </div>
                      <div className="mt-4">
                        <LiveTrafficChart
                          data={viewedCustomer.trafficHistory || []}
                          capacityMbps={pkg?.downloadMbps || 20}
                          height={210}
                        />
                      </div>
                    </div>

                    {/* Card 3: Monitoring Modem / ONT & Akses Langsung Console IP Modem */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            <Cpu className="w-4 h-4 text-sky-600" />
                            Monitoring Modem / ONT ({viewedCustomer.ponType || 'EPON'}) & Console
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Pemantauan parameter optik DDM, port LAN, client WiFi, akses console IP modem, reboot, ganti modem, dan unconfig OLT
                          </p>
                        </div>
                        <span
                          className={`text-xs font-mono font-semibold ${
                            viewedCustomer.ontConfigStatus === 'configured'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {viewedCustomer.ontConfigStatus === 'configured'
                            ? 'OLT Configured'
                            : 'Unconfigured'}
                        </span>
                      </div>

                      {/* ONT Optical & Hardware Telemetry Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-100 dark:border-slate-800 text-xs">
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">Tipe & SN Modem</span>
                          <span className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
                            {viewedCustomer.ontModel}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            SN: {viewedCustomer.ontSn}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">
                            IP Console Modem
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenConsole(viewedCustomer)}
                            className="mt-0.5 font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                          >
                            <Terminal className="w-3.5 h-3.5" />
                            {ontIp}
                          </button>
                          <span className="text-[11px] text-slate-500 block">
                            Klik untuk buka Console
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">
                            DDM Optik (OLT / Tx / Bias)
                          </span>
                          <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                            OLT {(ontDiag?.oltRxDbm ?? viewedCustomer.oltRxDbm ?? viewedCustomer.opticalDbm - 1.3).toFixed(1)} dBm
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 block">
                            Tx {(ontDiag?.ontTxDbm ?? viewedCustomer.ontTxDbm ?? 2.3).toFixed(1)} dBm · {(ontDiag?.laserBiasMa ?? viewedCustomer.laserBiasMa ?? 14.8).toFixed(1)} mA
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500 dark:text-slate-400 block">
                            WiFi & Port LAN
                          </span>
                          <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 inline-flex items-center gap-1">
                            <Wifi className="w-3.5 h-3.5 text-sky-500" />
                            {viewedCustomer.wifiSsid}
                          </span>
                          <span className="text-[11px] text-slate-500 block">
                            {ontDiag?.wifiClientsCount ?? viewedCustomer.wifiClientsCount ?? 3} Client · VLAN {viewedCustomer.vlanId}
                          </span>
                        </div>
                      </div>

                      {/* Live Diagnostics Output Panel (when queried) */}
                      {ontDiag && (
                        <div className="my-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-xs space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              Hasil Monitoring Optik & Port ({ontDiag.ponType} · {ontDiag.ponPort})
                            </span>
                            <span className="font-mono text-[11px] text-slate-500">
                              Diperiksa {new Date(ontDiag.checkedAt).toTimeString().slice(0, 8)}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                            <div>
                              <span className="text-slate-500 block font-sans">ONT Rx / Tx</span>
                              <span className="font-semibold">
                                {ontDiag.ontRxDbm} / +{ontDiag.ontTxDbm} dBm
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 block font-sans">Tegangan / Suhu</span>
                              <span className="font-semibold">
                                {ontDiag.voltageV}V · {ontDiag.temperatureC.toFixed(1)}°C
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500 block font-sans">Last Down Cause</span>
                              <span className="font-semibold">{ontDiag.lastDownCause}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 block font-sans">Status Port LAN</span>
                              <span className="font-semibold">
                                {ontDiag.lanPorts.map((l) => `${l.port}:${l.up ? 'UP' : 'Down'}`).join(' ')}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* ONT Monitoring & Action Toolbar */}
                      <div className="pt-4 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleOpenConsole(viewedCustomer)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-amber-500 dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          Console Modem ({ontIp})
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === 'ont-diag'}
                          onClick={() => handleRunOntDiagnostics(viewedCustomer)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Gauge className="w-3.5 h-3.5" />
                          Cek Optik & Port ONT
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === 'ont-reboot'}
                          onClick={() => handleOntReboot(viewedCustomer)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Power className="w-3.5 h-3.5" />
                          Reboot ONT
                        </button>
                        <button
                          type="button"
                          onClick={() => openReplaceModemModal(viewedCustomer)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Repeat className="w-3.5 h-3.5" />
                          Ganti Modem
                        </button>

                        {viewedCustomer.ontConfigStatus === 'unconfigured' ? (
                          <button
                            type="button"
                            disabled={busyAction === 'reconfig'}
                            onClick={() => handleReconfigOnt(viewedCustomer)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Provision / Config Ulang ONT
                          </button>
                        ) : confirmUnconfig ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-lg">
                            <span className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                              Lepas config ONT dari OLT?
                            </span>
                            <button
                              type="button"
                              disabled={busyAction === 'unconfig'}
                              onClick={() => handleUnconfigOnt(viewedCustomer)}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md whitespace-nowrap"
                            >
                              Ya, Unconfig
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUnconfig(false)}
                              className="px-2 py-1 text-xs text-slate-600 dark:text-slate-300 hover:underline"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUnconfig(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <Unplug className="w-3.5 h-3.5" />
                            Unconfig ONT
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Billing & Ticket History */}
                  <div className="space-y-6">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800">
                        Riwayat Tagihan Pelanggan
                      </h3>
                      {customerInvoices.length === 0 ? (
                        <p className="py-6 text-xs text-slate-500">Belum ada tagihan tercatat.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {customerInvoices.map((inv) => (
                            <div key={inv.id} className="py-2.5 flex items-center justify-between text-xs">
                              <div>
                                <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                  {inv.invoiceNo}
                                </div>
                                <div className="text-slate-500">{inv.period}</div>
                              </div>
                              <div className="text-right">
                                <div className="font-mono font-semibold">
                                  {formatRupiah(inv.amount)}
                                </div>
                                <div
                                  className={
                                    inv.status === 'paid'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }
                                >
                                  {inv.status === 'paid' ? 'Lunas' : 'Belum Bayar'}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
                        <Activity className="w-4 h-4 text-sky-600" />
                        Tiket Gangguan Pelanggan
                      </h3>
                      {customerTickets.length === 0 ? (
                        <p className="py-6 text-xs text-slate-500">Tidak ada riwayat gangguan.</p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {customerTickets.map((t) => (
                            <div key={t.id} className="py-2.5 text-xs space-y-1">
                              <div className="flex justify-between font-mono">
                                <span className="font-medium">{t.ticketNo}</span>
                                <span
                                  className={
                                    t.status === 'resolved' ? 'text-emerald-600' : 'text-amber-600'
                                  }
                                >
                                  {t.status === 'resolved' ? 'Selesai' : 'Aktif'}
                                </span>
                              </div>
                              <div className="text-slate-600 dark:text-slate-300">{t.category}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* Modal: Direct IP Modem Console */}
      {showConsoleModal && viewedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="w-full max-w-2xl bg-slate-950 text-slate-100 border border-slate-800 rounded-xl overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="truncate">
                    Console Modem ONT · {viewedCustomer.ontIpAddress || viewedCustomer.ipAddress}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {viewedCustomer.name} ({viewedCustomer.ontModel} · SN {viewedCustomer.ontSn})
                </div>
              </div>
              <button
                onClick={() => setShowConsoleModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-slate-800 flex flex-wrap gap-1.5 bg-slate-900/50">
              {[
                'show optical',
                'show pon',
                'show wan',
                'show lan',
                'ping 8.8.8.8',
                'help',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={consoleRunning}
                  onClick={() => {
                    setConsoleCmd(preset);
                    runConsoleCommand(viewedCustomer, preset);
                  }}
                  className="px-2.5 py-1 text-[11px] font-mono bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-md transition-colors"
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="p-4 h-72 overflow-y-auto font-mono text-xs space-y-3 bg-slate-950">
              {consoleHistory.length === 0 ? (
                <div className="text-slate-500">Menghubungkan ke console ONT...</div>
              ) : (
                consoleHistory.map((item, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="text-emerald-400">
                      <span className="text-slate-500 mr-2">[{item.time}]</span>
                      ont@{viewedCustomer.ontIpAddress || viewedCustomer.ipAddress}# {item.command}
                    </div>
                    <pre className="whitespace-pre-wrap text-slate-200 pl-3 border-l border-slate-800 leading-relaxed">
                      {item.output}
                    </pre>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runConsoleCommand(viewedCustomer, consoleCmd);
                setConsoleCmd('');
              }}
              className="p-3 bg-slate-900 border-t border-slate-800 flex items-center gap-2"
            >
              <span className="font-mono text-xs text-amber-400 shrink-0">#</span>
              <input
                value={consoleCmd}
                onChange={(e) => setConsoleCmd(e.target.value)}
                placeholder="Ketik perintah console (cth. show optical, ping 1.1.1.1, reboot)..."
                className="flex-1 bg-transparent text-xs font-mono text-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={consoleRunning}
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-md whitespace-nowrap shrink-0"
              >
                {consoleRunning ? 'Mengirim...' : 'Eksekusi'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Replace Modem (Ganti Modem ONT) */}
      {showReplaceModemModal && viewedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Repeat className="w-4 h-4 text-sky-600" />
                Ganti Modem ONT ({viewedCustomer.name})
              </h3>
              <button
                onClick={() => setShowReplaceModemModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitReplaceModem} className="mt-4 space-y-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                SN Modem Lama: <span className="font-mono font-semibold">{viewedCustomer.ontSn}</span> ({viewedCustomer.ontModel})
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tipe / Model Modem Baru
                </label>
                <input
                  required
                  value={replaceModel}
                  onChange={(e) => setReplaceModel(e.target.value)}
                  placeholder="cth. ZTE F670L Dual Band"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Serial Number (SN) Baru
                </label>
                <input
                  required
                  value={replaceSn}
                  onChange={(e) => setReplaceSn(e.target.value)}
                  placeholder="cth. ZTEGC98A1102"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  MAC Address Baru (Opsional)
                </label>
                <input
                  value={replaceMac}
                  onChange={(e) => setReplaceMac(e.target.value)}
                  placeholder="cth. E4:8D:8C:AA:12:90"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReplaceModemModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'replace-modem'}
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan & Provision Modem Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Data Lengkap Pelanggan */}
      {showEditCustomerModal && viewedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Pencil className="w-4 h-4 text-sky-600" />
                Edit Data Lengkap Pelanggan
              </h3>
              <button
                onClick={() => setShowEditCustomerModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitEditCustomer} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    NIK KTP
                  </label>
                  <input
                    value={editNik}
                    onChange={(e) => setEditNik(e.target.value)}
                    placeholder="16 digit NIK"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WhatsApp
                  </label>
                  <input
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Titik Koordinat GPS (Lat, Lng)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={editCoordinates}
                      onChange={(e) => setEditCoordinates(e.target.value)}
                      placeholder="-6.24510, 106.84120"
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => fillCurrentGps(setEditCoordinates)}
                      title="Ambil Titik GPS Sekarang"
                      className="px-2.5 py-2 text-xs font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-lg shrink-0"
                    >
                      <LocateFixed className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Alamat Lengkap
                  </label>
                  <input
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Wilayah RT/RW
                  </label>
                  <input
                    value={editRtRw}
                    onChange={(e) => setEditRtRw(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paket Layanan
                  </label>
                  <select
                    value={editPackageId}
                    onChange={(e) => setEditPackageId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {state.packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.speedLabel} ({formatRupiah(p.price)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ODP
                  </label>
                  <select
                    value={editOdpId}
                    onChange={(e) => setEditOdpId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {state.odps.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Port / Tempo
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={editOdpPort}
                      onChange={(e) => setEditOdpPort(Number(e.target.value))}
                      title="Port ODP"
                      className="w-1/2 px-2 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={editDueDay}
                      onChange={(e) => setEditDueDay(Number(e.target.value))}
                      title="Tanggal Jatuh Tempo"
                      className="w-1/2 px-2 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Teknis
                </label>
                <input
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEditCustomerModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyAction === 'edit-customer'}
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-600" />
                Daftarkan Pelanggan PPPoE Baru
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="cth. Ahmad Fauzi"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    NIK KTP
                  </label>
                  <input
                    value={formNik}
                    onChange={(e) => setFormNik(e.target.value)}
                    placeholder="3275xxxxxxxxxxxx"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username PPPoE
                  </label>
                  <input
                    required
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="cth. ahmad.rt02@hachinet"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sandi Acak MikroTik
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={formPassword}
                      onChange={(e) => setFormPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setFormPassword(generateLocalSecret(10))}
                      title="Acak Ulang Sandi"
                      className="px-2.5 py-2 text-xs bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg shrink-0"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WhatsApp
                  </label>
                  <input
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Wilayah RT/RW
                  </label>
                  <input
                    value={formRtRw}
                    onChange={(e) => setFormRtRw(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Alamat Pemasangan
                  </label>
                  <input
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    placeholder="cth. Jl. Kenanga Blok C No. 9"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Titik Koordinat GPS
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={formCoordinates}
                      onChange={(e) => setFormCoordinates(e.target.value)}
                      placeholder="-6.24510, 106.84120"
                      className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => fillCurrentGps(setFormCoordinates)}
                      title="Ambil Titik GPS Sekarang"
                      className="px-2.5 py-2 text-xs font-semibold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-lg shrink-0"
                    >
                      <LocateFixed className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  SN Modem ONT (Opsional)
                </label>
                <input
                  value={formOntSn}
                  onChange={(e) => setFormOntSn(e.target.value)}
                  placeholder="Otomatis jika kosong"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paket Layanan
                  </label>
                  <select
                    value={formPackageId}
                    onChange={(e) => setFormPackageId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {state.packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.speedLabel} ({formatRupiah(p.price)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ODP Tujuan
                  </label>
                  <select
                    value={formOdpId}
                    onChange={(e) => setFormOdpId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {state.odps.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Tempo
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={formDueDay}
                    onChange={(e) => setFormDueDay(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Teknis
                </label>
                <input
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="cth. Kabel dropcore 50m dari tiang RT 01"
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
                  Aktifkan Pelanggan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
