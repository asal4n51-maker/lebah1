import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FilePlus2,
  KeyRound,
  MessageSquare,
  Plus,
  Receipt,
  Save,
  Send,
  Settings2,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  BillingInvoice,
  ExpenseRecord,
  InvoiceStatus,
  NocState,
  WaGatewayConfig,
} from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { downloadCsv, formatDateId, formatRupiah } from '../../utils/formatters';

interface BillingViewProps {
  state: NocState;
  onRefresh: () => void;
}

export const BillingView: React.FC<BillingViewProps> = ({ state, onRefresh }) => {
  const [activeSubTab, setActiveSubTab] = useState<'invoices' | 'wa-gateway'>('invoices');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [payingInvoice, setPayingInvoice] = useState<BillingInvoice | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'Tunai' | 'Transfer BCA' | 'QRIS' | 'DANA'>('QRIS');
  const [receiptInvoice, setReceiptInvoice] = useState<BillingInvoice | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendingInvId, setSendingInvId] = useState<string | null>(null);
  const [blasting, setBlasting] = useState(false);
  const [billingFeedback, setBillingFeedback] = useState<string>('');
  const [showExpenseModal, setShowExpenseModal] = useState(false);

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseRecord['category']>('Perangkat & Kabel');
  const [expAmount, setExpAmount] = useState(250000);
  const [expNotes, setExpNotes] = useState('');

  // WA Gateway Config form
  const [waProvider, setWaProvider] = useState<WaGatewayConfig['provider']>(state.waGateway.provider);
  const [waApiUrl, setWaApiUrl] = useState(state.waGateway.apiUrl);
  const [waSender, setWaSender] = useState(state.waGateway.senderNumber);
  const [waApiKey, setWaApiKey] = useState('');
  const [waEnabled, setWaEnabled] = useState(state.waGateway.enabled);
  const [waAutoH3, setWaAutoH3] = useState(state.waGateway.autoRemindH3);
  const [waAutoIsolate, setWaAutoIsolate] = useState(state.waGateway.autoNotifyIsolate);
  const [waAutoPaid, setWaAutoPaid] = useState(state.waGateway.autoNotifyPaid);
  const [waSaving, setWaSaving] = useState(false);
  const [waFeedback, setWaFeedback] = useState('');

  // WA Test Send form
  const [testPhone, setTestPhone] = useState('081234567890');
  const [testMsg, setTestMsg] = useState(
    `Halo, ini pesan uji coba WA Gateway dari ${state.settings.ispName}. Layanan siap digunakan.`
  );
  const [testSending, setTestSending] = useState(false);

  useEffect(() => {
    setWaProvider(state.waGateway.provider);
    setWaApiUrl(state.waGateway.apiUrl);
    setWaSender(state.waGateway.senderNumber);
    setWaEnabled(state.waGateway.enabled);
    setWaAutoH3(state.waGateway.autoRemindH3);
    setWaAutoIsolate(state.waGateway.autoNotifyIsolate);
    setWaAutoPaid(state.waGateway.autoNotifyPaid);
  }, [
    state.waGateway.provider,
    state.waGateway.apiUrl,
    state.waGateway.senderNumber,
    state.waGateway.enabled,
    state.waGateway.autoRemindH3,
    state.waGateway.autoNotifyIsolate,
    state.waGateway.autoNotifyPaid,
  ]);

  const totalPaid = state.invoices
    .filter((i) => i.status === 'paid')
    .reduce((acc, i) => acc + i.amount, 0);
  const totalUnpaid = state.invoices
    .filter((i) => i.status !== 'paid')
    .reduce((acc, i) => acc + i.amount, 0);
  const totalExpense = state.expenses.reduce((acc, e) => acc + e.amount, 0);
  const netCashflow = totalPaid - totalExpense;

  const filteredInvoices = useMemo(() => {
    return state.invoices.filter(
      (i) => statusFilter === 'all' || i.status === statusFilter
    );
  }, [state.invoices, statusFilter]);

  const buildWaMessage = (inv: BillingInvoice) =>
    state.settings.whatsappTemplate
      .replace('{nama}', inv.customerName)
      .replace('{isp}', state.settings.ispName)
      .replace('{periode}', inv.period)
      .replace('{nominal}', inv.amount.toLocaleString('id-ID'))
      .replace('{jatuh_tempo}', inv.dueDate);

  const handleGenerateMonthly = async () => {
    await apiFetch('/api/invoices/generate-monthly', {
      method: 'POST',
      body: JSON.stringify({ period: 'Desember 2026' }),
    });
    onRefresh();
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingInvoice) return;
    await apiFetch(`/api/invoices/${payingInvoice.id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod }),
    });
    setPayingInvoice(null);
    onRefresh();
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount) return;
    await apiFetch('/api/expenses', {
      method: 'POST',
      body: JSON.stringify({
        title: expTitle,
        category: expCategory,
        amount: expAmount,
        notes: expNotes,
      }),
    });
    setExpTitle('');
    setExpNotes('');
    setShowExpenseModal(false);
    onRefresh();
  };

  const handleCopyWaReminder = (inv: BillingInvoice) => {
    navigator.clipboard.writeText(buildWaMessage(inv));
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSendInvoiceWa = async (inv: BillingInvoice) => {
    setSendingInvId(inv.id);
    setBillingFeedback('');
    try {
      const cust = state.customers.find((c) => c.id === inv.customerId);
      const res = await apiFetch('/api/wa-gateway/send', {
        method: 'POST',
        body: JSON.stringify({
          targetPhone: cust?.phone || '081200000000',
          customerName: inv.customerName,
          message: buildWaMessage(inv),
          type: 'Tagihan',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setBillingFeedback(`Tagihan WA untuk ${inv.customerName} diproses: ${data.detail}`);
        onRefresh();
      } else {
        setBillingFeedback(data.error || 'Gagal mengirim pesan WA.');
      }
    } finally {
      setSendingInvId(null);
    }
  };

  const handleBlastUnpaid = async () => {
    setBlasting(true);
    setBillingFeedback('');
    try {
      const res = await apiFetch('/api/wa-gateway/blast-unpaid', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setBillingFeedback(`Blast WA selesai dikirim ke ${data.count} pelanggan belum bayar.`);
        onRefresh();
      }
    } finally {
      setBlasting(false);
    }
  };

  const handleSaveWaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaSaving(true);
    setWaFeedback('');
    try {
      const res = await apiFetch('/api/wa-gateway', {
        method: 'PATCH',
        body: JSON.stringify({
          provider: waProvider,
          apiUrl: waApiUrl,
          senderNumber: waSender,
          ...(waApiKey.trim() ? { apiKey: waApiKey.trim() } : {}),
          enabled: waEnabled,
          autoRemindH3: waAutoH3,
          autoNotifyIsolate: waAutoIsolate,
          autoNotifyPaid: waAutoPaid,
        }),
      });
      if (res.ok) {
        setWaApiKey('');
        setWaFeedback('Konfigurasi WA Gateway berhasil disimpan.');
        onRefresh();
      }
    } finally {
      setWaSaving(false);
    }
  };

  const handleSendTestWa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim() || !testMsg.trim()) return;
    setTestSending(true);
    setWaFeedback('');
    try {
      const res = await apiFetch('/api/wa-gateway/send', {
        method: 'POST',
        body: JSON.stringify({
          targetPhone: testPhone.trim(),
          customerName: 'Uji Coba Admin',
          message: testMsg.trim(),
          type: 'Test',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setWaFeedback(`Pesan uji coba ke ${testPhone} dicatat: ${data.detail}`);
        onRefresh();
      } else {
        setWaFeedback(data.error || 'Gagal mengirim pesan test.');
      }
    } finally {
      setTestSending(false);
    }
  };

  const handleExportBilling = () => {
    downloadCsv(
      'tagihan-hachinet.csv',
      ['No Invoice', 'Pelanggan', 'Periode', 'Paket', 'Nominal', 'Jatuh Tempo', 'Status', 'Metode'],
      filteredInvoices.map((i) => [
        i.invoiceNo,
        i.customerName,
        i.period,
        i.packageName,
        i.amount,
        i.dueDate,
        i.status,
        i.paymentMethod || '-',
      ])
    );
  };

  const unpaidCount = state.invoices.filter((i) => i.status !== 'paid').length;

  return (
    <div className="space-y-6">
      {/* Sub-navigation: Tagihan vs WA Gateway */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
          <button
            onClick={() => setActiveSubTab('invoices')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === 'invoices'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" />
            Tagihan & Pengeluaran
          </button>
          <button
            onClick={() => setActiveSubTab('wa-gateway')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === 'wa-gateway'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            WA Gateway
            <span
              className={`ml-1 text-[10px] font-mono ${
                state.waGateway.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
              }`}
            >
              {state.waGateway.enabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
          <span>
            Gateway: <strong className="text-slate-700 dark:text-slate-200">{state.waGateway.provider}</strong> ({state.waGateway.senderNumber})
          </span>
        </div>
      </div>

      {activeSubTab === 'invoices' ? (
        <>
          {/* Financial Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Pemasukan Lunas</span>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatRupiah(totalPaid)}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {state.invoices.filter((i) => i.status === 'paid').length} invoice terbayar
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Piutang Belum Bayar</span>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                {formatRupiah(totalUnpaid)}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {unpaidCount} tagihan menunggu
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Beban Operasional</span>
              <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatRupiah(totalExpense)}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Upstream, listrik & kabel
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Arus Kas Bersih</span>
              <div
                className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
                  netCashflow >= 0
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {formatRupiah(netCashflow)}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Selisih kas masuk vs keluar
              </span>
            </div>
          </div>

          {billingFeedback && (
            <div className="px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
              <span>{billingFeedback}</span>
              <button onClick={() => setBillingFeedback('')} className="p-0.5 text-emerald-600">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Invoices Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start">
              {[
                { id: 'all', label: `Semua (${state.invoices.length})` },
                {
                  id: 'unpaid',
                  label: `Belum Bayar (${state.invoices.filter((i) => i.status === 'unpaid').length})`,
                },
                {
                  id: 'overdue',
                  label: `Jatuh Tempo (${state.invoices.filter((i) => i.status === 'overdue').length})`,
                },
                {
                  id: 'paid',
                  label: `Lunas (${state.invoices.filter((i) => i.status === 'paid').length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id as 'all' | InvoiceStatus)}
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleBlastUnpaid}
                disabled={blasting || unpaidCount === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                {blasting ? 'Mengirim...' : `Blast WA (${unpaidCount})`}
              </button>
              <button
                onClick={handleExportBilling}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Ekspor CSV
              </button>
              <button
                onClick={() => setShowExpenseModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Pengeluaran
              </button>
              <button
                onClick={handleGenerateMonthly}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-4 h-4" />
                Generate Des 2026
              </button>
            </div>
          </div>

          {/* Invoices Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                    <th className="py-3 px-4">No. Invoice</th>
                    <th className="py-3 px-4">Pelanggan & Paket</th>
                    <th className="py-3 px-4">Periode</th>
                    <th className="py-3 px-4">Jatuh Tempo</th>
                    <th className="py-3 px-4 text-right">Nominal</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {inv.invoiceNo}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {inv.customerName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {inv.packageName}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {inv.period}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatDateId(inv.dueDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatRupiah(inv.amount)}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        {inv.status === 'paid' && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Lunas ({inv.paymentMethod})
                          </span>
                        )}
                        {inv.status === 'unpaid' && (
                          <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5" />
                            Belum Bayar
                          </span>
                        )}
                        {inv.status === 'overdue' && (
                          <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Jatuh Tempo
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {inv.status !== 'paid' ? (
                            <>
                              <button
                                onClick={() => handleSendInvoiceWa(inv)}
                                disabled={sendingInvId === inv.id}
                                title="Kirim via WA Gateway"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-md whitespace-nowrap shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" />
                                {sendingInvId === inv.id ? '...' : 'Kirim WA'}
                              </button>
                              <button
                                onClick={() => handleCopyWaReminder(inv)}
                                title="Salin Pesan Pengingat WhatsApp"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap shrink-0"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                {copiedId === inv.id ? 'Tersalin' : 'Salin'}
                              </button>
                              <button
                                onClick={() => setPayingInvoice(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md whitespace-nowrap shrink-0"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                Bayar
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => setReceiptInvoice(inv)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              Kwitansi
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

          {/* Operational Expenses List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Catatan Pengeluaran Operasional
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Total {formatRupiah(totalExpense)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.expenses.map((exp) => (
                <div key={exp.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {exp.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {exp.category} · {formatDateId(exp.date)}
                      {exp.notes ? ` · ${exp.notes}` : ''}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                    -{formatRupiah(exp.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        /* WA GATEWAY TAB */
        <div className="space-y-6">
          {/* Status Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Provider Gateway</span>
              <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                {state.waGateway.provider}
              </div>
              <span className="text-[11px] font-mono text-slate-400 truncate block">
                {state.waGateway.apiUrl || 'Belum diatur'}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Status Koneksi</span>
              <div
                className={`mt-1 text-lg font-bold ${
                  state.waGateway.enabled && state.waGateway.lastStatus === 'connected'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {state.waGateway.enabled ? 'Terhubung / Aktif' : 'Nonaktif'}
              </div>
              <span className="text-[11px] text-slate-400">
                {state.waGateway.hasApiKey ? 'API Token tersimpan aman' : 'API Token belum diisi'}
              </span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Nomor Pengirim (Bot)</span>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {state.waGateway.senderNumber || '-'}
              </div>
              <span className="text-[11px] text-slate-400">WhatsApp Billing Official</span>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs text-slate-500 dark:text-slate-400">Pesan Terkirim</span>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400">
                {state.waLogs.filter((l) => l.status === 'sent').length}
              </div>
              <span className="text-[11px] text-slate-400">
                Riwayat antrean & notifikasi
              </span>
            </div>
          </div>

          {waFeedback && (
            <div className="px-4 py-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
              <span>{waFeedback}</span>
              <button onClick={() => setWaFeedback('')} className="p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Configuration Card */}
            <form
              onSubmit={handleSaveWaConfig}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-base font-semibold flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-emerald-600" />
                  Konfigurasi WA Gateway Billing
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waEnabled}
                    onChange={(e) => setWaEnabled(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Aktifkan Gateway
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Provider WA Gateway
                  </label>
                  <select
                    value={waProvider}
                    onChange={(e) => setWaProvider(e.target.value as WaGatewayConfig['provider'])}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Fonnte">Fonnte</option>
                    <option value="Wablas">Wablas</option>
                    <option value="Baileys / Self-Hosted">Baileys / Self-Hosted</option>
                    <option value="Whacenter">Whacenter</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WA Pengirim
                  </label>
                  <input
                    value={waSender}
                    onChange={(e) => setWaSender(e.target.value)}
                    placeholder="0812xxxx"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  API Endpoint URL
                </label>
                <input
                  value={waApiUrl}
                  onChange={(e) => setWaApiUrl(e.target.value)}
                  placeholder="https://api.fonnte.com/send"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  API Key / Token Gateway
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={waApiKey}
                    onChange={(e) => setWaApiKey(e.target.value)}
                    placeholder={
                      state.waGateway.hasApiKey
                        ? '•••••••• (Biarkan kosong jika tidak ingin mengubah token)'
                        : 'Masukkan API Token dari provider WA Gateway'
                    }
                    className="w-full pl-9 pr-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
                <div className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                  Otomatisasi Notifikasi Pelanggan
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waAutoH3}
                    onChange={(e) => setWaAutoH3(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Auto kirim pengingat tagihan H-3 sebelum jatuh tempo
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waAutoIsolate}
                    onChange={(e) => setWaAutoIsolate(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Auto kirim notifikasi saat PPPoE pelanggan terisolir
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waAutoPaid}
                    onChange={(e) => setWaAutoPaid(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Auto kirim bukti pembayaran & buka isolir otomatis
                </label>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={waSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  <Save className="w-3.5 h-3.5" />
                  {waSaving ? 'Menyimpan...' : 'Simpan Pengaturan WA Gateway'}
                </button>
              </div>
            </form>

            {/* Test Send & Blast */}
            <div className="space-y-4">
              <form
                onSubmit={handleSendTestWa}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-base font-semibold flex items-center gap-2">
                    <Send className="w-4 h-4 text-sky-600" />
                    Uji Kirim Pesan WhatsApp
                  </h3>
                  <button
                    type="button"
                    onClick={handleBlastUnpaid}
                    disabled={blasting || unpaidCount === 0}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 disabled:opacity-50 rounded-md"
                  >
                    Blast {unpaidCount} Tagihan
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nomor WhatsApp Tujuan
                  </label>
                  <input
                    required
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="0812xxxx / 62812xxxx"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Isi Pesan Uji Coba
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={testMsg}
                    onChange={(e) => setTestMsg(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={testSending}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 rounded-lg"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {testSending ? 'Mengirim...' : 'Kirim Pesan Test'}
                  </button>
                </div>
              </form>

              {/* WA Logs */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Riwayat Pengiriman WA Gateway
                  </h3>
                  <span className="text-xs font-mono text-slate-400">
                    {state.waLogs.length} log
                  </span>
                </div>
                <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                  {state.waLogs.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">
                      Belum ada riwayat pengiriman pesan WhatsApp.
                    </div>
                  ) : (
                    state.waLogs.map((log) => (
                      <div key={log.id} className="py-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {log.customerName}{' '}
                            <span className="font-mono text-slate-500">({log.targetPhone})</span>
                          </span>
                          <span
                            className={`font-mono text-[11px] font-semibold ${
                              log.status === 'sent'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {log.type} · {log.timestamp}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 line-clamp-2">{log.message}</p>
                        <div className="text-[11px] text-slate-400">{log.detail}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Payment Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Konfirmasi Pembayaran Tagihan
              </h3>
              <button onClick={() => setPayingInvoice(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmPayment} className="mt-4 space-y-4">
              <div className="text-sm space-y-1">
                <p className="text-slate-500 dark:text-slate-400">
                  Invoice <strong className="font-mono text-slate-900 dark:text-slate-100">{payingInvoice.invoiceNo}</strong>
                </p>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {payingInvoice.customerName} — {payingInvoice.period}
                </p>
                <p className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 pt-1">
                  {formatRupiah(payingInvoice.amount)}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Metode Pembayaran
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as 'Tunai' | 'Transfer BCA' | 'QRIS' | 'DANA')
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  <option value="QRIS">QRIS</option>
                  <option value="Transfer BCA">Transfer BCA</option>
                  <option value="Tunai">Tunai / Kolektor</option>
                  <option value="DANA">DANA / E-Wallet</option>
                </select>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Jika pelanggan dalam status terisolir, layanan PPPoE akan otomatis diaktifkan kembali setelah pembayaran dicatat.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingInvoice(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  Tandai Lunas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {receiptInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 no-print">
              <h3 className="text-base font-semibold">Kwitansi Pembayaran</h3>
              <button onClick={() => setReceiptInvoice(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="text-center pb-3 border-b border-dashed border-slate-200 dark:border-slate-700">
                <div className="font-bold text-base">{state.settings.ispName}</div>
                <div className="text-xs text-slate-500">{state.settings.areaName}</div>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">No. Invoice</span>
                <span className="font-mono font-semibold">{receiptInvoice.invoiceNo}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Pelanggan</span>
                <span className="font-medium">{receiptInvoice.customerName}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Paket & Periode</span>
                <span>{receiptInvoice.packageName} ({receiptInvoice.period})</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-slate-500">Metode Bayar</span>
                <span>{receiptInvoice.paymentMethod}</span>
              </div>
              <div className="flex justify-between text-sm font-bold pt-2 border-t border-dashed border-slate-200 dark:border-slate-700">
                <span>Total Dibayar</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(receiptInvoice.amount)}
                </span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2 no-print">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
              >
                Cetak Kwitansi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {showExpenseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold">Catat Pengeluaran Operasional</h3>
              <button onClick={() => setShowExpenseModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Keperluan / Uraian
                </label>
                <input
                  required
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  placeholder="cth. Beli Splitter 1:8 & Box ODP"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kategori
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as ExpenseRecord['category'])}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Bandwidth Upstream">Bandwidth Upstream</option>
                    <option value="Listrik & Sewa">Listrik & Sewa</option>
                    <option value="Perangkat & Kabel">Perangkat & Kabel</option>
                    <option value="Gaji Teknisi">Gaji Teknisi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nominal (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan
                </label>
                <input
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan Pengeluaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
