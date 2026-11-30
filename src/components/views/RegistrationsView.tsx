import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crosshair,
  ExternalLink,
  Eye,
  LocateFixed,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  UserCheck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type { CustomerRegistration, NocState, RegistrationStatus } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { formatDateId, formatRupiah } from '../../utils/formatters';

interface RegistrationsViewProps {
  state: NocState;
  onRefresh: () => void;
  onOpenCustomer: (customerId: string) => void;
}

interface UnactivatedOltSn {
  oltId: string;
  oltName: string;
  ponType: 'EPON' | 'GPON';
  ponPort: string;
  sn: string;
  macAddress: string;
  rxDbm: number;
  distanceM: number;
  source: string;
}

export const RegistrationsView: React.FC<RegistrationsViewProps> = ({
  state,
  onRefresh,
  onOpenCustomer,
}) => {
  const [subMenu, setSubMenu] = useState<'registrations' | 'activation'>('registrations');
  const [statusFilter, setStatusFilter] = useState<'all' | RegistrationStatus>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [detailReg, setDetailReg] = useState<CustomerRegistration | null>(null);
  const [activateTarget, setActivateTarget] = useState<CustomerRegistration | null>(null);

  // Unactivated SNs auto-detected on OLT
  const [unactivatedSns, setUnactivatedSns] = useState<UnactivatedOltSn[]>([]);
  const [snLoading, setSnLoading] = useState(false);
  const [snLastScan, setSnLastScan] = useState<string>('');
  const [showSnListInModal, setShowSnListInModal] = useState(true);

  // Add registration form (tanpa Tipe Modem dan tanpa Rencana PPPoE/Secret)
  const [name, setName] = useState('');
  const [nik, setNik] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [rtRw, setRtRw] = useState('RT 01 / RW 03');
  const [coordinates, setCoordinates] = useState('');
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [packageId, setPackageId] = useState(state.packages[0]?.id || 'pkg-20');
  const [odpId, setOdpId] = useState(state.odps[0]?.id || 'odp-01');
  const [plannedPort, setPlannedPort] = useState(1);
  const [installationFee, setInstallationFee] = useState(150000);
  const [dueDay, setDueDay] = useState(10);
  const [notes, setNotes] = useState('');

  // Activation confirmation modal fields
  const [actOntSn, setActOntSn] = useState('');
  const [actSelectedOltMeta, setActSelectedOltMeta] = useState<UnactivatedOltSn | null>(null);

  // Quick GPS modal for updating registration coordinates
  const [gpsEditReg, setGpsEditReg] = useState<CustomerRegistration | null>(null);
  const [gpsEditCoord, setGpsEditCoord] = useState('');
  const [gpsEditInfo, setGpsEditInfo] = useState('');
  const [gpsEditLoading, setGpsEditLoading] = useState(false);

  const fetchUnactivatedSns = useCallback(async () => {
    setSnLoading(true);
    try {
      const res = await apiFetch('/api/olt/unactivated-sns');
      if (res.ok) {
        const data = await res.json();
        setUnactivatedSns(Array.isArray(data.items) ? data.items : []);
        setSnLastScan(data.detectedAt || new Date().toISOString());
      }
    } finally {
      setSnLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnactivatedSns();
  }, [fetchUnactivatedSns, state.customers.length]);

  const filtered = state.registrations.filter(
    (r) => statusFilter === 'all' || r.status === statusFilter
  );

  const pendingActivationRegs = state.registrations.filter(
    (r) => r.status === 'pending_survey' || r.status === 'ready_install'
  );

  const pendingCount = state.registrations.filter((r) => r.status === 'pending_survey').length;
  const readyCount = state.registrations.filter((r) => r.status === 'ready_install').length;
  const activatedCount = state.registrations.filter((r) => r.status === 'activated').length;

  const captureBrowserGps = (
    onSuccess: (coordStr: string, accuracyM: number) => void,
    onError: (msg: string) => void,
    setBusy: (b: boolean) => void
  ) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onError('Browser atau perangkat ini tidak mendukung sensor GPS.');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        const acc = Math.round(pos.coords.accuracy || 0);
        onSuccess(`${lat}, ${lng}`, acc);
        setBusy(false);
      },
      (err) => {
        setBusy(false);
        if (err.code === err.PERMISSION_DENIED) {
          onError('Izin lokasi GPS ditolak. Aktifkan izin lokasi di browser Anda atau isi koordinat manual.');
        } else if (err.code === err.TIMEOUT) {
          onError('Waktu pencarian sinyal GPS habis. Coba ulangi di area terbuka.');
        } else {
          onError('Gagal membaca lokasi GPS perangkat.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleCaptureRegistrationGps = () => {
    setGpsStatus('Mengambil sinyal GPS...');
    captureBrowserGps(
      (coord, acc) => {
        setCoordinates(coord);
        setGpsStatus(`Terkunci GPS (${coord}) · Akurasi ±${acc}m`);
      },
      (msg) => setGpsStatus(msg),
      setGpsLoading
    );
  };

  const handleCreateRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) return;
    await apiFetch('/api/registrations', {
      method: 'POST',
      body: JSON.stringify({
        name,
        nik: nik || '-',
        phone,
        address,
        rtRw,
        coordinates: coordinates || '-',
        packageId,
        odpId,
        plannedPort,
        installationFee,
        dueDay,
        notes,
      }),
    });
    setName('');
    setNik('');
    setPhone('');
    setAddress('');
    setCoordinates('');
    setGpsStatus('');
    setNotes('');
    setShowAddModal(false);
    onRefresh();
  };

  const handleUpdateStatus = async (id: string, status: RegistrationStatus) => {
    await apiFetch(`/api/registrations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (detailReg && detailReg.id === id) {
      setDetailReg({ ...detailReg, status });
    }
    onRefresh();
  };

  const openActivateModal = (reg: CustomerRegistration, preselectedSn?: UnactivatedOltSn) => {
    setActivateTarget(reg);
    setShowSnListInModal(true);
    if (preselectedSn) {
      setActOntSn(preselectedSn.sn);
      setActSelectedOltMeta(preselectedSn);
    } else {
      setActOntSn(reg.ontSn || unactivatedSns[0]?.sn || '');
      setActSelectedOltMeta(unactivatedSns[0] || null);
    }
    fetchUnactivatedSns();
  };

  const handleConfirmActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activateTarget || !actOntSn.trim()) return;
    await apiFetch(`/api/registrations/${activateTarget.id}/activate`, {
      method: 'POST',
      body: JSON.stringify({
        ontSn: actOntSn.trim().toUpperCase(),
        ...(actSelectedOltMeta
          ? {
              ponType: actSelectedOltMeta.ponType,
              rxDbm: actSelectedOltMeta.rxDbm,
              macAddress: actSelectedOltMeta.macAddress,
            }
          : {}),
      }),
    });
    setActivateTarget(null);
    setActSelectedOltMeta(null);
    setDetailReg(null);
    onRefresh();
    fetchUnactivatedSns();
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/registrations/${id}`, { method: 'DELETE' });
    if (detailReg?.id === id) setDetailReg(null);
    onRefresh();
  };

  const openGpsModal = (reg: CustomerRegistration) => {
    setGpsEditReg(reg);
    setGpsEditCoord(reg.coordinates && reg.coordinates !== '-' ? reg.coordinates : '');
    setGpsEditInfo('');
  };

  const handleSaveGpsModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gpsEditReg) return;
    await apiFetch(`/api/registrations/${gpsEditReg.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ coordinates: gpsEditCoord.trim() || '-' }),
    });
    if (detailReg?.id === gpsEditReg.id) {
      setDetailReg({ ...detailReg, coordinates: gpsEditCoord.trim() || '-' });
    }
    setGpsEditReg(null);
    onRefresh();
  };

  const parseMapsUrl = (coord: string) => {
    const clean = coord.trim();
    if (!clean || clean === '-') return null;
    return `https://www.google.com/maps?q=${encodeURIComponent(clean)}`;
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Menunggu Survei</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400">
            {pendingCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Calon pelanggan baru
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Siap Pasang</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400">
            {readyCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Menunggu aktivasi ONT
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">SN OLT Belum Aktif</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-violet-600 dark:text-violet-400">
            {unactivatedSns.length}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Terdeteksi otomatis OLT
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">Sudah Teraktivasi</span>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {activatedCount}
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Aktif di Pelanggan PPPoE
          </span>
        </div>
      </div>

      {/* Sub-Menu Header: Menu Registrasi vs Menu Aktivasi (Lihat SN OLT) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            onClick={() => setSubMenu('registrations')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subMenu === 'registrations'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Daftar Registrasi
          </button>
          <button
            onClick={() => {
              setSubMenu('activation');
              fetchUnactivatedSns();
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subMenu === 'activation'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Aktivasi & Lihat SN OLT ({unactivatedSns.length})
          </button>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Registrasi Pasang Baru
        </button>
      </div>

      {subMenu === 'activation' ? (
        /* MENU AKTIVASI & LIHAT SN OTOMATIS TERDETEKSI DI OLT */
        <div className="space-y-6">
          {/* Panel: Lihat SN Terdeteksi di OLT & Belum Teraktivasi */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Radio className="w-4 h-4 text-sky-600" />
                  Lihat SN Terdeteksi di OLT (Belum Teraktivasi)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Otomatis menampilkan seluruh Serial Number modem ONT yang terdeteksi di OLT EPON/GPON dan belum diaktifkan.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {snLastScan && (
                  <span className="text-[11px] font-mono text-slate-400">
                    Scan {new Date(snLastScan).toTimeString().slice(0, 8)}
                  </span>
                )}
                <button
                  onClick={fetchUnactivatedSns}
                  disabled={snLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-lg whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${snLoading ? 'animate-spin' : ''}`} />
                  {snLoading ? 'Memindai OLT...' : 'Segarkan Scan SN'}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-3 px-4">Serial Number (SN)</th>
                    <th className="py-3 px-4">OLT & Teknologi</th>
                    <th className="py-3 px-4">Port PON</th>
                    <th className="py-3 px-4">MAC Address</th>
                    <th className="py-3 px-4 text-right">Redaman Rx</th>
                    <th className="py-3 px-4 text-right">Jarak Kabel</th>
                    <th className="py-3 px-4 text-right">Aktivasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {unactivatedSns.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Semua SN modem yang terdeteksi di OLT sudah teraktivasi.
                      </td>
                    </tr>
                  ) : (
                    unactivatedSns.map((item) => (
                      <tr key={item.sn} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono font-bold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                          {item.sn}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {item.oltName}
                          </span>
                          <span className="ml-1.5 font-mono text-[11px] text-slate-500">
                            ({item.ponType})
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap">{item.ponPort}</td>
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">
                          {item.macAddress}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                          {item.rxDbm.toFixed(1)} dBm
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {item.distanceM} m
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {pendingActivationRegs.length > 0 ? (
                            <button
                              onClick={() => openActivateModal(pendingActivationRegs[0], item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap shrink-0"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Aktivasi SN Ini
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              Buat registrasi dulu
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Antrean Calon Pelanggan Siap Aktivasi */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Antrean Registrasi Menunggu Aktivasi ({pendingActivationRegs.length})
            </h3>
            {pendingActivationRegs.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                Tidak ada antrean registrasi menunggu aktivasi saat ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingActivationRegs.map((reg) => {
                  const pkg = state.packages.find((p) => p.id === reg.packageId);
                  const odp = state.odps.find((o) => o.id === reg.odpId);
                  return (
                    <div
                      key={reg.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 text-xs">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {reg.name}{' '}
                          <span className="font-mono font-normal text-slate-500">
                            ({reg.regNo} · {reg.phone})
                          </span>
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {reg.address} · Paket {pkg?.name || '-'} · {odp?.code || '-'} Port{' '}
                          {reg.plannedPort || 1}
                        </div>
                        <div className="font-mono text-slate-500">
                          Koordinat GPS: {reg.coordinates || '-'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => openGpsModal(reg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap"
                        >
                          <LocateFixed className="w-3.5 h-3.5 text-sky-600" />
                          Titik GPS
                        </button>
                        <button
                          onClick={() => openActivateModal(reg)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Lihat SN & Aktivasi
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* MENU DAFTAR REGISTRASI */
        <>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start w-fit">
            {[
              { id: 'all', label: `Semua (${state.registrations.length})` },
              { id: 'pending_survey', label: `Survei (${pendingCount})` },
              { id: 'ready_install', label: `Siap Pasang (${readyCount})` },
              { id: 'activated', label: `Teraktivasi (${activatedCount})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id as 'all' | RegistrationStatus)}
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

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4">No. Registrasi & Tgl</th>
                    <th className="py-3 px-4">Data Lengkap Calon Pelanggan</th>
                    <th className="py-3 px-4">Paket & Titik Koordinat GPS</th>
                    <th className="py-3 px-4">ODP & SN OLT</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Proses & Aktivasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                        Belum ada data registrasi pemasangan baru.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((reg) => {
                      const pkg = state.packages.find((p) => p.id === reg.packageId);
                      const odp = state.odps.find((o) => o.id === reg.odpId);
                      const mapsUrl = parseMapsUrl(reg.coordinates);
                      return (
                        <tr
                          key={reg.id}
                          onClick={() => setDetailReg(reg)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {reg.regNo}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              {formatDateId(reg.registeredAt)}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 font-mono">
                              PSB: {formatRupiah(reg.installationFee ?? 150000)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {reg.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {reg.address} · {reg.rtRw}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              WA: {reg.phone} · NIK: {reg.nik || '-'}
                            </div>
                            {reg.notes && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {reg.notes}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="text-slate-900 dark:text-slate-100 font-medium">
                              {pkg?.name || '-'} ({formatRupiah(pkg?.price || 0)})
                            </div>
                            <div className="text-slate-500 font-mono mt-0.5 flex items-center gap-1.5">
                              <MapPin className="w-3 h-3 text-sky-600 shrink-0" />
                              <span>{reg.coordinates || '-'}</span>
                              {mapsUrl && (
                                <a
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-0.5"
                                >
                                  Maps
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            <div>
                              {odp?.code || '-'} (Port {reg.plannedPort || 1})
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">
                              SN: {reg.ontSn || 'Pilih saat aktivasi'}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                            {reg.status === 'pending_survey' && (
                              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                                <Clock className="w-3.5 h-3.5" />
                                Menunggu Survei
                              </span>
                            )}
                            {reg.status === 'ready_install' && (
                              <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                                <Wrench className="w-3.5 h-3.5" />
                                Siap Pasang
                              </span>
                            )}
                            {reg.status === 'activated' && (
                              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Teraktivasi
                              </span>
                            )}
                            {reg.status === 'cancelled' && (
                              <span className="inline-flex items-center gap-1.5 text-slate-500">
                                <XCircle className="w-3.5 h-3.5" />
                                Dibatalkan
                              </span>
                            )}
                          </td>
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => openGpsModal(reg)}
                                title="Ambil / Update Titik Koordinat GPS"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-md whitespace-nowrap shrink-0"
                              >
                                <LocateFixed className="w-3.5 h-3.5" />
                                GPS
                              </button>
                              <button
                                onClick={() => setDetailReg(reg)}
                                title="Lihat Data Lengkap Registrasi"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Detail
                              </button>
                              {reg.status === 'pending_survey' && (
                                <button
                                  onClick={() => handleUpdateStatus(reg.id, 'ready_install')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-md whitespace-nowrap shrink-0"
                                >
                                  <ClipboardCheck className="w-3.5 h-3.5" />
                                  Siap Pasang
                                </button>
                              )}
                              {(reg.status === 'pending_survey' || reg.status === 'ready_install') && (
                                <button
                                  onClick={() => openActivateModal(reg)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap shrink-0"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  Aktivasi
                                </button>
                              )}
                              {reg.status === 'activated' && reg.customerId && (
                                <button
                                  onClick={() => onOpenCustomer(reg.customerId!)}
                                  className="px-2.5 py-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                                >
                                  View Pelanggan
                                </button>
                              )}
                              <button
                                onClick={() => handleDelete(reg.id)}
                                title="Hapus Data Registrasi"
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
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
      )}

      {/* Detail Registrasi Modal */}
      {detailReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-mono text-sky-600 dark:text-sky-400">
                  {detailReg.regNo}
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Detail Registrasi Pelanggan
                </h3>
              </div>
              <button onClick={() => setDetailReg(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const pkg = state.packages.find((p) => p.id === detailReg.packageId);
              const odp = state.odps.find((o) => o.id === detailReg.odpId);
              const mapsUrl = parseMapsUrl(detailReg.coordinates);
              return (
                <div className="mt-4 space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="space-y-2">
                      <h4 className="font-semibold text-slate-800 dark:text-slate-200 uppercase text-[11px]">
                        Identitas Calon Pelanggan
                      </h4>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Nama Lengkap</span>
                        <span className="font-medium">{detailReg.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">NIK KTP</span>
                        <span className="font-mono">{detailReg.nik || '-'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">No. WhatsApp</span>
                        <span className="font-mono font-medium">{detailReg.phone}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Alamat</span>
                        <span className="text-right">
                          {detailReg.address} ({detailReg.rtRw})
                        </span>
                      </div>
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-slate-500">Koordinat GPS</span>
                        <span className="font-mono inline-flex items-center gap-1.5">
                          <MapPin className="w-3 h-3 text-sky-500" />
                          {detailReg.coordinates || '-'}
                          {mapsUrl && (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-sky-600 dark:text-sky-400 hover:underline"
                            >
                              Peta
                            </a>
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-semibold text-slate-800 dark:text-slate-200 uppercase text-[11px]">
                        Paket & ODP Distribusi
                      </h4>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Paket & Tempo</span>
                        <span>
                          {pkg?.name || '-'} · Tgl {detailReg.dueDay}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">ODP & Rencana Port</span>
                        <span className="font-mono">
                          {odp?.code || '-'} · Port {detailReg.plannedPort || 1}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">SN Modem</span>
                        <span className="font-mono">
                          {detailReg.ontSn || 'Belum dipilih'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Biaya Pasang Baru</span>
                        <span className="font-mono font-semibold">
                          {formatRupiah(detailReg.installationFee ?? 150000)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {detailReg.notes && (
                    <div className="text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Catatan Survei: </span>
                      {detailReg.notes}
                    </div>
                  )}

                  <div className="flex flex-wrap justify-end gap-2 pt-2">
                    <button
                      onClick={() => openGpsModal(detailReg)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
                    >
                      <LocateFixed className="w-3.5 h-3.5 text-sky-600" />
                      Update Koordinat GPS
                    </button>
                    {detailReg.status === 'pending_survey' && (
                      <button
                        onClick={() => handleUpdateStatus(detailReg.id, 'ready_install')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 rounded-lg"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Tandai Siap Pasang
                      </button>
                    )}
                    {(detailReg.status === 'pending_survey' || detailReg.status === 'ready_install') && (
                      <button
                        onClick={() => openActivateModal(detailReg)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Lihat SN & Aktivasi
                      </button>
                    )}
                    {detailReg.status === 'activated' && detailReg.customerId && (
                      <button
                        onClick={() => {
                          setDetailReg(null);
                          onOpenCustomer(detailReg.customerId!);
                        }}
                        className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                      >
                        Buka View Pelanggan
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal: Konfirmasi Aktivasi & Lihat SN Terdeteksi OLT */}
      {activateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Aktivasi Layanan & Pilih SN OLT
                </h3>
                <p className="text-xs text-slate-500">
                  Akun PPPoE & sandi acak MikroTik dibuat otomatis saat aktivasi dijalankan.
                </p>
              </div>
              <button onClick={() => setActivateTarget(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmActivate} className="mt-4 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <div>
                  Pelanggan: <strong className="text-slate-900 dark:text-slate-100">{activateTarget.name}</strong> ({activateTarget.phone})
                </div>
                <div>
                  Alamat: {activateTarget.address} ({activateTarget.rtRw})
                </div>
              </div>

              {/* Menu Lihat SN OLT (Otomatis tampil semua SN yang belum teraktivasi) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSnListInModal(!showSnListInModal)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    {showSnListInModal
                      ? `Sembunyikan Daftar SN OLT (${unactivatedSns.length})`
                      : `Lihat SN Terdeteksi di OLT (${unactivatedSns.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={fetchUnactivatedSns}
                    disabled={snLoading}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600"
                  >
                    <RefreshCw className={`w-3 h-3 ${snLoading ? 'animate-spin' : ''}`} />
                    Scan Ulang OLT
                  </button>
                </div>

                {showSnListInModal && (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto">
                    {unactivatedSns.length === 0 ? (
                      <div className="p-3 text-xs text-slate-500 text-center">
                        Tidak ada SN baru belum teraktivasi di OLT.
                      </div>
                    ) : (
                      unactivatedSns.map((snItem) => {
                        const isSelected = actOntSn.toUpperCase() === snItem.sn.toUpperCase();
                        return (
                          <button
                            type="button"
                            key={snItem.sn}
                            onClick={() => {
                              setActOntSn(snItem.sn);
                              setActSelectedOltMeta(snItem);
                            }}
                            className={`w-full px-3 py-2.5 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                              isSelected
                                ? 'bg-sky-50 dark:bg-sky-950/60'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                {snItem.sn}{' '}
                                <span className="font-normal text-sky-600 dark:text-sky-400">
                                  ({snItem.ponType} · {snItem.ponPort})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {snItem.oltName} · MAC {snItem.macAddress} · {snItem.distanceM}m
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                {snItem.rxDbm.toFixed(1)} dBm
                              </div>
                              <div className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold">
                                {isSelected ? 'Dipilih' : 'Pilih SN'}
                              </div>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Serial Number (SN) Modem ONT Terpilih
                </label>
                <input
                  required
                  value={actOntSn}
                  onChange={(e) => {
                    setActOntSn(e.target.value);
                    setActSelectedOltMeta(null);
                  }}
                  placeholder="Pilih dari daftar SN OLT di atas atau ketik SN"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActivateTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Aktivasi Sekarang
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Update Titik Koordinat GPS */}
      {gpsEditReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-sky-600" />
                Titik Koordinat GPS Pelanggan
              </h3>
              <button onClick={() => setGpsEditReg(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveGpsModal} className="mt-4 space-y-4">
              <div className="text-xs text-slate-600 dark:text-slate-300">
                <div>
                  Pelanggan: <strong>{gpsEditReg.name}</strong> ({gpsEditReg.regNo})
                </div>
                <div className="text-slate-500">{gpsEditReg.address}</div>
              </div>
              <button
                type="button"
                disabled={gpsEditLoading}
                onClick={() => {
                  setGpsEditInfo('Mencari lokasi GPS...');
                  captureBrowserGps(
                    (coord, acc) => {
                      setGpsEditCoord(coord);
                      setGpsEditInfo(`GPS berhasil dikunci (${coord}) · Akurasi ±${acc}m`);
                    },
                    (msg) => setGpsEditInfo(msg),
                    setGpsEditLoading
                  );
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-lg"
              >
                <LocateFixed className="w-4 h-4" />
                {gpsEditLoading ? 'Membaca GPS Perangkat...' : 'Ambil Titik Koordinat GPS Sekarang'}
              </button>
              {gpsEditInfo && (
                <p className="text-xs text-slate-600 dark:text-slate-300">{gpsEditInfo}</p>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Koordinat (Latitude, Longitude)
                </label>
                <input
                  value={gpsEditCoord}
                  onChange={(e) => setGpsEditCoord(e.target.value)}
                  placeholder="-6.245100, 106.841200"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {parseMapsUrl(gpsEditCoord) && (
                <a
                  href={parseMapsUrl(gpsEditCoord)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka Titik Koordinat di Google Maps
                </a>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGpsEditReg(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Simpan Koordinat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Registration Modal (Tanpa Tipe Modem & Tanpa Rencana PPPoE/Secret) */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Formulir Registrasi Calon Pelanggan
              </h3>
              <button onClick={() => setShowAddModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRegistration} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap Calon Pelanggan
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="cth. Dani Kurniawan"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    NIK KTP
                  </label>
                  <input
                    value={nik}
                    onChange={(e) => setNik(e.target.value)}
                    placeholder="3275xxxxxxxxxxxx"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WhatsApp
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Alamat Pemasangan Lengkap
                  </label>
                  <input
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Jl. Flamboyan Blok D No. 08"
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Wilayah RT/RW
                  </label>
                  <input
                    value={rtRw}
                    onChange={(e) => setRtRw(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              {/* Menu Titik Koordinat Langsung Terhubung ke GPS */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-sky-600" />
                    Titik Koordinat GPS Lokasi Pemasangan
                  </label>
                  <button
                    type="button"
                    onClick={handleCaptureRegistrationGps}
                    disabled={gpsLoading}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-md whitespace-nowrap shrink-0"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    {gpsLoading ? 'Mencari Sinyal GPS...' : 'Ambil Titik GPS Otomatis'}
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <input
                    value={coordinates}
                    onChange={(e) => setCoordinates(e.target.value)}
                    placeholder="-6.245100, 106.841200"
                    className="flex-1 px-3 py-2 text-sm font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                  {parseMapsUrl(coordinates) && (
                    <a
                      href={parseMapsUrl(coordinates)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-sky-600 dark:text-sky-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Lihat Peta
                    </a>
                  )}
                </div>
                {gpsStatus && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">{gpsStatus}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Paket Layanan
                  </label>
                  <select
                    value={packageId}
                    onChange={(e) => setPackageId(e.target.value)}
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
                    Biaya Pasang Baru (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={25000}
                    value={installationFee}
                    onChange={(e) => setInstallationFee(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    ODP Target
                  </label>
                  <select
                    value={odpId}
                    onChange={(e) => setOdpId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    {state.odps.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.code} ({o.area})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Rencana Port ODP
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={plannedPort}
                    onChange={(e) => setPlannedPort(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tgl Jatuh Tempo
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={dueDay}
                    onChange={(e) => setDueDay(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Survei / Kebutuhan Kabel Dropcore
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="cth. Estimasi kabel dropcore 60m dari tiang ODP-01"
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
                  Simpan Registrasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
