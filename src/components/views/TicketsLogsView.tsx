import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Plus,
  ScrollText,
  Ticket,
  Wrench,
  X,
} from 'lucide-react';
import type { NocState, SupportTicket, TicketPriority, TicketStatus } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { formatDateId } from '../../utils/formatters';

interface TicketsLogsViewProps {
  state: NocState;
  onRefresh: () => void;
}

export const TicketsLogsView: React.FC<TicketsLogsViewProps> = ({ state, onRefresh }) => {
  const [subTab, setSubTab] = useState<'tickets' | 'logs'>('tickets');
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [logFilter, setLogFilter] = useState<'all' | 'info' | 'warning' | 'critical'>('all');
  const [showAddTicket, setShowAddTicket] = useState(false);

  // Create ticket form
  const [customerId, setCustomerId] = useState(state.customers[0]?.id || '');
  const [category, setCategory] = useState<SupportTicket['category']>('LOS Merah / Fiber Putus');
  const [priority, setPriority] = useState<TicketPriority>('high');
  const [technician, setTechnician] = useState('Dimas (Teknisi Lapangan)');
  const [description, setDescription] = useState('');

  // Resolve modal
  const [resolvingTicket, setResolvingTicket] = useState<SupportTicket | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');

  const filteredTickets = state.tickets.filter(
    (t) => statusFilter === 'all' || t.status === statusFilter
  );

  const filteredLogs = state.logs.filter(
    (l) => logFilter === 'all' || l.level === logFilter
  );

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !description.trim()) return;
    await apiFetch('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({
        customerId,
        category,
        priority,
        technician,
        description,
      }),
    });
    setDescription('');
    setShowAddTicket(false);
    onRefresh();
  };

  const handleUpdateTicket = async (id: string, patch: Partial<SupportTicket>) => {
    await apiFetch(`/api/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    onRefresh();
  };

  const handleResolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingTicket) return;
    await handleUpdateTicket(resolvingTicket.id, {
      status: 'resolved',
      resolutionNote: resolutionNote.trim() || 'Gangguan telah diperbaiki.',
    });
    setResolvingTicket(null);
    setResolutionNote('');
  };

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            onClick={() => setSubTab('tickets')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'tickets'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            Tiket Gangguan ({state.tickets.filter((t) => t.status !== 'resolved').length} Aktif)
          </button>
          <button
            onClick={() => setSubTab('logs')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'logs'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            Log Sistem & NetWatch ({state.logs.length})
          </button>
        </div>

        {subTab === 'tickets' && (
          <button
            onClick={() => setShowAddTicket(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <Plus className="w-4 h-4" />
            Buat Tiket Gangguan
          </button>
        )}
      </div>

      {subTab === 'tickets' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'open', label: 'Terbuka' },
              { id: 'in_progress', label: 'Diproses' },
              { id: 'resolved', label: 'Selesai' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setStatusFilter(s.id as 'all' | TicketStatus)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === s.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
            {filteredTickets.map((t) => (
              <div
                key={t.id}
                className="p-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {t.ticketNo}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-600 dark:text-slate-400">{t.category}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium ${
                        t.priority === 'high'
                          ? 'text-rose-600 dark:text-rose-400'
                          : t.priority === 'medium'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-500'
                      }`}
                    >
                      Prioritas{' '}
                      {t.priority === 'high'
                        ? 'Tinggi'
                        : t.priority === 'medium'
                        ? 'Sedang'
                        : 'Rendah'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {formatDateId(t.createdAt)}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.customerName}
                  </h4>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{t.description}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Teknisi: <strong className="text-slate-700 dark:text-slate-200">{t.technician}</strong>
                  </p>
                  {t.resolutionNote && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-400 pt-1">
                      Penyelesaian: {t.resolutionNote}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {t.status === 'open' && (
                    <button
                      onClick={() =>
                        handleUpdateTicket(t.id, {
                          status: 'in_progress',
                          technician:
                            t.technician === 'Belum Ditugaskan'
                              ? 'Dimas (Teknisi Lapangan)'
                              : t.technician,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Proses Teknisi
                    </button>
                  )}
                  {t.status !== 'resolved' ? (
                    <button
                      onClick={() => setResolvingTicket(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Selesaikan
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      Selesai
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit">
            {[
              { id: 'all', label: 'Semua Log' },
              { id: 'critical', label: 'Kritis' },
              { id: 'warning', label: 'Peringatan' },
              { id: 'info', label: 'Informasi' },
            ].map((l) => (
              <button
                key={l.id}
                onClick={() => setLogFilter(l.id as 'all' | 'info' | 'warning' | 'critical')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  logFilter === l.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="bg-slate-950 text-slate-200 border border-slate-800 rounded-xl divide-y divide-slate-800/80 font-mono text-xs overflow-hidden">
            {filteredLogs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                <span className="text-slate-500 tabular-nums shrink-0">{log.timestamp}</span>
                <span
                  className={`inline-flex items-center gap-1 w-24 shrink-0 font-semibold ${
                    log.level === 'critical'
                      ? 'text-rose-400'
                      : log.level === 'warning'
                      ? 'text-amber-400'
                      : 'text-sky-400'
                  }`}
                >
                  {log.level === 'critical' && <AlertCircle className="w-3.5 h-3.5" />}
                  {log.level === 'warning' && <Clock className="w-3.5 h-3.5" />}
                  {log.level.toUpperCase()}
                </span>
                <span className="text-slate-400 w-36 truncate shrink-0">[{log.source}]</span>
                <span className="text-slate-200 flex-1">{log.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Ticket Modal */}
      {showAddTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold">Buat Tiket Gangguan Baru</h3>
              <button onClick={() => setShowAddTicket(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateTicket} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Pelanggan Terdampak
                </label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {state.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.username})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori Keluhan
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="LOS Merah / Fiber Putus">LOS Merah / Fiber Putus</option>
                    <option value="Internet Lambat">Internet Lambat</option>
                    <option value="Router / ONT Mati">Router / ONT Mati</option>
                    <option value="Ganti Password WiFi">Ganti Password WiFi</option>
                    <option value="Tagihan & Isolir">Tagihan & Isolir</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Prioritas
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TicketPriority)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="high">Tinggi</option>
                    <option value="medium">Sedang</option>
                    <option value="low">Rendah</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Teknisi Penanganan
                </label>
                <input
                  value={technician}
                  onChange={(e) => setTechnician(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi Masalah
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Jelaskan kondisi lampu indikator ONT atau keluhan pelanggan..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTicket(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan Tiket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resolve Ticket Modal */}
      {resolvingTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold">
                Selesaikan Tiket {resolvingTicket.ticketNo}
              </h3>
              <button onClick={() => setResolvingTicket(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResolveSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Tindakan Perbaikan
                </label>
                <textarea
                  required
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  placeholder="cth. Splicing ulang kabel dropcore di tiang ODP-03, redaman kembali normal -19.2 dBm."
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResolvingTicket(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Tandai Selesai
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
