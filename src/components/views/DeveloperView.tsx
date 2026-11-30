import React, { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserX,
  X,
} from 'lucide-react';
import type { AccountRole, NocState, UserAccountPublic } from '../../types/noc';
import { apiFetch } from '../../utils/api';
import { formatDateId } from '../../utils/formatters';

interface DeveloperViewProps {
  state: NocState;
  currentUser: UserAccountPublic;
  onRefresh: () => void;
  onCurrentUserUpdated: (user: UserAccountPublic) => void;
}

const ROLE_LABELS: Record<AccountRole, string> = {
  developer: 'Developer (Root)',
  admin: 'Admin NOC',
  teknisi: 'Teknisi Lapangan',
  billing: 'Kasir / Billing',
  operator: 'Operator Monitor',
};

export const DeveloperView: React.FC<DeveloperViewProps> = ({
  state,
  currentUser,
  onRefresh,
  onCurrentUserUpdated,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<UserAccountPublic | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Create form
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<AccountRole>('admin');

  // Edit form (supports changing Nama, Username, Role, Status, and Password for ANY account including dev)
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<AccountRole>('admin');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editPassword, setEditPassword] = useState('');

  const openEditModal = (acc: UserAccountPublic) => {
    setErrorMsg('');
    setEditingAccount(acc);
    setEditFullName(acc.fullName);
    setEditUsername(acc.username);
    setEditRole(acc.role);
    setEditIsActive(acc.isActive);
    setEditPassword('');
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const res = await apiFetch('/api/accounts', {
      method: 'POST',
      body: JSON.stringify({
        fullName: newFullName,
        username: newUsername,
        password: newPassword,
        role: newRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Gagal membuat akun baru.');
      return;
    }
    setNewFullName('');
    setNewUsername('');
    setNewPassword('');
    setShowCreateModal(false);
    onRefresh();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setErrorMsg('');
    const payload: Record<string, unknown> = {
      fullName: editFullName,
      username: editUsername,
      role: editRole,
      isActive: editIsActive,
    };
    if (editPassword.trim()) {
      payload.password = editPassword;
    }

    const res = await apiFetch(`/api/accounts/${editingAccount.id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setErrorMsg(data.error || 'Gagal memperbarui akun.');
      return;
    }
    if (editingAccount.id === currentUser.id) {
      onCurrentUserUpdated(data);
    }
    setEditingAccount(null);
    onRefresh();
  };

  const handleToggleActive = async (acc: UserAccountPublic) => {
    if (acc.id === currentUser.id) return;
    await apiFetch(`/api/accounts/${acc.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !acc.isActive }),
    });
    onRefresh();
  };

  const handleDeleteAccount = async (acc: UserAccountPublic) => {
    if (acc.id === currentUser.id || acc.id === 'acc-dev-root') return;
    await apiFetch(`/api/accounts/${acc.id}`, { method: 'DELETE' });
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-600" />
            Manajemen Akun Sistem (Menu Developer)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Buat, ubah nama dan password, atur peran akses, nonaktifkan, atau hapus semua akun pengguna Hachinet NOC.
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMsg('');
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-4 h-4" />
          Buat Akun Baru
        </button>
      </div>

      {/* Accounts Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
                <th className="py-3 px-4">Nama & Username</th>
                <th className="py-3 px-4">Peran Akses</th>
                <th className="py-3 px-4">Dibuat</th>
                <th className="py-3 px-4">Login Terakhir</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Pengaturan Akun</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {state.accounts.map((acc) => {
                const isRootOrSelf = acc.id === currentUser.id || acc.id === 'acc-dev-root';
                return (
                  <tr key={acc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {acc.fullName}
                        {acc.id === currentUser.id && (
                          <span className="ml-2 text-[11px] font-normal text-sky-600 dark:text-sky-400">
                            (Sedang Login)
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        @{acc.username}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {ROLE_LABELS[acc.role]}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                      {formatDateId(acc.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                      {acc.lastLoginAt ? formatDateId(acc.lastLoginAt) : 'Belum pernah'}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium">
                      {acc.isActive ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                          <UserX className="w-3.5 h-3.5" />
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => openEditModal(acc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md whitespace-nowrap shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Atur / Ganti Nama & Password
                        </button>
                        {!isRootOrSelf && (
                          <>
                            <button
                              onClick={() => handleToggleActive(acc)}
                              className="px-2.5 py-1 text-xs font-medium text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded-md whitespace-nowrap shrink-0"
                            >
                              {acc.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            <button
                              onClick={() => handleDeleteAccount(acc)}
                              title="Hapus Akun"
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Account Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold">Tambah Akun Pengguna Baru</h3>
              <button onClick={() => setShowCreateModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAccount} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap
                </label>
                <input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="cth. Dimas Teknisi"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username Login
                  </label>
                  <input
                    required
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="cth. dimas"
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Peran Akun
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as AccountRole)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  >
                    <option value="admin">Admin NOC</option>
                    <option value="teknisi">Teknisi Lapangan</option>
                    <option value="billing">Kasir / Billing</option>
                    <option value="operator">Operator Monitor</option>
                    <option value="developer">Developer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password Akun (Minimal 4 karakter)
                </label>
                <input
                  required
                  type="password"
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Masukkan password awal"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Buat Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Account Modal (Ganti Nama, Username, Role, Password) */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-600" />
                Atur Akun @{editingAccount.username}
              </h3>
              <button onClick={() => setEditingAccount(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap
                </label>
                <input
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <input
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Peran Akun
                  </label>
                  <select
                    disabled={editingAccount.id === 'acc-dev-root'}
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as AccountRole)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-60"
                  >
                    <option value="developer">Developer</option>
                    <option value="admin">Admin NOC</option>
                    <option value="teknisi">Teknisi Lapangan</option>
                    <option value="billing">Kasir / Billing</option>
                    <option value="operator">Operator Monitor</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password Baru (Kosongkan jika tidak ingin mengganti)
                </label>
                <input
                  type="password"
                  minLength={4}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Isi password baru untuk mengganti"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              {editingAccount.id !== currentUser.id && (
                <div className="flex items-center gap-2">
                  <input
                    id="edit-active"
                    type="checkbox"
                    checked={editIsActive}
                    onChange={(e) => setEditIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-sky-600"
                  />
                  <label htmlFor="edit-active" className="text-xs text-slate-700 dark:text-slate-300">
                    Akun Aktif (dapat login ke Hachinet NOC)
                  </label>
                </div>
              )}
              {errorMsg && <p className="text-xs text-rose-600">{errorMsg}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
